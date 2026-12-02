import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadSecret } from '../session-secret.js';

// A file in a fresh folder, with the given content (or no file at all when undefined).
function secretFile(content) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'secret-')), 'secret');
  if (content !== undefined) fs.writeFileSync(file, content);
  return file;
}

test('creates a 64-character key on first boot and keeps it on the next', () => {
  const file = secretFile();
  const first = loadSecret(file);
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(loadSecret(file), first);
});

test('refuses an empty key file, so cookies are never signed with an empty key', () => {
  assert.throws(() => loadSecret(secretFile('')), /empty or too short/);
});

test('refuses a short key file', () => {
  assert.throws(() => loadSecret(secretFile('abc123')), /empty or too short/);
});
