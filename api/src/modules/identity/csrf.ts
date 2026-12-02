type Headers = Record<string, string | undefined>;

const trim = (o: string) => (o.endsWith('/') ? o.slice(0, -1) : o);

// key is `METHOD /path`; exemptKeys, noBearerKeys and bearerAuthenticates are decided by the caller.
export function csrfOk(
  method: string,
  headers: Headers,
  expectedOrigin: string,
  opts: { key?: string; exemptKeys?: Set<string>; bearerAuthenticates?: boolean; noBearerKeys?: Set<string> } = {},
): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (opts.key && opts.exemptKeys?.has(opts.key)) return true;
  // Keys that sign in have no bearer token yet, so the header cannot vouch for them.
  if (opts.bearerAuthenticates && !(opts.key && opts.noBearerKeys?.has(opts.key))) return true;
  // Set by the browser, cannot be forged by a page; absent on old Safari and some proxies.
  const site = headers['sec-fetch-site'];
  if (site) return site === 'same-origin' || site === 'none';
  const origin = headers.origin;
  // Absent Origin: not a browser (curl, scripts). A browser always sends one on state-changing requests.
  if (origin === undefined) return true;
  return origin.trim() !== '' && trim(origin) === trim(expectedOrigin);
}
