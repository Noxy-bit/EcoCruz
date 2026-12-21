import { ConfigService } from '@nestjs/config';
import {
  EcoCruzModule,
  ExtinguishingAgent,
  FireClass,
  HydrantOperationalStatus,
  HydrantType,
  IncidentCategory,
  IncidentSeverity,
  OrganizationType,
  WaterUtility,
} from '@prisma/client';
import { HydrantsService } from '../hydrants/hydrants.service';
import { RoutingService } from '../routing/routing.service';
import { WindService } from '../wind/wind.service';
import { MockVisionProvider } from './providers/mock-vision.provider';
import { VisionService } from './vision.service';

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

describe('EcoCruz v2 Vision & Tactical Subsystems', () => {
  const mockOrg = {
    id: 'org-uuid-1',
    name: 'Agroindustrial del Oriente S.A.',
    type: OrganizationType.industry,
    latitude: -17.7834,
    longitude: -63.1521,
    alertThresholds: { min_severity_for_alert: 'high' },
    incentiveScheme: { points_by_severity: { low: 15, medium: 30, high: 60, critical: 100 } },
  };

  const mockZone = {
    id: 'zone-uuid-1',
    organizationId: 'org-uuid-1',
    name: 'Almacén Químico',
    zoneType: 'industrial',
    latitude: -17.7861,
    longitude: -63.2015,
  };

  function createVisionHarness(providerMode = 'mock', demo = false, environment = 'development') {
    const prisma = {
      incident: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'inc-uuid-1',
          ...data,
          detectedAt: new Date(),
        })),
      },
      aiAnalysis: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'ai-uuid-1',
          ...data,
        })),
      },
      fireAssessment: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'fa-uuid-1',
          ...data,
        })),
      },
    } as any;

    const configService = {
      get: jest.fn((key: string) => {
        if (key === 'VISION_PROVIDER') return providerMode;
        if (key === 'VISION_FALLBACK_ON_ERROR') return 'true';
        if (key === 'VISION_DEMO_MODE') return String(demo);
        if (key === 'NODE_ENV') return environment;
        return undefined;
      }),
    } as unknown as ConfigService;

    const organizationsService = {
      resolveOrganization: jest.fn().mockResolvedValue(mockOrg),
      resolveZone: jest.fn().mockResolvedValue(mockZone),
    } as any;

    const legalService = {
      findAll: jest.fn().mockResolvedValue([
        {
          code: 'LEY-449-DS2995',
          lawName: 'Ley N° 449 de Bomberos y D.S. 2995',
          category: IncidentCategory.industrial_fire,
          articleRef: 'Arts. 19 y 23 (SIPPCI)',
          summary: 'Clasificación de carga de fuego y uso de agente extintor adecuado',
        },
      ]),
      matchRegulation: jest.fn().mockResolvedValue({
        id: 'law-uuid-1',
        code: 'LEY-449-DS2995',
        lawName: 'Ley N° 449 de Bomberos y D.S. 2995',
        articleRef: 'Arts. 19 y 23 (SIPPCI)',
      }),
    } as any;

    const supabaseService = {
      uploadEvidence: jest.fn().mockResolvedValue({
        path: 'org-uuid-1/frame.jpg',
        publicUrl: 'https://ecocruz.local/evidences/org-uuid-1/frame.jpg',
        storedInSupabase: false,
      }),
    } as any;

    const alertsService = {
      triggerIfNeeded: jest
        .fn()
        .mockResolvedValue([{ id: 'alert-1', channel: 'realtime', deliveryStatus: 'sent' }]),
    } as any;

    const incentivesService = {
      creditForValidIncident: jest.fn().mockResolvedValue({ id: 'inc-led-1', points: 100 }),
    } as any;

    const windService = {
      getTelemetry: jest.fn().mockResolvedValue({
        source: 'scz-fallback',
        latitude: -17.7861,
        longitude: -63.2015,
        wind_direction_deg: 335,
        wind_cardinal: 'NO',
        wind_speed_kmh: 22,
        wind_gusts_kmh: 34,
        temperature_c: 29,
        relative_humidity_pct: 62,
        smoke_plume_bearing_deg: 155,
        smoke_plume_cardinal: 'SE',
        recommended_approach_bearing_deg: 335,
        recommended_approach_cardinal: 'NO',
        tactical_entry_advice: 'Aproximación táctica por flanco NO.',
        observed_at: new Date().toISOString(),
      }),
    } as any;

    const hydrantsService = {
      getTacticalHydrantSupport: jest.fn().mockResolvedValue({
        top_operational_hydrants: [
          {
            id: 'h-op-1',
            code: 'HID-SCZ-RC-02',
            waterUtility: WaterUtility.SAGUAPAC,
            operationalStatus: HydrantOperationalStatus.operational,
            distance_m: 318,
          },
        ],
        closer_non_operational_warnings: [
          {
            id: 'h-bad-1',
            code: 'HID-SCZ-RC-01',
            waterUtility: WaterUtility.SAGUAPAC,
            operationalStatus: HydrantOperationalStatus.damaged,
            distance_m: 12,
          },
        ],
        tactical_hydrant_note: 'ATENCIÓN BOMBEROS: HID-SCZ-RC-01 está damaged. Usar HID-SCZ-RC-02.',
      }),
    } as any;

    const routingService = {
      routeIncident: jest.fn().mockResolvedValue({
        module: EcoCruzModule.eco_incendios,
        escalation_level: 3,
        escalation_label: 'Nivel 3 — Crisis Industrial',
        dispatches: [
          { institution_code: 'INST-BOMBEROS-POL', short_name: 'Bomberos Policía', escalation_level: 2 },
          { institution_code: 'INST-DEFENSA-CIVIL', short_name: 'Defensa Civil', escalation_level: 3 },
        ],
      }),
    } as any;

    const fireIntelligenceService = {
      matchLessons: jest.fn().mockResolvedValue([
        {
          code: 'CASE-CHINA-CRUZ-2026',
          title: 'Caso Importadora China Cruz',
          locationRef: '3er Anillo y Av. Roca y Coronado',
          fireClass: FireClass.K,
          tacticalWarning: 'Priorizar Clase K / espuma AFFF sin chorro directo de agua.',
          deficiencies: ['Ausencia de supresión acorde a carga mixta'],
        },
      ]),
    } as any;

    const geminiProvider = {
      name: 'gemini',
      analyze: jest.fn().mockRejectedValue(new Error('Network offline')),
    } as any;

    const mockProvider = new MockVisionProvider();

    const service = new VisionService(
      prisma,
      configService,
      organizationsService,
      legalService,
      supabaseService,
      alertsService,
      incentivesService,
      windService,
      hydrantsService,
      routingService,
      fireIntelligenceService,
      geminiProvider,
      mockProvider,
    );

    return { service, prisma, alertsService, incentivesService, geminiProvider, routingService };
  }

  it('analyzes fire_industrial_oil with fire matrix, wind plume, nearby hydrants, gradual routing & China Cruz lessons', async () => {
    const { service, prisma, alertsService, incentivesService, routingService } =
      createVisionHarness('mock', true);

    const result = await service.analyzeAndPersist({
      organization_id: 'ORG-AGRO-01',
      zone_id: 'Z-AGRO-01',
      demo_scenario: 'fire_industrial_oil',
      description: 'Humo denso en cocina y tablero eléctrico junto a aceite vegetal',
      image_base64: `data:image/png;base64,${SAMPLE_PNG_BASE64}`,
    });

    expect(result.ai_analysis.ecocruz_module).toBe(EcoCruzModule.eco_incendios);
    expect(result.ai_analysis.fire_class).toBe(FireClass.K);
    expect(result.ai_analysis.recommended_extinguishing_agent).toBe(
      ExtinguishingAgent.wet_chemical_k,
    );
    expect(result.ai_analysis.prohibited_agents).toContain('water_jet');
    expect(result.fire_assessment).toBeTruthy();
    expect(prisma.fireAssessment.create).toHaveBeenCalledTimes(1);
    expect(result.wind_telemetry.smoke_plume_bearing_deg).toBe(155);
    expect(result.nearby_hydrants.closer_non_operational_warnings[0].code).toBe('HID-SCZ-RC-01');
    expect(result.institutional_routing.escalation_level).toBe(3);
    expect(result.fire_case_lessons[0].code).toBe('CASE-CHINA-CRUZ-2026');
    expect(result.automation.alert_triggered).toBe(true);
    expect(result.automation.mode).toBe('simulation');
    expect(result.ai_analysis.provenance).toBe('simulated');
    expect(result.automation.points_awarded).toBe(100);
    expect(routingService.routeIncident).toHaveBeenCalledTimes(1);
    expect(routingService.routeIncident).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ simulated: true }));
    expect(alertsService.triggerIfNeeded).toHaveBeenCalledTimes(1);
    expect(alertsService.triggerIfNeeded).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.anything(), 'simulation');
    expect(incentivesService.creditForValidIncident).toHaveBeenCalledTimes(1);
  });

  it('falls back to mock provider when Gemini fails and VISION_FALLBACK_ON_ERROR is enabled', async () => {
    const { service, geminiProvider, alertsService, routingService, incentivesService } = createVisionHarness('gemini');

    const result = await service.analyzeAndPersist({
      organization_id: 'ORG-AGRO-01',
      zone_id: 'Z-AGRO-01',
      description: 'Derrame de solvente químico',
      image_base64: SAMPLE_PNG_BASE64,
    });

    expect(geminiProvider.analyze).toHaveBeenCalledTimes(1);
    expect(result.ai_analysis.provider).toBe('mock-fallback');
    expect(result.ai_analysis.provenance).toBe('fallback');
    expect(result.automation).toMatchObject({ mode: 'pending_verification', alert_triggered: false, dispatches_count: 0, points_awarded: 0 });
    expect(alertsService.triggerIfNeeded).not.toHaveBeenCalled();
    expect(routingService.routeIncident).not.toHaveBeenCalled();
    expect(incentivesService.creditForValidIncident).not.toHaveBeenCalled();
    expect(result.ai_analysis.fire_class).toBe(FireClass.B);
    expect(result.ai_analysis.recommended_extinguishing_agent).toBe(ExtinguishingAgent.afff_foam);
    expect(result.ai_analysis.severity).toBe(IncidentSeverity.critical);
  });

  it('ignores the demo switch in production and does not treat model analysis as human verification', async () => {
    const { service, geminiProvider, alertsService, routingService } = createVisionHarness('gemini', true, 'production');
    geminiProvider.analyze.mockImplementationOnce(async (input) => ({
      ...(await new MockVisionProvider().analyze(input)), provider: 'gemini',
    }));
    const result = await service.analyzeAndPersist({
      organization_id: 'ORG-AGRO-01',
      zone_id: 'Z-AGRO-01',
      demo_scenario: 'fire_industrial_oil',
      image_base64: SAMPLE_PNG_BASE64,
    });
    expect(result.ai_analysis).toMatchObject({ provenance: 'model_unverified', is_valid_report: true });
    expect(result.automation.mode).toBe('pending_verification');
    expect(alertsService.triggerIfNeeded).not.toHaveBeenCalled();
    expect(routingService.routeIncident).not.toHaveBeenCalled();
  });

  it('computes wind smoke plume bearing and Santa Cruz fallback when Open-Meteo is offline', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('timeout'));
    const windService = new WindService();

    const telemetry = await windService.getTelemetry(-17.7833, -63.1821);

    expect(telemetry.source).toBe('scz-fallback');
    expect(telemetry.smoke_plume_bearing_deg).toBe((telemetry.wind_direction_deg + 180) % 360);
    expect(telemetry.tactical_entry_advice).toContain('Aproximación táctica recomendada');
    fetchSpy.mockRestore();
  });

  it('sorts hydrants by Haversine distance and triggers cooperative maintenance ticket on damaged status', async () => {
    const prisma = {
      hydrant: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'h1',
            code: 'HID-FAR',
            hydrantType: HydrantType.subterraneo,
            latitude: -17.79,
            longitude: -63.19,
            addressRef: 'Lejos',
            zoneName: 'Centro',
            waterUtility: WaterUtility.SAGUAPAC,
            operationalStatus: HydrantOperationalStatus.operational,
            flowRateLpm: 1600,
          },
          {
            id: 'h2',
            code: 'HID-NEAR-BROKEN',
            hydrantType: HydrantType.columna,
            latitude: -17.7861,
            longitude: -63.2015,
            addressRef: '3er Anillo',
            zoneName: 'Roca y Coronado',
            waterUtility: WaterUtility.SAGUAPAC,
            operationalStatus: HydrantOperationalStatus.obstructed,
            flowRateLpm: 0,
          },
        ]),
        findUnique: jest.fn().mockResolvedValue({
          id: 'h2',
          code: 'HID-NEAR-BROKEN',
          latitude: -17.7861,
          longitude: -63.2015,
          addressRef: '3er Anillo',
          zoneName: 'Roca y Coronado',
          waterUtility: WaterUtility.SAGUAPAC,
          operationalStatus: HydrantOperationalStatus.operational,
        }),
        update: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'h2',
          code: 'HID-NEAR-BROKEN',
          waterUtility: WaterUtility.SAGUAPAC,
          ...data,
        })),
      },
      hydrantStatusLog: { create: jest.fn().mockResolvedValue({ id: 'log-1' }) },
      organization: { findFirst: jest.fn().mockResolvedValue(mockOrg) },
      zone: { findFirst: jest.fn().mockResolvedValue(mockZone) },
      legalFramework: { findFirst: jest.fn().mockResolvedValue({ id: 'law-1' }) },
      incident: {
        create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'inc-hyd-1', ...data })),
      },
      alertsLog: { create: jest.fn().mockResolvedValue({ id: 'alert-hyd-1' }) },
    } as any;

    const incentivesService = {
      creditForValidIncident: jest.fn().mockResolvedValue({ id: 'led-1', points: 60 }),
    } as any;

    const hydrantsService = new HydrantsService(prisma, incentivesService);
    const nearby = await hydrantsService.findNearby(-17.7861, -63.2015, 2500);

    expect(nearby.all_nearby[0].code).toBe('HID-NEAR-BROKEN');
    expect(nearby.non_operational_alerts[0].legal_warning).toContain('DS 2995 Art. 23');
    expect(nearby.operational_hydrants[0].hydrant_type).toBe(HydrantType.subterraneo);
    expect(nearby.operational_hydrants[0].legal_warning).toContain('Art. 23 DS 2995');

    const updated = await hydrantsService.updateStatus('h2', {
      operational_status: HydrantOperationalStatus.damaged,
      notes: 'Sin presión al abrir válvula',
      photo_url: 'https://ecocruz.local/evidences/hydrant.jpg',
    });

    expect(updated.maintenance_ticket_dispatched?.routed_utility).toBe(WaterUtility.SAGUAPAC);
    expect(updated.incentive_credited).toBe(true);
    expect(updated.points_awarded).toBe(60);
  });

  it('routes incidents gradually according to EcoCruz module and severity level', async () => {
    const prisma = {
      routingRule: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'r1',
            institutionId: 'inst-1',
            escalationLevel: 1,
            autoDispatchMessage: 'Brigada HSE',
            institution: { id: 'inst-1', code: 'INST-BRIGADE', name: 'Brigada', shortName: 'Brigada', institutionType: 'internal_brigade', isActive: true },
          },
          {
            id: 'r2',
            institutionId: 'inst-2',
            escalationLevel: 2,
            autoDispatchMessage: 'Bomberos Policía',
            institution: { id: 'inst-2', code: 'INST-BOMBEROS-POL', name: 'Bomberos', shortName: 'Bomberos', institutionType: 'fire_department', isActive: true },
          },
        ]),
      },
      incidentDispatch: {
        create: jest.fn().mockImplementation(async ({ data, include }) => ({
          id: `disp-${data.institutionId}`,
          ...data,
          dispatchedAt: new Date(),
          institution:
            data.institutionId === 'inst-1'
              ? { code: 'INST-BRIGADE', name: 'Brigada', shortName: 'Brigada', institutionType: 'internal_brigade' }
              : { code: 'INST-BOMBEROS-POL', name: 'Bomberos', shortName: 'Bomberos', institutionType: 'fire_department' },
        })),
      },
    } as any;

    const routingService = new RoutingService(prisma);
    const result = await routingService.routeIncident({
      id: 'inc-1',
      module: EcoCruzModule.eco_incendios,
      severity: IncidentSeverity.high,
    } as any);

    expect(result.escalation_level).toBe(2);
    expect(result.dispatches).toHaveLength(2);
  });
});
