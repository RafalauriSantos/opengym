import { randomBytes } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { ChallengeStore } from '../modules/identity/ports';
import { authChallenges } from './schema';
import type { forTenant } from './tenant';

type Db = Parameters<typeof forTenant>[0];

const TTL_MS = 5 * 60_000;

// auth_challenges is global (ADR-021), so this stays outside forTenant: at sign-in and sign-up
// there is no account yet.
export function createChallengeStore(db: Db, now: () => number = Date.now): ChallengeStore {
  return {
    async put(data) {
      const id = randomBytes(16).toString('base64url');
      const at = now();
      await db.delete(authChallenges).where(lte(authChallenges.expiresAt, new Date(at)));
      await db.insert(authChallenges).values({ ...data, id, expiresAt: new Date(at + TTL_MS) });
      return id;
    },
    // One statement: of two requests with the same id only one gets the row (neon-http has no
    // transaction).
    async take(id, kind) {
      const rows = await db.delete(authChallenges)
        .where(and(eq(authChallenges.id, id), eq(authChallenges.kind, kind), gt(authChallenges.expiresAt, new Date(now()))))
        .returning({
          challenge: authChallenges.challenge,
          tenantId: authChallenges.tenantId,
          userId: authChallenges.userId,
          displayName: authChallenges.displayName,
        });
      return rows[0] ?? null;
    },
  };
}
