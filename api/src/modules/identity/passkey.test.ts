import { PGlite } from '@electric-sql/pglite';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { createChallengeStore } from '../../db/challenges';
import { tenants } from '../../db/schema';
import { forTenant } from '../../db/tenant';
import { loginOptions, verifyLogin } from './passkey';

const RP_ID = 'gym.example.com';
const ORIGIN = 'https://gym.example.com';
const UP = 0x01;
const UV = 0x04;
const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest();

// A software authenticator: an ES256 key, its COSE form, and signed assertions.
function authenticator(id = Buffer.from('credential-1').toString('base64url')) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  // CBOR map {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y}
  const cose = Buffer.concat([
    Buffer.from('a5010203262001215820', 'hex'), Buffer.from(jwk.x!, 'base64url'),
    Buffer.from('225820', 'hex'), Buffer.from(jwk.y!, 'base64url'),
  ]);
  const assert = (challenge: string, o: { origin?: string; rpId?: string; flags?: number; counter?: number; key?: typeof privateKey } = {}) => {
    const clientData = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin: o.origin ?? ORIGIN }));
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(o.counter ?? 1);
    const authData = Buffer.concat([sha256(o.rpId ?? RP_ID), Buffer.from([o.flags ?? UP | UV]), counter]);
    return {
      id, rawId: id, type: 'public-key', clientExtensionResults: {},
      response: {
        clientDataJSON: clientData.toString('base64url'),
        authenticatorData: authData.toString('base64url'),
        signature: sign('sha256', Buffer.concat([authData, sha256(clientData)]), o.key ?? privateKey).toString('base64url'),
        userHandle: null,
      },
    };
  };
  return { id, publicKey: cose.toString('base64url'), assert };
}

describe('passkey login', () => {
  let db: ReturnType<typeof drizzle>;
  let clock: number;
  let key: ReturnType<typeof authenticator>;
  let deps: Parameters<typeof verifyLogin>[0];
  beforeEach(async () => {
    db = drizzle(new PGlite());
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../../drizzle', import.meta.url)) });
    await db.insert(tenants).values([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    // The same user id in two accounts: the credential alone must pick the right one.
    await forTenant(db, 'a').addUser({ id: 'u1', displayName: 'Ana' });
    await forTenant(db, 'b').addUser({ id: 'u1', displayName: 'Bia' });
    key = authenticator();
    await forTenant(db, 'b').addPasskey({ id: key.id, userId: 'u1', publicKey: key.publicKey });
    clock = Date.now();
    deps = { db, challenges: createChallengeStore(db, () => clock), rpId: RP_ID, origin: ORIGIN };
  }, 30000);

  async function attempt(o: Parameters<ReturnType<typeof authenticator>['assert']>[1] = {}, who = key) {
    const { cid, options } = await loginOptions(deps);
    return verifyLogin(deps, { cid, credential: who.assert(options.challenge, o) });
  }
  const passkey = () => forTenant(db, 'b').getPasskey(key.id);

  it('asks for user verification and a discoverable credential', async () => {
    const { cid, options } = await loginOptions(deps);
    expect(cid).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(options).toMatchObject({ rpId: RP_ID, userVerification: 'required', allowCredentials: [] });
    expect(options.challenge).toBeTruthy();
  });

  it('signs in the account that owns the credential and records the use', async () => {
    expect(await attempt({ counter: 7 })).toEqual({ ok: true, user: { tenantId: 'b', id: 'u1', name: 'Bia', sv: 0 } });
    expect(await passkey()).toMatchObject({ counter: 7, lastUsedAt: expect.any(Date) });
  });

  const failure = { reason: 'verify-failed', tenantId: 'b' };
  const generic = { ok: false, status: 400, error: 'verification failed', failure };
  const mismatch = { ok: false, status: 400, error: 'verification failed', code: 'origin-mismatch', failure };

  it('refuses another origin or RP ID with the origin-mismatch code', async () => {
    expect(await attempt({ origin: 'https://evil.test' })).toEqual(mismatch);
    expect(await attempt({ rpId: 'evil.test' })).toEqual(mismatch);
    expect((await passkey())?.lastUsedAt).toBeNull();
  });

  it('refuses a signature from another key', async () => {
    const other = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
    expect(await attempt({ key: other })).toEqual({ ...generic });
    expect((await passkey())?.lastUsedAt).toBeNull();
  });

  it('refuses an assertion without user verification', async () => {
    expect(await attempt({ flags: UP })).toEqual(generic);
  });

  it('refuses a counter that goes backwards', async () => {
    expect(await attempt({ counter: 5 })).toMatchObject({ ok: true });
    expect(await attempt({ counter: 5 })).toEqual({ ...generic, failure: { reason: 'counter-regression', tenantId: 'b' } });
  });

  it('refuses an unknown credential', async () => {
    const stranger = authenticator(Buffer.from('stranger').toString('base64url'));
    expect(await attempt({}, stranger)).toMatchObject({ ok: false, status: 404, code: 'unknown-credential' });
  });

  it('refuses a malformed credential', async () => {
    for (const credential of [undefined, 'x', {}, { id: 7 }, { id: 'a\u0000b' }]) {
      const { cid } = await loginOptions(deps);
      expect(await verifyLogin(deps, { cid, credential })).toMatchObject({ ok: false, status: 404, code: 'unknown-credential' });
    }
    const { cid } = await loginOptions(deps);
    expect(await verifyLogin(deps, { cid, credential: { id: key.id } })).toEqual(generic);
  });

  const expired = { ok: false, status: 400, error: 'challenge expired, try again', code: 'challenge-expired' };

  it('uses a challenge once', async () => {
    const { cid, options } = await loginOptions(deps);
    const body = { cid, credential: key.assert(options.challenge) };
    expect(await verifyLogin(deps, body)).toMatchObject({ ok: true });
    expect(await verifyLogin(deps, body)).toEqual(expired);
  });

  it('refuses a challenge of another kind, an expired one and a cid that is not a string', async () => {
    const register = await deps.challenges.put({ challenge: 'abc', kind: 'register' });
    expect(await verifyLogin(deps, { cid: register, credential: key.assert('abc') })).toEqual(expired);
    expect(await deps.challenges.take(register, 'register')).not.toBeNull();

    const { cid, options } = await loginOptions(deps);
    expect(await verifyLogin(deps, { cid: [cid], credential: key.assert(options.challenge) })).toEqual(expired);
    clock += 5 * 60_000;
    expect(await verifyLogin(deps, { cid, credential: key.assert(options.challenge) })).toEqual(expired);
  });

  it('keeps a disabled user out, and only tells whoever holds the key', async () => {
    await forTenant(db, 'b').setDisabled('u1', true);
    expect(await attempt()).toEqual({ ok: false, status: 403, error: 'this account has been disabled', code: 'disabled' });
    expect(await attempt({ origin: 'https://evil.test' })).toEqual(mismatch);
  });
});
