import { describe, expect, it } from 'vitest';
import { csrfOk } from './csrf.js';

const ORIGIN = 'https://gym.example.com';

describe('csrfOk', () => {
  it('always passes GET, HEAD and OPTIONS', () => {
    for (const m of ['GET', 'HEAD', 'OPTIONS']) {
      expect(csrfOk(m, { 'sec-fetch-site': 'cross-site', origin: 'https://evil.test' }, ORIGIN)).toBe(true);
    }
  });

  it('refuses cross-site and same-site', () => {
    expect(csrfOk('POST', { 'sec-fetch-site': 'cross-site' }, ORIGIN)).toBe(false);
    expect(csrfOk('POST', { 'sec-fetch-site': 'same-site' }, ORIGIN)).toBe(false);
  });

  it('accepts same-origin and none', () => {
    expect(csrfOk('POST', { 'sec-fetch-site': 'same-origin' }, ORIGIN)).toBe(true);
    expect(csrfOk('POST', { 'sec-fetch-site': 'none' }, ORIGIN)).toBe(true);
  });

  it('trusts Sec-Fetch-Site over Origin', () => {
    expect(csrfOk('POST', { 'sec-fetch-site': 'same-origin', origin: 'https://evil.test' }, ORIGIN)).toBe(true);
  });

  it('without Sec-Fetch-Site, refuses an Origin that differs', () => {
    expect(csrfOk('POST', { origin: 'https://evil.test' }, ORIGIN)).toBe(false);
  });

  it('accepts an equal Origin with or without trailing slash', () => {
    expect(csrfOk('POST', { origin: ORIGIN }, ORIGIN)).toBe(true);
    expect(csrfOk('POST', { origin: ORIGIN + '/' }, ORIGIN)).toBe(true);
    expect(csrfOk('POST', { origin: ORIGIN }, ORIGIN + '/')).toBe(true);
  });

  it('accepts no Origin at all', () => {
    expect(csrfOk('POST', {}, ORIGIN)).toBe(true);
  });

  it('refuses an empty, blank or "null" Origin when Sec-Fetch-Site is missing', () => {
    for (const origin of ['', '   ', 'null']) expect(csrfOk('POST', { origin }, ORIGIN)).toBe(false);
  });

  it('treats an empty Sec-Fetch-Site as missing and falls to the Origin rule', () => {
    expect(csrfOk('POST', { 'sec-fetch-site': '', origin: 'https://evil.test' }, ORIGIN)).toBe(false);
    expect(csrfOk('POST', { 'sec-fetch-site': '', origin: ORIGIN }, ORIGIN)).toBe(true);
  });

  it('finishes fast on a 16 KB Origin of slashes', () => {
    const t = performance.now();
    expect(csrfOk('POST', { origin: '/'.repeat(16384) }, ORIGIN)).toBe(false);
    expect(performance.now() - t).toBeLessThan(50);
  });

  it('ignores bearerAuthenticates on keys in noBearerKeys', () => {
    const h = { 'sec-fetch-site': 'cross-site' };
    const noBearerKeys = new Set(['POST /login']);
    expect(csrfOk('POST', h, ORIGIN, { key: 'POST /login', bearerAuthenticates: true, noBearerKeys })).toBe(false);
    expect(csrfOk('POST', h, ORIGIN, { key: 'POST /logs', bearerAuthenticates: true, noBearerKeys })).toBe(true);
  });
});
