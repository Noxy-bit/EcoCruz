import { EcoCruzModule } from '@prisma/client';
import { recyclingMetrics } from './recycling-metrics';

describe('recycling metrics', () => {
  const module = EcoCruzModule.eco_basura;
  const paper = { label: 'Papel', recyclable: true };
  const soiled = { label: 'Servilleta sucia', recyclable: false };
  const analysis = (recycling_items: unknown) => ({
    provider: 'gemini', isValidReport: true, rawResponse: { recycling_items },
  });

  it('counts both classifications and distinguishes a real zero from missing data', () => {
    expect(recyclingMetrics(module, analysis([paper, soiled]))).toEqual({
      recyclableCount: 1, nonRecyclableCount: 1, level: 'LOW',
    });
    expect(recyclingMetrics(module, analysis([soiled]))).toEqual({
      recyclableCount: 0, nonRecyclableCount: 1, level: 'NONE',
    });
  });

  it.each([undefined, [], ['paper'], [paper, { label: 'Unknown', recyclable: null }]])(
    'does not convert missing, historical or partial evidence into numeric counts',
    (items) => {
      expect(recyclingMetrics(module, analysis(items))).toEqual({
        recyclableCount: null, nonRecyclableCount: null, level: 'UNCLASSIFIED',
      });
    },
  );

  it('does not classify simulated or invalid reports', () => {
    for (const invalid of [
      { ...analysis([paper]), provider: 'mock-fallback' }, { ...analysis([paper]), isValidReport: false },
    ]) {
      expect(recyclingMetrics(module, invalid).level).toBe('UNCLASSIFIED');
    }
  });
});
