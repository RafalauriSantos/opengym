import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SessionStore } from './ports.js';

// Payload `tenantId:uid:exp:sv:kind[:at]`. kind: 'c' cookie, 'b' bearer. at: sign-in time, base 36.
export type SessionKind = 'c' | 'b';
export interface Session {
  tenantId: string;
  uid: string;
  exp: number;
  kind: string | null;
  at: number | null;
}
export interface NewSession {
  tenantId: string;
  uid: string;
  sv: number;
  kind: SessionKind;
  ttlMs: number;
  at?: number;
  now?: number;
}

const ID = /^[A-Za-z0-9_-]+$/;

function mac(secret: string, payload: string): string {
  if (!secret || secret.length < 32) throw new Error('session secret must be at least 32 characters');
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function makeSession(secret: string, s: NewSession): string {
  if (!ID.test(s.tenantId) || !ID.test(s.uid)) throw new Error('id must match [A-Za-z0-9_-]+');
  if (!/^[cb]$/.test(s.kind)) throw new Error('kind must be "c" or "b"');
  const exp = (s.now ?? Date.now()) + s.ttlMs;
  const payload = [s.tenantId, s.uid, exp, s.sv, s.kind, ...(s.at ? [Math.floor(s.at).toString(36)] : [])].join(':');
  return `${payload}.${mac(secret, payload)}`;
}

export async function parseSession(
  secret: string,
  token: string,
  store: SessionStore,
  now: number = Date.now(),
  expectedKind?: SessionKind,
): Promise<Session | null> {
  const i = typeof token === 'string' ? token.lastIndexOf('.') : -1;
  const payload = i < 0 ? '' : token.slice(0, i);
  const expect = mac(secret, payload); // also throws on a bad secret, even for a malformed token
  if (i < 0) return null;
  try {
    if (!timingSafeEqual(Buffer.from(token.slice(i + 1)), Buffer.from(expect))) return null;
  } catch {
    return null;
  }
  const [tenantId, uid, exp, ver, kind, at] = payload.split(':');
  // This format always writes sv and kind; a token without either is malformed.
  if (!tenantId || !uid || !(Number(exp) >= now) || !ver || (kind !== 'c' && kind !== 'b')) return null;
  if (expectedKind && kind !== expectedKind) return null;
  const user = await store.find(tenantId, uid);
  if (!user || user.disabled) return null;
  const claimed = Number(ver);
  if (!Number.isInteger(claimed) || claimed !== (user.sv ?? 0)) return null;
  return { tenantId, uid, exp: Number(exp), kind, at: at ? parseInt(at, 36) || null : null };
}
