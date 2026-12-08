/** Single sign-on: which ways of signing in the server offers, and the return from the identity provider */

export interface AuthInfo {
  /** User name and password */
  passwords: boolean;
  /** Single sign-on (OpenID Connect) */
  sso: boolean;
  /** Address of the SSO helper, when sso is on */
  ssoUrl: string | null;
}

/** What is assumed when the server doesn't tell (an older daemon): passwords only */
export const PASSWORDS_ONLY: AuthInfo = { passwords: true, sso: false, ssoUrl: null };

export const parseAuthInfo = (data: unknown): AuthInfo => {
  if (!data || typeof data !== 'object') {
    return PASSWORDS_ONLY;
  }

  const d = data as Record<string, unknown>;
  const ssoUrl = typeof d.sso_url === 'string' && /^https?:\/\//.test(d.sso_url) ? d.sso_url.replace(/\/+$/, '') : null;
  const sso = d.sso === true && !!ssoUrl;
  // Never leave the page without any way to sign in
  const passwords = d.passwords !== false || !sso;
  return { passwords, sso, ssoUrl: sso ? ssoUrl : null };
};

/** Where the "Sign in with SSO" button goes: the helper sends the browser back to `here` */
export const ssoLoginUrl = (info: AuthInfo, here: string): string | null =>
  info.sso && info.ssoUrl ? `${info.ssoUrl}/login?return=${encodeURIComponent(here)}` : null;

export interface SsoResult {
  token?: string;
  error?: string;
}

/** The result of an SSO login is in the fragment of the address that the helper returns to */
export const readSsoResult = (hash: string): SsoResult | null => {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const token = params.get('sso');
  const error = params.get('sso_error');
  if (token) {
    return { token };
  }

  return error ? { error } : null;
};
