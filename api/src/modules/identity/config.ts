// The passkey is bound to RP_ID and the browser reports ORIGIN, so neither has a default (ADR-021).
// Errors name the variable and never its value.
export function passkeyConfig(env: Record<string, string | undefined> = process.env): { rpId: string; origin: string } {
  const { RP_ID: rpId, ORIGIN: raw } = env;
  if (!rpId) throw new Error('RP_ID is not set');
  if (!raw) throw new Error('ORIGIN is not set');
  const url = URL.canParse(raw) ? new URL(raw) : null;
  // A browser origin has no path, query, credentials or trailing slash.
  if (!url || raw.replace(/\/$/, '') !== url.origin) throw new Error('ORIGIN must be only scheme, host and port');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) {
    throw new Error('ORIGIN must be https, except on localhost');
  }
  if (url.hostname !== rpId && !url.hostname.endsWith(`.${rpId}`)) {
    throw new Error('ORIGIN host must be RP_ID or a subdomain of it');
  }
  return { rpId, origin: url.origin };
}
