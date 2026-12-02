// Record keys in the document store. They replace the JSON file names the API used before
// (db.json, state-<id>.json), and the user id is cleaned the same way.

// An id that is empty after cleaning would share one key with every other such id: refuse it.
const clean = (id: string) => {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleaned === '') throw new Error(`invalid user id: ${JSON.stringify(id)}`);
  return cleaned;
};

export const dbKey = (): string => 'db';
export const stateKey = (userId: string): string => `state:${clean(userId)}`;
