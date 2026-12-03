import { forTenant } from '../../db/tenant';
import type { SessionStore } from './ports';

export const createSessionStore = (db: Parameters<typeof forTenant>[0]): SessionStore => ({
  async find(tenantId, userId) {
    return (await forTenant(db, tenantId).getSessionState(userId)) ?? null;
  },
});
