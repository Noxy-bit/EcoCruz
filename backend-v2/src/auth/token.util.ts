import { createHmac, timingSafeEqual } from 'crypto';
import { UserRole } from '@prisma/client';

export interface EcoCruzTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  organizationId: string | null;
  institutionProfile: string | null;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = 4 - (input.length % 4 || 4);
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad === 4 ? 0 : pad);
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function signJwt(
  payload: Omit<EcoCruzTokenPayload, 'iat' | 'exp'>,
  secret: string,
  ttlSeconds = 86400,
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: EcoCruzTokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const headerSegment = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadSegment = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${headerSegment}.${payloadSegment}`;
  const sig = base64UrlEncode(createHmac('sha256', secret).update(data).digest());
  return `${data}.${sig}`;
}

export function verifyJwt(token: string, secret: string): EcoCruzTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const data = `${headerSeg}.${payloadSeg}`;
  const expectedSig = base64UrlEncode(createHmac('sha256', secret).update(data).digest());

  const sigBuf = Buffer.from(sigSeg);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(payloadSeg)) as EcoCruzTokenPayload;
    if (!parsed.sub || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
