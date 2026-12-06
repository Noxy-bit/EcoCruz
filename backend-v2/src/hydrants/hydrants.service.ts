import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AlertChannel,
  EcoCruzModule,
  Hydrant,
  HydrantOperationalStatus,
  HydrantType,
  IncidentCategory,
  IncidentSeverity,
} from '@prisma/client';
import { IncentivesService } from '../incentives/incentives.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateHydrantStatusDto } from './hydrants.dto';

export interface HydrantWithDistance extends Hydrant {
  hydrant_type: HydrantType;
  distance_m: number;
  is_operational: boolean;
  legal_warning?: string;
}

const FAIL_STATUSES = new Set<HydrantOperationalStatus>([
  HydrantOperationalStatus.low_pressure,
  HydrantOperationalStatus.damaged,
  HydrantOperationalStatus.obstructed,
  HydrantOperationalStatus.out_of_service,
]);

@Injectable()
export class HydrantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly incentivesService: IncentivesService,
  ) {}

  async findAll() {
    return this.prisma.hydrant.findMany({ orderBy: { code: 'asc' } });
  }

  async findNearby(lat: number, lon: number, radiusMeters = 1500) {
    const all = await this.prisma.hydrant.findMany();
    const withinRadius = all
      .map((h) => this.enrichDistance(h, lat, lon))
      .filter((h) => h.distance_m <= radiusMeters)
      .sort((a, b) => a.distance_m - b.distance_m);

    const operational = withinRadius.filter((h) => h.is_operational);
    const nonOperational = withinRadius.filter((h) => !h.is_operational);

    return {
      query: { lat, lon, radius_m: radiusMeters },
      total_found: withinRadius.length,
      operational_count: operational.length,
      non_operational_alerts_count: nonOperational.length,
      operational_hydrants: operational,
      non_operational_alerts: nonOperational,
      all_nearby: withinRadius,
    };
  }

  /**
   * Used during live Vision analysis: always returns up to 3 nearest operational hydrants
   * (expanding search beyond initial radius if needed) and warns if a broken/obstructed hydrant is closer.
   */
  async getTacticalHydrantSupport(lat?: number | null, lon?: number | null) {
    const refLat = lat ?? -17.7833;
    const refLon = lon ?? -63.1821;
    const all = await this.prisma.hydrant.findMany();
    const sorted = all.map((h) => this.enrichDistance(h, refLat, refLon)).sort((a, b) => a.distance_m - b.distance_m);

    const topOperational = sorted.filter((h) => h.is_operational).slice(0, 3);
    const closestOperationalDist = topOperational[0]?.distance_m ?? Infinity;
    const closerBrokenWarnings = sorted
      .filter((h) => !h.is_operational && h.distance_m < closestOperationalDist)
      .slice(0, 3);

    const nearestOp = topOperational[0];
    const undergroundRiskNote =
      nearestOp?.hydrantType === HydrantType.subterraneo
        ? ' ATENCIÓN: el hidrante operativo más cercano es SUBTERRÁNEO (mayor riesgo de obstrucción por vehículos o tapa bloqueada — verificar despeje según Art. 23 DS 2995).'
        : '';

    const tacticalNote =
      closerBrokenWarnings.length > 0
        ? `ATENCIÓN BOMBEROS: ${closerBrokenWarnings[0].code} (${closerBrokenWarnings[0].distance_m} m) está ${closerBrokenWarnings[0].operationalStatus}. Dirigirse directamente al hidrante operativo ${nearestOp?.code ?? 'más cercano'} [${nearestOp?.hydrantType ?? 'columna'}] (${nearestOp?.distance_m ?? '?'} m).${undergroundRiskNote}`
        : nearestOp
          ? `Hidrante operativo más cercano: ${nearestOp.code} [${nearestOp.hydrantType}] (${nearestOp.waterUtility}) a ${nearestOp.distance_m} m.${undergroundRiskNote}`
          : 'No se encontraron hidrantes operativos registrados en la base.';

    return {
      top_operational_hydrants: topOperational,
      closer_non_operational_warnings: closerBrokenWarnings,
      tactical_hydrant_note: tacticalNote,
    };
  }

  async updateStatus(id: string, dto: UpdateHydrantStatusDto, userId?: string | null) {
    const hydrant = await this.prisma.hydrant.findUnique({ where: { id } });
    if (!hydrant) {
      throw new NotFoundException(`Hydrant '${id}' not found`);
    }

    const previousStatus = hydrant.operationalStatus;
    const newStatus = dto.operational_status;
    const isFailure = FAIL_STATUSES.has(newStatus);
    const ticketCode = isFailure ? `HYD-MNT-${Date.now().toString().slice(-6)}` : null;

    const updated = await this.prisma.hydrant.update({
      where: { id },
      data: {
        operationalStatus: newStatus,
        lastVerifiedAt: new Date(),
        verifiedByRole: dto.verified_by_role ?? 'field_verifier',
        ...(dto.photo_url ? { photoUrl: dto.photo_url } : {}),
      },
    });

    await this.prisma.hydrantStatusLog.create({
      data: {
        hydrantId: hydrant.id,
        previousStatus,
        newStatus,
        reportedByRole: dto.verified_by_role ?? 'field_verifier',
        notes: dto.notes,
        photoUrl: dto.photo_url,
        maintenanceTicketCode: ticketCode,
      },
    });

    let maintenanceIncident: any = null;
    let incentiveCredited: any = null;

    if (isFailure) {
      // Attach to provided org or fallback to municipal/first org for traceable ticketing & alerts
      const targetOrg = dto.organization_id
        ? await this.prisma.organization.findFirst({
            where: {
              OR: [{ id: dto.organization_id }, { externalCode: dto.organization_id }],
            },
          })
        : await this.prisma.organization.findFirst({
            where: { type: 'municipality', isActive: true },
          });

      const org = targetOrg ?? (await this.prisma.organization.findFirst({ where: { isActive: true } }));
      const zone = org
        ? await this.prisma.zone.findFirst({ where: { organizationId: org.id, isActive: true } })
        : null;

      if (org && zone) {
        const law = await this.prisma.legalFramework.findFirst({
          where: { code: 'LEY-449-DS2995' },
        });

        maintenanceIncident = await this.prisma.incident.create({
          data: {
            externalCode: ticketCode ?? undefined,
            organizationId: org.id,
            zoneId: zone.id,
            reporterId: userId ?? null,
            legalFrameworkId: law?.id ?? null,
            module: EcoCruzModule.eco_alcantarillado,
            title: `Mantenimiento de hidrante ${hydrant.code} (${hydrant.waterUtility}) — ${newStatus}`,
            description:
              dto.notes ||
              `Hidrante ${hydrant.code} reportado como ${newStatus} en ${hydrant.addressRef}. Ticket automático hacia ${hydrant.waterUtility}.`,
            category: IncidentCategory.hydrant_failure,
            severity: IncidentSeverity.high,
            status: 'assigned',
            assignedAt: new Date(),
            evidenceUrl: dto.photo_url || hydrant.photoUrl || 'https://ecocruz.local/evidences/hydrant-report.jpg',
            evidencePath: `hydrants/${hydrant.code.toLowerCase()}.jpg`,
            latitude: hydrant.latitude,
            longitude: hydrant.longitude,
            source: 'hydrant_field_check',
            reportedByLabel: dto.verified_by_role ?? 'Bombero / Verificador',
            isValidReport: Boolean(dto.photo_url),
          },
        });

        await this.prisma.alertsLog.create({
          data: {
            organizationId: org.id,
            incidentId: maintenanceIncident.id,
            severity: IncidentSeverity.high,
            channel: AlertChannel.realtime,
            target: `utility:${hydrant.waterUtility}:maintenance`,
            payload: {
              event: 'ecocruz.hydrant.maintenance_ticket',
              ticketCode,
              hydrantCode: hydrant.code,
              waterUtility: hydrant.waterUtility,
              newStatus,
              addressRef: hydrant.addressRef,
              legalRef: 'DS 2995 Art. 23 / SIPPCI',
            },
            deliveryStatus: 'sent',
          },
        });

        if (dto.photo_url) {
          incentiveCredited = await this.incentivesService.creditForValidIncident(
            maintenanceIncident,
            org,
            userId,
          );
        }
      }
    }

    return {
      hydrant: updated,
      previous_status: previousStatus,
      new_status: newStatus,
      maintenance_ticket_dispatched: isFailure
        ? {
            ticket_code: ticketCode,
            routed_utility: hydrant.waterUtility,
            incident_id: maintenanceIncident?.id ?? null,
            legal_reference:
              newStatus === HydrantOperationalStatus.obstructed
                ? 'DS 2995 Art. 23 — Prohibición de obstrucción de hidrantes y acceso a bomberos'
                : 'SIPPCI / Ley 449 — Disponibilidad operativa de red hídrica contra incendios',
          }
        : null,
      incentive_credited: Boolean(incentiveCredited),
      points_awarded: incentiveCredited?.points ?? 0,
    };
  }

  private enrichDistance(hydrant: Hydrant, lat: number, lon: number): HydrantWithDistance {
    const distanceM = Math.round(this.haversineMeters(lat, lon, hydrant.latitude, hydrant.longitude));
    const isOperational = hydrant.operationalStatus === HydrantOperationalStatus.operational;
    let legalWarning: string | undefined;

    if (hydrant.operationalStatus === HydrantOperationalStatus.obstructed) {
      legalWarning = 'Infracción DS 2995 Art. 23: prohibido obstruir acceso a hidrantes.';
    } else if (!isOperational) {
      legalWarning = `Hidrante no operativo (${hydrant.operationalStatus}) — reportar a ${hydrant.waterUtility}.`;
    } else if (hydrant.hydrantType === HydrantType.subterraneo) {
      legalWarning = 'Hidrante subterráneo: mayor riesgo de obstrucción superficial (Art. 23 DS 2995).';
    }

    return {
      ...hydrant,
      hydrant_type: hydrant.hydrantType,
      distance_m: distanceM,
      is_operational: isOperational,
      ...(legalWarning ? { legal_warning: legalWarning } : {}),
    };
  }

  private haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}
