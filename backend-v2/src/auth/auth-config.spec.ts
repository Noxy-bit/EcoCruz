import { randomBytes } from 'node:crypto';
import { validateAuthConfig } from './auth-config';

describe('Production authentication configuration', () => {
  const secret = randomBytes(32).toString('base64url');
  const production = { NODE_ENV: 'production', DEMO_BYPASS_AUTH: 'false', AUTH_JWT_SECRET: secret };

  it.each(['true', undefined])('rejects DEMO_BYPASS_AUTH=%s', (bypass) => {
    expect(() => validateAuthConfig({ ...production, DEMO_BYPASS_AUTH: bypass })).toThrow(
      'Production requires DEMO_BYPASS_AUTH=false',
    );
  });

  it.each([undefined, 'short', 'change-me-with-at-least-thirty-two-characters'])(
    'rejects missing or unsafe production signing configuration',
    (key) => {
      expect(() => validateAuthConfig({ ...production, AUTH_JWT_SECRET: key })).toThrow(
        'Production requires a dedicated AUTH_JWT_SECRET',
      );
    },
  );

  it('cannot reuse the service-role key and accepts a dedicated signing secret', () => {
    expect(() => validateAuthConfig({ ...production, SUPABASE_SERVICE_ROLE_KEY: secret })).toThrow();
    expect(validateAuthConfig(production)).toBe(production);
  });

  it('allows an explicitly configured local demo', () => {
    const demo = { NODE_ENV: 'development', DEMO_BYPASS_AUTH: 'true' };
    expect(validateAuthConfig(demo)).toBe(demo);
  });
});
