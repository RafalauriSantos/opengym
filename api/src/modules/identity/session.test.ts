import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { makeSession, parseSession } from './session.js';
import type { SessionStore } from './ports.js';

const SECRET = 's'.repeat(32);
const NOW = 1_700_000_000_000;
const DAY = 86_400_000;
const mac = (payload: string, secret = SECRET) => createHmac('sha256', secret).update(payload).digest('base64url');
const signed = (payload: string, secret = SECRET) => `${payload}.${mac(payload, secret)}`;
const storeWith = (user: { sv: number; disabled: boolean } | null): SessionStore => ({ find: async () => user });
const live = storeWith({ sv: 0, disabled: false });
const mk = (over = {}) => makeSession(SECRET, { tenantId: 't1', uid: 'u1', sv: 0, kind: 'c', ttlMs: DAY, now: NOW, ...over });

describe('session', () => {
  it('round trips the payload', async () => {
    const s = await parseSession(SECRET, mk({ at: NOW }), live, NOW);
    expect(s).toEqual({ tenantId: 't1', uid: 'u1', exp: NOW + DAY, kind: 'c', at: NOW });
  });

  it('asks the store for the tenant and user in the token', async () => {
    const calls: unknown[] = [];
    const store: SessionStore = { find: async (t, u) => (calls.push([t, u]), { sv: 0, disabled: false }) };
    await parseSession(SECRET, mk(), store, NOW);
    expect(calls).toEqual([['t1', 'u1']]);
  });

  it('returns null for a tampered payload', async () => {
    const [p, m] = mk().split('.');
    expect(await parseSession(SECRET, p!.replace('u1', 'u2') + '.' + m, live, NOW)).toBeNull();
  });

  it('returns null for a tampered mac', async () => {
    const t = mk();
    expect(await parseSession(SECRET, t.slice(0, -2) + 'AA', live, NOW)).toBeNull();
  });

  it('returns null, without throwing, for a mac of a different length', async () => {
    expect(await parseSession(SECRET, mk() + 'x', live, NOW)).toBeNull();
    expect(await parseSession(SECRET, mk().slice(0, -5), live, NOW)).toBeNull();
  });

  it('returns null without a dot', async () => {
    expect(await parseSession(SECRET, 'nodot', live, NOW)).toBeNull();
    expect(await parseSession(SECRET, '', live, NOW)).toBeNull();
  });

  it('returns null for another secret', async () => {
    expect(await parseSession('x'.repeat(32), mk(), live, NOW)).toBeNull();
  });

  it('returns null once expired and accepts it before', async () => {
    expect(await parseSession(SECRET, mk(), live, NOW + DAY + 1)).toBeNull();
    expect(await parseSession(SECRET, mk(), live, NOW + DAY - 1)).not.toBeNull();
  });

  it('returns null when sv differs from the current one', async () => {
    expect(await parseSession(SECRET, mk({ sv: 1 }), live, NOW)).toBeNull();
    expect(await parseSession(SECRET, mk(), storeWith({ sv: 2, disabled: false }), NOW)).toBeNull();
  });

  it('returns null for a token without sv or without kind (this format always writes both)', async () => {
    expect(await parseSession(SECRET, signed(`t1:u1:${NOW + DAY}`), live, NOW)).toBeNull();
    expect(await parseSession(SECRET, signed(`t1:u1:${NOW + DAY}:0`), live, NOW)).toBeNull();
    expect(await parseSession(SECRET, signed(`t1:u1:${NOW + DAY}:0:x`), live, NOW)).toBeNull();
  });

  it('returns null for an sv that is not an integer', async () => {
    for (const sv of ['abc', '1.5']) {
      expect(await parseSession(SECRET, signed(`t1:u1:${NOW + DAY}:${sv}:c`), live, NOW)).toBeNull();
    }
  });

  it('returns null for a non integer sv, whatever the store holds', async () => {
    for (const sv of ['abc', '1.5']) {
      for (const stored of [0, 1.5, NaN]) {
        expect(await parseSession(SECRET, signed(`t1:u1:${NOW + DAY}:${sv}:c`), storeWith({ sv: stored, disabled: false }), NOW)).toBeNull();
      }
    }
  });

  it('returns null for an empty sv field', async () => {
    expect(await parseSession(SECRET, signed(`t1:u1:${NOW + DAY}::c`), live, NOW)).toBeNull();
  });

  it('reads a store sv of undefined as 0', async () => {
    const store = { find: async () => ({ disabled: false }) } as unknown as SessionStore;
    expect(await parseSession(SECRET, mk(), store, NOW)).not.toBeNull();
  });

  it('accepts exp exactly equal to now', async () => {
    expect(await parseSession(SECRET, mk(), live, NOW + DAY)).not.toBeNull();
  });

  it('returns null for a non numeric exp', async () => {
    expect(await parseSession(SECRET, signed('t1:u1:abc:0:c'), live, NOW)).toBeNull();
  });

  it('returns null for a token that is not a string, but still throws on a bad secret', async () => {
    for (const t of [undefined, null, 5, {}]) expect(await parseSession(SECRET, t as never, live, NOW)).toBeNull();
    await expect(parseSession('', undefined as never, live, NOW)).rejects.toThrow();
  });

  it('returns null when expectedKind differs or the kind is missing', async () => {
    expect(await parseSession(SECRET, mk(), live, NOW, 'c')).not.toBeNull();
    expect(await parseSession(SECRET, mk(), live, NOW, 'b')).toBeNull();
    expect(await parseSession(SECRET, signed(`t1:u1:${NOW + DAY}:0`), live, NOW, 'c')).toBeNull();
  });

  it('returns null for a hand-signed token whose id contains ":"', async () => {
    expect(await parseSession(SECRET, signed(`t1:a:b:${NOW + DAY}:0:c`), live, NOW)).toBeNull();
  });

  it('returns null for a disabled or unknown user', async () => {
    expect(await parseSession(SECRET, mk(), storeWith({ sv: 0, disabled: true }), NOW)).toBeNull();
    expect(await parseSession(SECRET, mk(), storeWith(null), NOW)).toBeNull();
  });

  it('refuses an id with the delimiter', () => {
    expect(() => mk({ uid: 'a:b' })).toThrow();
    expect(() => mk({ tenantId: 'a:b' })).toThrow();
  });

  it('refuses ids and kind outside the allowed charset', () => {
    for (const bad of ['', 'a;b', 'a\rb', 'a\nb', 'a b']) {
      expect(() => mk({ uid: bad })).toThrow();
      expect(() => mk({ tenantId: bad })).toThrow();
    }
    for (const kind of ['x', '', 'cb']) expect(() => mk({ kind })).toThrow();
    expect(() => mk({ uid: 'Ab_9-z' })).not.toThrow();
  });

  it('returns null when the tenant is changed without re-signing', async () => {
    const [p, m] = mk().split('.');
    expect(await parseSession(SECRET, p!.replace('t1', 't2') + '.' + m, live, NOW)).toBeNull();
  });

  it('throws without a secret or with one shorter than 32', async () => {
    const args = { tenantId: 't', uid: 'u', sv: 0, kind: 'c', ttlMs: DAY } as const;
    expect(() => makeSession('', args)).toThrow();
    expect(() => makeSession('s'.repeat(31), args)).toThrow();
    await expect(parseSession('', mk(), live, NOW)).rejects.toThrow();
    await expect(parseSession('s'.repeat(31), mk(), live, NOW)).rejects.toThrow();
  });
});
