import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync('../frontend/index.html', 'utf8');
const storage = html.slice(html.indexOf('const draftPrefix'), html.indexOf('try { sb ='));
const gps = html.slice(html.indexOf('async function refreshGps('), html.indexOf('function openLocationPicker'));
const send = html.slice(html.indexOf('async function send('), html.indexOf('/* ---------- Mis reportes:'));

it('isolates persisted drafts, restores GPS without refresh, and clears location after send and sign-out', async () => {
  const values = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  const api = jest.fn().mockResolvedValue(undefined);
  const getPosition = jest.fn().mockResolvedValue({ latitude: -17.8, longitude: -63.2 });
  await runInNewContext(`
    let session = null, tab = 'reportar', cat = 'incendio', citizen = null;
    ${storage}
    ${gps}
    ${send}
    (async () => {
      draft.incendio = { photo: 'anonymous' };
      saveDrafts();
      session = { user: { id: 'a' } };
      restoreDrafts();
      check(draft.incendio, undefined);
      draft.incendio = { photo: 'photo' };
      await refreshGps('incendio', draft.incendio);
      session = { user: { id: 'b' } };
      restoreDrafts();
      check(draft.incendio, undefined);
      session = { user: { id: 'a' } };
      restoreDrafts();
      check(draft.incendio.location.source, 'gps');
      await send('incendio');
      check(draft.incendio, undefined);
      draft.incendio = { photo: 'next' };
      await send('incendio');
      draft.incendio = { photo: 'private' };
      saveDrafts();
      clearDrafts();
      restoreDrafts();
      check(draft.incendio, undefined);
    })();
  `, {
    localStorage, api, getPosition, check: (actual: unknown, expected: unknown) => expect(actual).toBe(expected),
    $: () => ({}), gpsChip() {}, toast() {}, renderReportar() {}, SECTIONS: { incendio: { label: 'Incendio' } },
  });
  expect(getPosition).toHaveBeenCalledTimes(2);
  expect(api).toHaveBeenCalledTimes(2);
  expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({ locationSource: 'gps', latitude: -17.8 });
  expect(values.size).toBe(0);
});
