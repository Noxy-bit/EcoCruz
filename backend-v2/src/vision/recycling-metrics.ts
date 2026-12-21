import { EcoCruzModule } from '@prisma/client';

export function recyclingMetrics(
  module: EcoCruzModule,
  analysis?: { provider?: string; isValidReport?: boolean; rawResponse?: unknown },
) {
  if (module !== EcoCruzModule.eco_basura) {
    return { recyclableCount: 0, nonRecyclableCount: 0, level: null };
  }

  const raw = analysis?.rawResponse;
  const items = raw && typeof raw === 'object' && 'recycling_items' in raw
    ? raw.recycling_items : undefined;
  if (analysis?.provider !== 'gemini' || !analysis.isValidReport || !Array.isArray(items) || !items.length) {
    return { recyclableCount: null, nonRecyclableCount: null, level: 'UNCLASSIFIED' };
  }

  let recyclableCount = 0;
  for (const item of items) {
    if (!item || typeof item.label !== 'string' || !item.label.trim() || typeof item.recyclable !== 'boolean') {
      return { recyclableCount: null, nonRecyclableCount: null, level: 'UNCLASSIFIED' };
    }
    if (item.recyclable) recyclableCount += 1;
  }
  return {
    recyclableCount,
    nonRecyclableCount: items.length - recyclableCount,
    level: recyclableCount === 0 ? 'NONE' : recyclableCount <= 3 ? 'LOW' : recyclableCount <= 7 ? 'MEDIUM' : 'HIGH',
  };
}
