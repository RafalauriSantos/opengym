import { describe, expect, it } from 'vitest';
import { clearCookie, cookieName, parseCookie, setCookie } from './cookie.js';

describe('cookie', () => {
  it('uses the __Host- name when secure and the plain one for local http', () => {
    expect(cookieName(true)).toBe('__Host-gymsid');
    expect(cookieName(false)).toBe('gymsid');
  });

  it('sets the flags and no Domain', () => {
    const c = setCookie(true, 'tok', 3600);
    expect(c).toBe('__Host-gymsid=tok; Path=/; Max-Age=3600; HttpOnly; Secure; SameSite=Lax');
    expect(c).not.toMatch(/Domain/i);
  });

  it('drops Secure only for local http', () => {
    expect(setCookie(false, 'tok', 60)).toBe('gymsid=tok; Path=/; Max-Age=60; HttpOnly; SameSite=Lax');
  });

  it('clears with Max-Age=0 and the same flags', () => {
    expect(clearCookie(true)).toBe('__Host-gymsid=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
  });

  it('takes SameSite=Strict, defaulting to Lax', () => {
    expect(setCookie(true, 'tok', 60, 'Strict')).toBe('__Host-gymsid=tok; Path=/; Max-Age=60; HttpOnly; Secure; SameSite=Strict');
    expect(clearCookie(true, 'Strict')).toBe('__Host-gymsid=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict');
    expect(setCookie(true, 'tok', 60, 'Lax')).toMatch(/SameSite=Lax$/);
  });

  it('reads the value by name', () => {
    expect(parseCookie('a=1; gymsid=tok; b=2', 'gymsid')).toBe('tok');
    expect(parseCookie('a=1', 'gymsid')).toBeNull();
    expect(parseCookie(undefined, 'gymsid')).toBeNull();
  });

  it('returns null for duplicates with different values', () => {
    expect(parseCookie('gymsid=a; gymsid=b', 'gymsid')).toBeNull();
  });

  it('accepts duplicates with equal values', () => {
    expect(parseCookie('gymsid=a; gymsid=a', 'gymsid')).toBe('a');
  });
});
