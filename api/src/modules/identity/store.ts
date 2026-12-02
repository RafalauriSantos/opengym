import { forTenant } from '../../db/tenant.js';
import type { SessionStore } from './ports.js';

export const createSessionStore = (db: Parameters<typeof forTenant>[0]): SessionStore => ({
  async find(tenantId, userId) {
    return (await forTenant(db, tenantId).getSessionState(userId)) ?? null;
  },
});
