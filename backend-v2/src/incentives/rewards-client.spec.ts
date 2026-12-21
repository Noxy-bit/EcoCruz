import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';

it('reuses a redemption request across reloads until a response confirms it', async () => {
  const script = readFileSync(resolve(__dirname, '../../../frontend/rewards.js'), 'utf8');
  const values = new Map([['ecocruz_token', 'test-session']]);
  const localStorage = { getItem: (key: string) => values.get(key), setItem: values.set.bind(values), removeItem: values.delete.bind(values) };
  const fetch = jest.fn().mockRejectedValueOnce(new Error('response lost')).mockResolvedValueOnce({ ok: true, json: async () => ({}) });
  const key = 'ecocruz:reward-request:user:item';
  const load = () => {
    const context = createContext({
      window: { ECO_CONFIG: { API_URL: '' } }, document: { hidden: true, getElementById: () => ({}), addEventListener: jest.fn() },
      setInterval: jest.fn(), localStorage, fetch, crypto: { randomUUID: jest.fn(() => 'request-1') },
    });
    runInContext(script.replace('await refresh();', ''), context);
    return context;
  };
  const redeem = (context: ReturnType<typeof load>) => runInContext(
    `send('/redemptions', 'POST', { rewardId: 'item' }, { key: '${key}', token: 'test-session' })`, context,
  );
  await redeem(load());
  expect(values.get(key)).toBe('request-1');
  await redeem(load());
  expect(fetch.mock.calls.map(([, options]) => JSON.parse(options.body).requestId)).toEqual(['request-1', 'request-1']);
  expect(values.has(key)).toBe(false);
});
