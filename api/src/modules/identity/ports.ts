export interface SessionStore {
  find(tenantId: string, userId: string): Promise<{ sv: number; disabled: boolean } | null>;
}
