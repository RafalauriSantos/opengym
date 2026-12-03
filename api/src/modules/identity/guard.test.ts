import { describe, expect, it } from 'vitest';
import { readPasskeyRequest } from './guard';

const ORIGIN = 'https://gym.example.com';
const LIMIT = 64 * 1024;

function req(body: BodyInit | null = '{"cid":"x"}', headers: Record<string, string> = {}) {
  const h = new Headers({ 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers });
  for (const [k, v] of Object.entries(headers)) if (v === '') h.delete(k);
  // duplex is required by Node for a stream body and is missing from the DOM types.
  return new Request(`${ORIGIN}/api/login/verify`, { method: 'POST', headers: h, body, duplex: 'half' } as RequestInit);
}

async function refusal(request: Request) {
  const r = await readPasskeyRequest(request, ORIGIN);
  if (r.ok) throw new Error('accepted');
  expect(r.response.headers.get('cache-control')).toBe('no-store');
  return { status: r.response.status, body: await r.response.json() };
}

const mismatch = { status: 403, body: { error: 'cross-origin request refused', code: 'origin-mismatch', expected: ORIGIN } };

describe('readPasskeyRequest', () => {
  it('returns the parsed object', async () => {
    expect(await readPasskeyRequest(req(), ORIGIN)).toEqual({ ok: true, body: { cid: 'x' } });
    expect(await readPasskeyRequest(req('{}', { 'content-type': 'Application/JSON; charset=utf-8' }), ORIGIN))
      .toEqual({ ok: true, body: {} });
  });

  it('refuses a cross-site or same-site request', async () => {
    for (const site of ['cross-site', 'same-site']) {
      expect(await refusal(req('{}', { 'sec-fetch-site': site }))).toEqual(mismatch);
    }
  });

  it('refuses another Origin when Sec-Fetch-Site is missing', async () => {
    expect(await refusal(req('{}', { 'sec-fetch-site': '', origin: 'https://evil.test' }))).toEqual(mismatch);
  });

  it('accepts our own Origin when Sec-Fetch-Site is missing', async () => {
    expect(await readPasskeyRequest(req('{}', { 'sec-fetch-site': '', origin: ORIGIN }), ORIGIN))
      .toEqual({ ok: true, body: {} });
  });

  it('gives a Bearer header no shortcut', async () => {
    expect(await refusal(req('{}', { 'sec-fetch-site': 'cross-site', authorization: 'Bearer x' }))).toEqual(mismatch);
  });

  it('checks the origin before looking at the body', async () => {
    expect(await refusal(req('nope', { 'sec-fetch-site': 'cross-site', 'content-type': 'text/plain' }))).toEqual(mismatch);
  });

  it.each(['', 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', 'application/jsonp'])(
    'answers 415 to content-type "%s"', async type => {
      const r = req(new TextEncoder().encode('{}'), { 'content-type': type });
      expect(await refusal(r)).toEqual({ status: 415, body: { error: 'content-type must be application/json' } });
    });

  it('accepts a body of exactly the limit and answers 413 one byte past it', async () => {
    const sized = (n: number) => JSON.stringify({ a: 'x'.repeat(n - 8) });
    expect((await readPasskeyRequest(req(sized(LIMIT)), ORIGIN)).ok).toBe(true);
    expect(await refusal(req(sized(LIMIT + 1)))).toEqual({ status: 413, body: { error: 'body too large' } });
  });

  it('stops an endless stream that has no Content-Length', async () => {
    let cancelled = false;
    const stream = new ReadableStream({
      pull: c => c.enqueue(new Uint8Array(16 * 1024)),
      cancel: () => { cancelled = true; },
    });
    const request = req(stream);
    expect(request.headers.get('content-length')).toBeNull();
    expect((await refusal(request)).status).toBe(413);
    expect(cancelled).toBe(true);
  });

  it.each([null, '', '{', 'null', '[]', '"a"', '7', 'true'])('answers 400 to the body %j', async body => {
    expect(await refusal(req(body))).toEqual({ status: 400, body: { error: 'invalid json' } });
  });
});
