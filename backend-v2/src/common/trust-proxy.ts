import type { Express } from 'express';

export function configureTrustProxy(app: Express, hops?: string) {
  if (hops && /^[1-9]\d?$/.test(hops)) app.set('trust proxy', Number(hops));
}
