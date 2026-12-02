import crypto from 'node:crypto';
import fs from 'node:fs';

// The key that signs session cookies. An empty or short key would let anyone forge a cookie, so a
// damaged file stops the server instead of being used.
export function loadSecret(file) {
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  const secret = fs.readFileSync(file, 'utf8').trim();
  if (secret.length < 32) throw new Error(`${file} is empty or too short; delete it to make a new one (this signs everyone out)`);
  return secret;
}
