import { Injectable, NotFoundException } from '@nestjs/common';
import { EcoCruzModule, IncidentSeverity } from '@prisma/client';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { analysisProvenance } from '../vision/analysis-provenance';

const CAP_SEVERITY: Record<IncidentSeverity, string> = {
  low: 'Minor',
  medium: 'Moderate',
  high: 'Severe',
  critical: 'Extreme',
};

const CAP_URGENCY: Record<IncidentSeverity, string> = {
  low: 'Future',
  medium: 'Expected',
  high: 'Immediate',
  critical: 'Immediate',
};

@Injectable()
export class IncidentsExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizationsService: OrganizationsService,
  ) {}

  async exportCapXml(incidentId: string): Promise<string> {
    const incident = await this.prisma.incident.findUnique({
      where: { id: incidentId },
      include: {
        organization: true,
        zone: true,
        legalFramework: true,
        fireAssessment: true,
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        dispatches: { include: { institution: true } },
      },
    });

    if (!incident) {
      throw new NotFoundException(`Incident '${incidentId}' not found`);
    }

    const analysis = incident.aiAnalyses[0];
    const unverifiedVision = Boolean(analysis) ||
      ['webcam', 'upload', 'panel_incendios', 'volumedweb_frontend'].includes(incident.source ?? '');
    const provenance = analysisProvenance(analysis?.provider);
    const simulated = provenance === 'simulated' || provenance === 'fallback';
    const wind = (incident.windTelemetry ?? {}) as Record<string, any>;
    const lat = incident.latitude ?? incident.zone.latitude ?? -17.7833;
    const lon = incident.longitude ?? incident.zone.longitude ?? -63.1821;
    const sentIso = incident.detectedAt.toISOString();
    const expiresIso = new Date(incident.detectedAt.getTime() + 4 * 3600 * 1000).toISOString();

    const categoryMap =
      incident.module === EcoCruzModule.eco_incendios
        ? 'Fire'
        : incident.module === EcoCruzModule.eco_alcantarillado
          ? 'Infra'
          : 'Env';

    const fireInfo = incident.fireAssessment
      ? `Clase de fuego: ${incident.fireAssessment.fireClass}. Agente recomendado: ${incident.fireAssessment.recommendedExtinguishingAgent}. Agentes prohibidos: ${JSON.stringify(incident.fireAssessment.prohibitedAgents)}.`
      : '';

    const windInfo = wind.tactical_entry_advice ? ` Telemetría de viento: ${wind.tactical_entry_advice}` : '';
    const dispatchTargets = incident.dispatches.map((d) => d.institution.shortName).join(', ');

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">',
      `  <identifier>ECOCRUZ-${this.escapeXml(incident.id)}</identifier>`,
      `  <sender>alertas@ecocruz.bo</sender>`,
      `  <sent>${this.escapeXml(sentIso)}</sent>`,
      `  <status>${simulated ? 'Exercise' : unverifiedVision ? 'Draft' : 'Actual'}</status>`,
      `  <msgType>Alert</msgType>`,
      `  <scope>${unverifiedVision ? 'Private' : 'Public'}</scope>`,
      unverifiedVision ? `  <addresses>Ecocruz</addresses>` : '',
      unverifiedVision ? `  <note>Incidente sin verificación operativa (procedencia: ${provenance}).</note>` : '',
      `  <info>`,
      `    <language>es-BO</language>`,
      `    <category>${categoryMap}</category>`,
      `    <event>${this.escapeXml(incident.title)}</event>`,
      `    <urgency>${CAP_URGENCY[incident.severity]}</urgency>`,
      `    <severity>${CAP_SEVERITY[incident.severity]}</severity>`,
      `    <certainty>${unverifiedVision ? 'Unknown' : 'Observed'}</certainty>`,
      `    <expires>${this.escapeXml(expiresIso)}</expires>`,
      `    <senderName>${this.escapeXml(incident.organization.name)}</senderName>`,
      `    <headline>${this.escapeXml(`[${incident.module.toUpperCase()}] ${incident.title}`)}</headline>`,
      `    <description>${this.escapeXml(
        `${incident.description ?? ''} ${fireInfo}${windInfo}`.trim(),
      )}</description>`,
      `    <instruction>${this.escapeXml(
        analysis?.recommendedAction ?? incident.legalFramework?.requiredAction ?? 'Activar protocolo HSE.',
      )}</instruction>`,
      `    <parameter><valueName>EcoCruzModule</valueName><value>${this.escapeXml(incident.module)}</value></parameter>`,
      `    <parameter><valueName>LegalFramework</valueName><value>${this.escapeXml(
        incident.legalFramework?.code ?? analysis?.matchedRegulation ?? 'SIPPCI/NFPA',
      )}</value></parameter>`,
      dispatchTargets
        ? `    <parameter><valueName>DispatchedInstitutions</valueName><value>${this.escapeXml(dispatchTargets)}</value></parameter>`
        : '',
      `    <area>`,
      `      <areaDesc>${this.escapeXml(`${incident.zone.name} - ${incident.organization.city}`)}</areaDesc>`,
      `      <circle>${lat},${lon} 0.5</circle>`,
      `    </area>`,
      `  </info>`,
      '</alert>',
    ]
      .filter(Boolean)
      .join('\n');
  }

  async exportGeoJson(organizationIdOrCode?: string, module?: EcoCruzModule) {
    let resolvedOrgId: string | undefined;
    if (organizationIdOrCode) {
      const org = await this.organizationsService.resolveOrganization(organizationIdOrCode);
      resolvedOrgId = org.id;
    }

    const [incidents, hydrants] = await Promise.all([
      this.prisma.incident.findMany({
        where: {
          ...(resolvedOrgId ? { organizationId: resolvedOrgId } : {}),
          ...(module ? { module } : {}),
        },
        include: {
          organization: { select: { id: true, name: true, externalCode: true } },
          zone: { select: { id: true, name: true, externalCode: true } },
          fireAssessment: true,
          legalFramework: { select: { code: true, lawName: true } },
        },
        orderBy: { detectedAt: 'desc' },
        take: 200,
      }),
      this.prisma.hydrant.findMany({ orderBy: { code: 'asc' } }),
    ]);

    const features: Array<Record<string, any>> = [];

    for (const inc of incidents) {
      const lat = inc.latitude ?? -17.7833;
      const lon = inc.longitude ?? -63.1821;
      features.push({
        type: 'Feature',
        id: `incident-${inc.id}`,
        geometry: {
          type: 'Point',
          coordinates: [lon, lat],
        },
        properties: {
          feature_type: 'incident',
          standard: 'NFPA-950 / ISO-22320',
          id: inc.id,
          module: inc.module,
          title: inc.title,
          category: inc.category,
          severity: inc.severity,
          status: inc.status,
          organization: inc.organization.name,
          zone: inc.zone.name,
          legal_code: inc.legalFramework?.code ?? null,
          fire_class: inc.fireAssessment?.fireClass ?? null,
          recommended_extinguishing_agent: inc.fireAssessment?.recommendedExtinguishingAgent ?? null,
          detected_at: inc.detectedAt.toISOString(),
        },
      });

      const wind = inc.windTelemetry as Record<string, any> | null;
      if (wind && typeof wind.smoke_plume_bearing_deg === 'number') {
        const plumeEndpoint = this.destinationPoint(lat, lon, wind.smoke_plume_bearing_deg, 350);
        features.push({
          type: 'Feature',
          id: `plume-${inc.id}`,
          geometry: {
            type: 'LineString',
            coordinates: [
              [lon, lat],
              [plumeEndpoint.lon, plumeEndpoint.lat],
            ],
          },
          properties: {
            feature_type: 'smoke_plume_vector',
            incident_id: inc.id,
            wind_speed_kmh: wind.wind_speed_kmh,
            wind_cardinal: wind.wind_cardinal,
            smoke_plume_bearing_deg: wind.smoke_plume_bearing_deg,
            recommended_approach_bearing_deg: wind.recommended_approach_bearing_deg,
          },
        });
      }
    }

    for (const h of hydrants) {
      features.push({
        type: 'Feature',
        id: `hydrant-${h.id}`,
        geometry: {
          type: 'Point',
          coordinates: [h.longitude, h.latitude],
        },
        properties: {
          feature_type: 'hydrant',
          code: h.code,
          hydrant_type: h.hydrantType,
          water_utility: h.waterUtility,
          operational_status: h.operationalStatus,
          flow_rate_lpm: h.flowRateLpm,
          address_ref: h.addressRef,
          zone_name: h.zoneName,
          source: h.source,
        },
      });
    }

    return {
      type: 'FeatureCollection',
      metadata: {
        generated_at: new Date().toISOString(),
        standards: ['NFPA 950', 'ISO 22320'],
        incidents_count: incidents.length,
        hydrants_count: hydrants.length,
      },
      features,
    };
  }

  private destinationPoint(lat: number, lon: number, bearingDeg: number, distanceMeters: number) {
    const R = 6371000;
    const brng = (bearingDeg * Math.PI) / 180;
    const lat1 = (lat * Math.PI) / 180;
    const lon1 = (lon * Math.PI) / 180;
    const dR = distanceMeters / R;

    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(dR) + Math.cos(lat1) * Math.sin(dR) * Math.cos(brng),
    );
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(brng) * Math.sin(dR) * Math.cos(lat1),
        Math.cos(dR) - Math.sin(lat1) * Math.sin(lat2),
      );

    return {
      lat: (lat2 * 180) / Math.PI,
      lon: (lon2 * 180) / Math.PI,
    };
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }
}
