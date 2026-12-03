import { csrfOk } from './csrf';

type Guarded = { ok: true; body: Record<string, unknown> } | { ok: false; response: Response };

// A passkey answer is a few KB; the old server's 5 MB is for sync.
const MAX_BODY = 64 * 1024;

const refuse = (status: number, error: string, extra?: Record<string, string>): Guarded => ({
  ok: false,
  response: Response.json({ error, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } }),
});

// Counts the bytes as they arrive: Content-Length can be absent. Null when past the limit.
async function readLimited(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString('utf8');
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

// The checks every passkey route runs before it looks at the body. No Bearer shortcut: the
// credential is in the body (ADR-019).
export async function readPasskeyRequest(request: Request, origin: string): Promise<Guarded> {
  if (!csrfOk(request.method, Object.fromEntries(request.headers), origin)) {
    return refuse(403, 'cross-origin request refused', { code: 'origin-mismatch', expected: origin });
  }
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return refuse(415, 'content-type must be application/json');
  }
  const text = await readLimited(request);
  if (text === null) return refuse(413, 'body too large');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse(400, 'invalid json');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return refuse(400, 'invalid json');
  return { ok: true, body: body as Record<string, unknown> };
}
