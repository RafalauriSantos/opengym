import type { DocStore } from './docstore.js';
import { dbKey, stateKey } from './keys.js';

// The whole database record and each user's state, read and written through the document store.
// `fallback` is returned when nothing was saved yet, so callers never see undefined.

export async function loadDb<T>(store: DocStore, fallback: T): Promise<T> {
  const value = await store.get<T>(dbKey());
  return value === undefined ? fallback : value;
}

export function saveDb(store: DocStore, value: unknown): Promise<void> {
  return store.put(dbKey(), value);
}

export async function loadState<T>(store: DocStore, userId: string, fallback: T): Promise<T> {
  const value = await store.get<T>(stateKey(userId));
  return value === undefined ? fallback : value;
}

export function saveState(store: DocStore, userId: string, value: unknown): Promise<void> {
  return store.put(stateKey(userId), value);
}
