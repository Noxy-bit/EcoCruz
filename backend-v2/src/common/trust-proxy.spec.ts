import type { Express } from 'express';
import { configureTrustProxy } from './trust-proxy';

describe('configureTrustProxy', () => {
  it('does not trust forwarded addresses unless configured with a positive hop count', () => {
    const set = jest.fn();
    const app = { set } as unknown as Express;
    for (const value of [undefined, '0', 'true', '1.5']) configureTrustProxy(app, value);
    expect(set).not.toHaveBeenCalled();
    configureTrustProxy(app, '1');
    expect(set).toHaveBeenCalledWith('trust proxy', 1);
  });
});
