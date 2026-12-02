// __Host- makes the browser refuse a Domain attribute, so a sibling subdomain cannot plant a
// shadowing cookie. It requires Secure, hence the plain name for local http only.
export const cookieName = (secure: boolean) => (secure ? '__Host-gymsid' : 'gymsid');

type SameSite = 'Lax' | 'Strict';

const flags = (secure: boolean, maxAge: number, sameSite: SameSite) =>
  `Path=/; Max-Age=${maxAge}; HttpOnly;${secure ? ' Secure;' : ''} SameSite=${sameSite}`;

export const setCookie = (secure: boolean, value: string, maxAgeSec: number, sameSite: SameSite = 'Lax') =>
  `${cookieName(secure)}=${value}; ${flags(secure, maxAgeSec, sameSite)}`;

export const clearCookie = (secure: boolean, sameSite: SameSite = 'Lax') =>
  `${cookieName(secure)}=; ${flags(secure, 0, sameSite)}`;

// The value of `name`, or null when absent or when it appears twice with different values
// (somebody else set one; there is no safe way to guess which is the real session).
export function parseCookie(header: string | undefined, name: string): string | null {
  const vals: string[] = [];
  for (const c of (header ?? '').split(';')) {
    const i = c.indexOf('=');
    if (i >= 0 && c.slice(0, i).trim() === name) vals.push(c.slice(i + 1).trim());
  }
  return vals.length && vals.every((v) => v === vals[0]) ? vals[0]! : null;
}
