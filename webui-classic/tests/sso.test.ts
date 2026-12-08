import { describe, expect, it } from 'vitest';
import { parseAuthInfo, PASSWORDS_ONLY, readSsoResult, ssoLoginUrl } from '../src/lib/sso';

describe('parseAuthInfo', () => {
  it('assumes passwords when the server does not tell', () => {
    expect(parseAuthInfo(null)).toEqual(PASSWORDS_ONLY);
    expect(parseAuthInfo('x')).toEqual(PASSWORDS_ONLY);
    expect(parseAuthInfo({})).toEqual(PASSWORDS_ONLY);
  });

  it('reads the modes', () => {
    const base = { sso_url: 'https://dc.example.com/sso/' };
    expect(parseAuthInfo({ passwords: true, sso: false })).toEqual({ passwords: true, sso: false, ssoUrl: null });
    expect(parseAuthInfo({ ...base, passwords: true, sso: true })).toEqual({
      passwords: true,
      sso: true,
      ssoUrl: 'https://dc.example.com/sso',
    });
    expect(parseAuthInfo({ ...base, passwords: false, sso: true })).toEqual({
      passwords: false,
      sso: true,
      ssoUrl: 'https://dc.example.com/sso',
    });
  });

  it('keeps passwords when SSO cannot be used', () => {
    expect(parseAuthInfo({ passwords: false, sso: true })).toEqual({ passwords: true, sso: false, ssoUrl: null });
    expect(parseAuthInfo({ passwords: false, sso: true, sso_url: 'javascript:alert(1)' }).passwords).toBe(true);
  });
});

describe('ssoLoginUrl', () => {
  it('returns to the page', () => {
    const info = { passwords: true, sso: true, ssoUrl: 'https://dc.example.com/sso' };
    expect(ssoLoginUrl(info, 'https://dc.example.com/')).toBe(
      'https://dc.example.com/sso/login?return=https%3A%2F%2Fdc.example.com%2F',
    );
    expect(ssoLoginUrl(PASSWORDS_ONLY, 'https://dc.example.com/')).toBeNull();
  });
});

describe('readSsoResult', () => {
  it('reads a token or an error from the fragment', () => {
    expect(readSsoResult('#sso=abc.def')).toEqual({ token: 'abc.def' });
    expect(readSsoResult('#sso_error=Not%20allowed')).toEqual({ error: 'Not allowed' });
    expect(readSsoResult('')).toBeNull();
    expect(readSsoResult('#other=1')).toBeNull();
  });
});
