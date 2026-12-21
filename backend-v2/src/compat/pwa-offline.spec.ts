import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

describe('citizen PWA', () => {
  const frontend = resolve(__dirname, '../../../frontend');

  it('provides regular and maskable icons at both installable sizes', () => {
    const manifest = JSON.parse(readFileSync(resolve(frontend, 'manifest.webmanifest'), 'utf8'));
    expect(manifest.display).toBe('standalone');
    for (const purpose of ['any', 'maskable']) {
      for (const size of [192, 512]) {
        const icon = manifest.icons.find((entry: { purpose: string; sizes: string }) =>
          entry.purpose === purpose && entry.sizes === `${size}x${size}`,
        );
        const png = readFileSync(resolve(frontend, icon.src));
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
      }
    }
  });

  it('caches only the offline fallback and never handles API or evidence requests', async () => {
    const listeners: Record<string, (event: unknown) => void> = {};
    const origin = 'https://app.example.test';
    const fallback = new Response('Sin conexión');
    const add = jest.fn().mockResolvedValue(undefined);
    runInNewContext(readFileSync(resolve(frontend, 'sw.js'), 'utf8'), {
      self: {
        location: { origin },
        registration: { scope: origin + '/frontend/' },
        addEventListener: (name: string, listener: () => void) => { listeners[name] = listener; },
      },
      URL,
      caches: {
        open: async () => ({ add }),
        match: async () => fallback,
      },
      fetch: jest.fn().mockRejectedValue(new Error('offline')),
    });
    const waitUntil = jest.fn();
    listeners.install({ waitUntil });
    await waitUntil.mock.calls[0][0];
    expect(add.mock.calls).toEqual([['./offline.html']]);

    function request(path: string, method = 'GET', mode = 'navigate') {
      const respondWith = jest.fn();
      listeners.fetch({ request: { url: new URL(path, origin).href, method, mode }, respondWith });
      return respondWith.mock.calls[0]?.[0];
    }
    await expect(request('/frontend/index.html')).resolves.toBe(fallback);
    expect(request('/frontend/', 'POST')).toBeUndefined();
    expect(request('/frontend/', 'GET', 'cors')).toBeUndefined();
    expect(request('/reports/mine')).toBeUndefined();
    expect(request('/frontend/admin.html')).toBeUndefined();
    expect(request('/evidences/photo.png')).toBeUndefined();
    expect(request('https://storage.example.test/frontend/')).toBeUndefined();
    expect(add).toHaveBeenCalledTimes(1);
  });
});
