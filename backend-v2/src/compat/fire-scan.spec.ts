import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

it('does not register the same photo again after a simulated analysis saved it', async () => {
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
  const context = { $, api, CFG: { MAP_CENTER: [-17.8, -63.2] }, DEMO: false, toast() {}, load: async () => {} };
  await runInNewContext(`${html.slice(start, end)}
    scanPhoto = 'photo';
    analyzeScanPhoto().then(() => $('#btnScanSend').onclick());`, context);
  expect(api.mock.calls.map(([path]) => path)).toEqual(['/api/vision/analyze']);
});
