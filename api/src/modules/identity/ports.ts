export interface SessionStore {
  find(tenantId: string, userId: string): Promise<{ sv: number; disabled: boolean } | null>;
}

export type ChallengeKind = 'login' | 'register' | 'add';

export interface NewChallenge {
  challenge: string;
  kind: ChallengeKind;
  tenantId?: string;
  userId?: string;
  displayName?: string;
}

export interface ChallengeStore {
  put(data: NewChallenge): Promise<string>;
  take(id: string, kind: ChallengeKind): Promise<{
    challenge: string;
    tenantId: string | null;
    userId: string | null;
    displayName: string | null;
  } | null>;
}
