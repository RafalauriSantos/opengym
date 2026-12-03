import { describe, expect, it } from 'vitest';
import { passkeyConfig } from './config';

const env = (RP_ID?: string, ORIGIN?: string) => ({ RP_ID, ORIGIN });

describe('passkeyConfig', () => {
  it('accepts the same host, a subdomain and local http', () => {
    expect(passkeyConfig(env('gym.example.com', 'https://gym.example.com')))
      .toEqual({ rpId: 'gym.example.com', origin: 'https://gym.example.com' });
    expect(passkeyConfig(env('example.com', 'https://gym.example.com')).origin).toBe('https://gym.example.com');
    expect(passkeyConfig(env('localhost', 'http://localhost:3000')).origin).toBe('http://localhost:3000');
  });

  it('drops a trailing slash, which would never match a browser origin', () => {
    expect(passkeyConfig(env('example.com', 'https://example.com/')).origin).toBe('https://example.com');
  });

  it('has no default: both variables are required', () => {
    expect(() => passkeyConfig(env(undefined, 'https://example.com'))).toThrow(/RP_ID/);
    expect(() => passkeyConfig(env('', 'https://example.com'))).toThrow(/RP_ID/);
    expect(() => passkeyConfig(env('example.com'))).toThrow(/ORIGIN/);
    expect(() => passkeyConfig(env('example.com', ''))).toThrow(/ORIGIN/);
  });

  it.each([
    ['not a URL', 'example.com', 'example.com'],
    ['plain http', 'example.com', 'http://example.com'],
    ['http on 127.0.0.1', '127.0.0.1', 'http://127.0.0.1:3000'],
    ['another scheme', 'localhost', 'ftp://localhost'],
    ['a path', 'example.com', 'https://example.com/app'],
    ['a query', 'example.com', 'https://example.com/?a=1'],
    ['credentials', 'example.com', 'https://u:p@example.com'],
    ['another host', 'example.com', 'https://evil.test'],
    ['a host that only ends alike', 'gym.example.com', 'https://evil-gym.example.com'],
    ['a parent of RP_ID', 'gym.example.com', 'https://example.com'],
  ])('refuses ORIGIN with %s', (_name, rpId, origin) => {
    expect(() => passkeyConfig(env(rpId, origin))).toThrow(/ORIGIN/);
  });
});
