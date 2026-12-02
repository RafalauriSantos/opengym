/* The contract the Next.js port must keep: these tests describe what the current api/server.js
   answers on the public routes the frontend needs, as api/openapi.yaml documents them. The same
   assertions are meant to be pointed at the port later. Real server.js in a child. */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { boundPort } from './helpers.mjs';

const API_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let api;

before(async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-contract-'));
  fs.writeFileSync(path.join(dataDir, 'secret'), crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  fs.writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify({
    users: [{ id: 'u_contract_1', name: 'One', created: new Date().toISOString() }], creds: [], subs: [], invites: []
  }));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: API_DIR, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: '0', DATA_DIR: dataDir, ORIGIN: 'http://localhost:8080', RP_ID: 'localhost' }
  });
  let log = '';
  child.stdout.on('data', d => log += d);
  child.stderr.on('data', d => log += d);
  t.after(() => { child.kill('SIGKILL'); fs.rmSync(dataDir, { recursive: true, force: true }); });
  api = `http://127.0.0.1:${await boundPort(child, () => log)}`;
});

const get = async p => { const r = await fetch(api + p); return { r, body: await r.json() }; };

test('GET /api/health: 200 { ok: true, users, writable: true }', async () => {
  const { r, body } = await get('/api/health');
  assert.equal(r.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.writable, true);
  assert.equal(body.users, 1); // the seeded db.json has one user
});

test('GET /api/config (anonymous): flags, signed_in false, no coach key', async () => {
  const { r, body } = await get('/api/config');
  assert.equal(r.status, 200);
  assert.equal(typeof body.invite_only, 'boolean');
  assert.equal(typeof body.allow_guest, 'boolean');
  assert.equal(body.signed_in, false);
  // "A caller with no session gets no key at all"
  assert.equal('coach' in body, false);
  // password_login is present only with PASSWORD_LOGIN=1, and then it is true
  if ('password_login' in body) assert.equal(body.password_login, true);
});

test('GET /api/config: media block carries the documented caps (MEDIA_UPLOADS on by default)', async () => {
  const { body } = await get('/api/config');
  for (const k of ['imageMB', 'gifMB', 'videoMB', 'videoSec', 'audioMB', 'quotaMB']) {
    assert.equal(typeof body.media[k], 'number', `media.${k}`);
  }
  assert.equal(body.media.sounds, true);
  assert.equal(body.media.avatar, true);
});

test('GET /api/me (no session): 401 { error: "not signed in" }', async () => {
  const { r, body } = await get('/api/me');
  assert.equal(r.status, 401);
  assert.deepEqual(body, { error: 'not signed in' });
});
