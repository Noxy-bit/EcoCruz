import { HydrantOperationalStatus, HydrantType, WaterUtility } from '@prisma/client';
import { HydrantsService } from './hydrants.service';

describe('HydrantsService', () => {
  const sampleHydrants = [
    {
      id: 'hyd-col-1',
      code: 'SAG-COL-001',
      waterUtility: WaterUtility.SAGUAPAC,
      hydrantType: HydrantType.columna,
      operationalStatus: HydrantOperationalStatus.operational,
      latitude: -17.783,
      longitude: -63.182,
      addressRef: 'Casco Viejo',
      zoneName: 'Centro',
      flowRateLpm: 1500,
    },
    {
      id: 'hyd-sub-1',
      code: 'SAG-SUB-009',
      waterUtility: WaterUtility.SAGUAPAC,
      hydrantType: HydrantType.subterraneo,
      operationalStatus: HydrantOperationalStatus.operational,
      latitude: -17.7804,
      longitude: -63.1818,
      addressRef: 'Calle Charcas esq. 24 de Septiembre',
      zoneName: '1er Anillo Centro',
      flowRateLpm: 1200,
    },
    {
      id: 'hyd-sub-2',
      code: 'COOP-COOPLAN-P3M-02',
      waterUtility: WaterUtility.COOPLAN_LTDA,
      hydrantType: HydrantType.subterraneo,
      operationalStatus: HydrantOperationalStatus.obstructed,
      latitude: -17.8364,
      longitude: -63.1365,
      addressRef: 'Av. Principal Plan 3 Mil',
      zoneName: 'Plan 3 Mil',
      flowRateLpm: 900,
    },
  ];

  it('returns all registered hydrants including subterranean ones in findAll()', async () => {
    const prisma = {
      hydrant: { findMany: jest.fn().mockResolvedValue(sampleHydrants) },
    } as any;
    const service = new HydrantsService(prisma, {} as any);

    const all = await service.findAll();

    expect(prisma.hydrant.findMany).toHaveBeenCalledWith({ orderBy: { code: 'asc' } });
    expect(all).toHaveLength(3);
    expect(all.filter((h) => h.hydrantType === HydrantType.subterraneo)).toHaveLength(2);
  });

  it('does not recommend an operational hydrant when none are verified as operational', async () => {
    const findMany = jest.fn().mockResolvedValue(
      sampleHydrants.map((hydrant) => ({ ...hydrant, operationalStatus: HydrantOperationalStatus.unverified })),
    );
    const service = new HydrantsService({ hydrant: { findMany } } as any, {} as any);
    const support = await service.getTacticalHydrantSupport(-17.783, -63.182);
    expect(support.top_operational_hydrants).toEqual([]);
    expect(support.closer_non_operational_warnings).toHaveLength(3);
    expect(support.tactical_hydrant_note).toBe('No se encontraron hidrantes operativos registrados en la base.');
  });

  it('enriches nearby hydrants with hydrant_type and subterranean legal warnings', async () => {
    const prisma = {
      hydrant: { findMany: jest.fn().mockResolvedValue(sampleHydrants) },
    } as any;
    const service = new HydrantsService(prisma, {} as any);

    const nearby = await service.findNearby(-17.783, -63.182, 1500);

    expect(nearby.operational_hydrants.some((h) => h.hydrant_type === HydrantType.subterraneo)).toBe(true);
    const sub = nearby.operational_hydrants.find((h) => h.code === 'SAG-SUB-009');
    expect(sub?.legal_warning).toContain('Art. 23 DS 2995');
  });
});
