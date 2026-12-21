import { EcoCruzModule, ExtinguishingAgent, FireClass, IncidentCategory, IncidentSeverity, IncidentStatus } from '@prisma/client';
import { IncidentsExportService } from './incidents-export.service';

describe('IncidentsExportService (CAP XML & GeoJSON)', () => {
  const sampleIncident = {
    id: 'inc-export-1',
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

    const xml = await service.exportCapXml('inc-export-1');

    expect(xml).toContain('<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">');
    expect(xml).toContain('<severity>Extreme</severity>');
    expect(xml).toContain('<category>Fire</category>');
    expect(xml).toContain('<status>Draft</status>');
    expect(xml).toContain('<certainty>Unknown</certainty>');
    expect(xml).toContain('ECOCRUZ-inc-export-1');
    expect(xml).toContain('Bomberos Policía');
  });

  it('marks mock and fallback CAP exports as exercises rather than actual alerts', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      ...sampleIncident,
      aiAnalyses: [{ ...sampleIncident.aiAnalyses[0], provider: 'mock-fallback' }],
    });
    const service = new IncidentsExportService({ incident: { findUnique } } as any, {} as any);
    expect(await service.exportCapXml('inc-export-1')).toContain('<status>Exercise</status>');
  });

  it('keeps a field-dispatched hydrant maintenance ticket without vision analysis actionable', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      ...sampleIncident, module: EcoCruzModule.eco_alcantarillado,
      category: IncidentCategory.hydrant_failure, source: 'hydrant_field_check',
      status: IncidentStatus.assigned, aiAnalyses: [],
    });
    const service = new IncidentsExportService({ incident: { findUnique } } as any, {} as any);
    const xml = await service.exportCapXml('inc-export-1');
    expect(xml).toContain('<status>Actual</status>');
    expect(xml).toContain('<scope>Public</scope>');
    expect(xml).toContain('<certainty>Observed</certainty>');
  });

  it.each(['webcam', 'upload', 'panel_incendios', 'volumedweb_frontend'])(
    'keeps legacy vision incidents from %s private even if analysis persistence failed',
    async (source) => {
      const findUnique = jest.fn().mockResolvedValue({ ...sampleIncident, source, aiAnalyses: [] });
      const service = new IncidentsExportService({ incident: { findUnique } } as any, {} as any);
      const xml = await service.exportCapXml('inc-export-1');
      expect(xml).toContain('<status>Draft</status>');
      expect(xml).toContain('<scope>Private</scope>');
      expect(xml).toContain('<certainty>Unknown</certainty>');
    },
  );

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

    const geojson = await service.exportGeoJson('ORG-AGRO-01');

    expect(geojson.type).toBe('FeatureCollection');
    expect(geojson.metadata.standards).toEqual(['NFPA 950', 'ISO 22320']);
    expect(geojson.features).toHaveLength(3); // incident point + smoke plume vector + hydrant point
    expect(geojson.features[1].geometry.type).toBe('LineString');
    expect(geojson.features[2].properties.feature_type).toBe('hydrant');
  });
});
