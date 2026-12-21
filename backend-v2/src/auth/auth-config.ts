export function validateAuthConfig(config: Record<string, unknown>) {
  if (config.NODE_ENV === 'production') {
    if (config.DEMO_BYPASS_AUTH !== 'false') {
      throw new Error('Production requires DEMO_BYPASS_AUTH=false');
    }

    const secret = typeof config.AUTH_JWT_SECRET === 'string' ? config.AUTH_JWT_SECRET.trim() : '';
    if (
      Buffer.byteLength(secret, 'utf8') < 32 ||
      /change[-_ ]?me|change[-_ ]?in[-_ ]?prod|your[_ -]/i.test(secret) ||
      secret === config.SUPABASE_SERVICE_ROLE_KEY ||
      secret === config.SUPABASE_ANON_KEY
    ) {
      throw new Error('Production requires a dedicated AUTH_JWT_SECRET of at least 32 bytes');
    }
  }
  return config;
}
