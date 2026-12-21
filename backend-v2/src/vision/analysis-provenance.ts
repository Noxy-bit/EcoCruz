export function analysisProvenance(provider?: string) {
  if (provider === 'mock-fallback') return 'fallback';
  if (provider === 'mock') return 'simulated';
  if (provider === 'gemini') return 'model_unverified';
  return 'unknown';
}
