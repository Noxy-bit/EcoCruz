import { ForbiddenException } from '@nestjs/common';
import { EcoCruzModule, ExtinguishingAgent, FireClass, IncidentCategory, IncidentSeverity, IncidentStatus, UserRole } from '@prisma/client';
import { AuthUserContext } from '../auth/auth.decorators';
import { IncidentsExportService } from './incidents-export.service';

describe('IncidentsExportService (CAP XML & GeoJSON)', () => {
  const actor: AuthUserContext = {
    userId: 'user-1', organizationId: 'org-1', role: UserRole.hse_supervisor,
    institutionProfile: 'BOMBEROS', email: 'fire@example.test', isDemo: false,
  };
  const sampleIncident = {
    id: 'inc-export-1',
    organizationId: 'org-1',
    module: EcoCruzModule.eco_incendios,
    title: 'Incendio mixto aceite vegetal / tablero eléctrico',
    description: 'Foco en sector cocina e importadora',
    category: IncidentCategory.industrial_fire,
    severity: IncidentSeverity.critical,
    status: IncidentStatus.detected,
    latitude: -17.7861,
    longitude: -63.2015,
    detectedAt: new Date('2026-12-05T20:00:00.000Z'),
    windTelemetry: {
      wind_speed_kmh: 22,
      wind_cardinal: 'NO',
      smoke_plume_bearing_deg: 155,
      recommended_approach_bearing_deg: 335,
      tactical_entry_advice: 'Aproximación por flanco NO.',
    },
    organization: { id: 'org-1', name: 'Agroindustrial del Oriente S.A.', city: 'Santa Cruz', externalCode: 'ORG-AGRO-01' },
    zone: { id: 'zone-1', name: 'Almacén Químico', externalCode: 'Z-AGRO-01', latitude: -17.7861, longitude: -63.2015 },
    legalFramework: { code: 'LEY-449-DS2995', lawName: 'Ley 449', requiredAction: 'Aplicar Clase K / AFFF' },
    fireAssessment: {
      fireClass: FireClass.K,
      recommendedExtinguishingAgent: ExtinguishingAgent.wet_chemical_k,
      prohibitedAgents: ['water_jet'],
    },
    aiAnalyses: [{ recommendedAction: 'Desenergizar tablero y aplicar químico húmedo', matchedRegulation: 'LEY-449-DS2995' }],
    dispatches: [{ institution: { shortName: 'Bomberos Policía' } }],
  };

  it('exports valid CAP 1.2 XML (ITU-T X.1303)', async () => {
    const prisma = {
      incident: { findUnique: jest.fn().mockResolvedValue(sampleIncident) },
    } as any;
    const organizationsService = {} as any;
    const service = new IncidentsExportService(prisma, organizationsService);

    const xml = await service.exportCapXml('inc-export-1', actor);

    expect(xml).toContain('<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">');
    expect(xml).toContain('<severity>Extreme</severity>');
    expect(xml).toContain('<category>Fire</category>');
    expect(xml).toContain('ECOCRUZ-inc-export-1');
    expect(xml).toContain('Bomberos Policía');
  });

  it('exports GeoJSON FeatureCollection with incident, smoke plume LineString, and hydrants (NFPA 950 / ISO 22320)', async () => {
    const prisma = {
      incident: { findMany: jest.fn().mockResolvedValue([sampleIncident]) },
      hydrant: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'hyd-1',
            code: 'HID-SCZ-RC-02',
            latitude: -17.7848,
            longitude: -63.1988,
            waterUtility: 'SAGUAPAC',
            operationalStatus: 'operational',
            flowRateLpm: 1650,
            addressRef: '3er Anillo',
            zoneName: 'Roca y Coronado',
          },
        ]),
      },
    } as any;
    const organizationsService = {
      resolveOrganization: jest.fn().mockResolvedValue({ id: 'org-1' }),
    } as any;
    const service = new IncidentsExportService(prisma, organizationsService);

    const geojson = await service.exportGeoJson('ORG-AGRO-01', undefined, actor);

    expect(geojson.type).toBe('FeatureCollection');
    expect(geojson.metadata.standards).toEqual(['NFPA 950', 'ISO 22320']);
    expect(geojson.features).toHaveLength(3); // incident point + smoke plume vector + hydrant point
    expect(geojson.features[1].geometry.type).toBe('LineString');
    expect(geojson.features[2].properties.feature_type).toBe('hydrant');
    expect(prisma.incident.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: 'org-1', module: EcoCruzModule.eco_incendios },
    }));
  });

  it('refuses exports for another organization or another institutional module', async () => {
    const prisma = { incident: { findUnique: jest.fn().mockResolvedValue(sampleIncident), findMany: jest.fn() } };
    const organizations = { resolveOrganization: jest.fn().mockResolvedValue({ id: 'org-2' }) };
    const service = new IncidentsExportService(prisma as any, organizations as any);
    await expect(service.exportCapXml(sampleIncident.id, { ...actor, organizationId: 'org-2' }))
      .rejects.toThrow(ForbiddenException);
    await expect(service.exportCapXml(sampleIncident.id, { ...actor, institutionProfile: 'SAGUAPAC' }))
      .rejects.toThrow(ForbiddenException);
    await expect(service.exportGeoJson('ORG-OTHER', undefined, actor)).rejects.toThrow(ForbiddenException);
    await expect(service.exportGeoJson(undefined, EcoCruzModule.eco_basura, actor)).rejects.toThrow(ForbiddenException);
    expect(prisma.incident.findMany).not.toHaveBeenCalled();
  });
});
