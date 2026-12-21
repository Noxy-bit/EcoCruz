import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

it.each([false, true])('does not duplicate a simulated scan, with description edit: %s', async (edited) => {
  const html = readFileSync(new URL('../frontend/incendios.html', `file://${process.cwd()}/`), 'utf8');
  const start = html.indexOf('let scanStream');
  const end = html.indexOf("$('#btnSim').onclick", start);
  const fields = new Map<string, any>();
  const $ = (selector: string) => {
    if (!fields.has(selector)) fields.set(selector, { value: '', classList: { add() {}, remove() {} }, click() {} });
    return fields.get(selector);
  };
  const api = jest.fn().mockResolvedValue({
    json: async () => ({ ai_analysis: { provenance: 'simulated', is_valid_report: true }, incident: { id: 'saved' } }),
  });
  const context = { $, api, edited, CFG: { MAP_CENTER: [-17.8, -63.2] }, DEMO: false, toast() {}, load: async () => {} };
  await runInNewContext(`${html.slice(start, end)}
    scanPhoto = 'photo';
    const result = analyzeScanPhoto();
    if (edited) $('#scanDesc').value = 'Nueva descripción';
    result.then(() => $('#btnScanSend').onclick());`, context);
  expect(api.mock.calls.map(([path]) => path)).toEqual(
    edited ? ['/api/vision/analyze', '/api/incidents/saved/description'] : ['/api/vision/analyze'],
  );
  if (edited) expect(api).toHaveBeenLastCalledWith('/api/incidents/saved/description', {
    method: 'PATCH', body: JSON.stringify({ description: 'Nueva descripción' }),
  });
});
