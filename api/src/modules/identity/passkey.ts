import { generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { isMisconfigured } from '../../../verify-error';
import { findTenantByPasskeyId, forTenant } from '../../db/tenant';
import type { ChallengeStore } from './ports';

type Deps = { db: Parameters<typeof forTenant>[0]; challenges: ChallengeStore; rpId: string; origin: string };
export type LoginResult =
  | { ok: true; user: { tenantId: string; id: string; name: string; sv: number } }
  // `failure` is for the server log only, never the response.
  | { ok: false; status: number; error: string; code?: string; failure?: Failure };
type Failure = { reason: 'verify-failed' | 'counter-regression'; tenantId: string };

// Both ids are base64url. Anything else never reaches the database.
const B64URL = /^[A-Za-z0-9_-]+$/;
const isId = (v: unknown): v is string => typeof v === 'string' && B64URL.test(v);

const refuse = (status: number, error: string, code?: string, failure?: Failure): LoginResult =>
  ({ ok: false, status, error, ...(code ? { code } : {}), ...(failure ? { failure } : {}) });
const unknown = () => refuse(404, 'unknown passkey, create a profile first', 'unknown-credential');

// No allowCredentials: the passkey says who is signing in (ADR-021).
export async function loginOptions({ challenges, rpId }: Pick<Deps, 'challenges' | 'rpId'>) {
  const options = await generateAuthenticationOptions({ rpID: rpId, userVerification: 'required', allowCredentials: [] });
  const cid = await challenges.put({ challenge: options.challenge, kind: 'login' });
  return { cid, options };
}

// `publicKey` is stored as base64url of the COSE bytes; registration must write it the same way.
export async function verifyLogin({ db, challenges, rpId, origin }: Deps, body: Record<string, unknown>): Promise<LoginResult> {
  const challenge = isId(body.cid) ? await challenges.take(body.cid, 'login') : null;
  if (!challenge) return refuse(400, 'challenge expired, try again', 'challenge-expired');

  const credential = body.credential as Parameters<typeof verifyAuthenticationResponse>[0]['response'] | undefined;
  const id: unknown = credential?.id;
  if (!credential || !isId(id)) return unknown();
  const tenantId = await findTenantByPasskeyId(db, id);
  if (!tenantId) return unknown();
  const account = forTenant(db, tenantId);
  const passkey = await account.getPasskey(id);
  if (!passkey) return unknown();

  let counter: number;
  try {
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response: credential,
      expectedChallenge: challenge.challenge,
      expectedOrigin: origin,
      expectedRPID: rpId,
      requireUserVerification: true,
      credential: { id, publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')), counter: passkey.counter },
    });
    if (!verified) return refuse(400, 'verification failed', undefined, { reason: 'verify-failed', tenantId });
    counter = authenticationInfo.newCounter;
  } catch (e) {
    // The library's message quotes the request, so it is neither returned nor logged.
    // The library checks the counter before the signature, so this reason does not prove who sent it.
    const reason = e instanceof Error && /^Response counter value/.test(e.message) ? 'counter-regression' : 'verify-failed';
    return refuse(400, 'verification failed', isMisconfigured(e) ? 'origin-mismatch' : undefined, { reason, tenantId });
  }

  // Checked after the signature: only whoever holds the key learns that the account is disabled.
  const user = await account.getUser(passkey.userId);
  if (!user) return unknown();
  if (user.disabled) return refuse(403, 'this account has been disabled', 'disabled');
  await account.touchPasskey(id, counter);
  return { ok: true, user: { tenantId, id: user.id, name: user.displayName, sv: user.sessionVersion } };
}
