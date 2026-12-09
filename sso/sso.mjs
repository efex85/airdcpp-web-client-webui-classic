// Single sign-on helper (OpenID Connect) for the AirDC++ web client container.
//
// It is started by entrypoint.sh when AUTH_MODE is "sso" or "all". It does the OpenID Connect login (authorization
// code flow with PKCE) against the identity provider (Authentik, Keycloak, ...), and then sends the browser back to the
// web UI with a short-lived token, signed with a key that only this helper and the daemon know. The daemon turns the
// token into a normal session ("grant_type": "sso" in sessions/authorize). The helper has no dependencies.
//
// Settings (environment variables):
//   SSO_ISSUER           Issuer URL of the provider, e.g. https://auth.example.com/application/o/airdcpp/
//   SSO_CLIENT_ID        Client ID of the OAuth/OpenID provider
//   SSO_CLIENT_SECRET    Client secret (leave empty for a public client; PKCE is always used)
//   SSO_PUBLIC_URL       The address of the web UI + "/sso", as the browser reaches it, e.g. https://airdcpp.example.com/sso
//                        The daemon passes the requests for /sso on to this helper. The redirect URI to register at
//                        the provider is that address + "/callback"
//   SSO_PORT             Port to listen on, on localhost only (default 5602)
//   SSO_ALLOWED_ORIGINS  Addresses of the web UI that may be returned to, comma separated (default: the origin of
//                        SSO_PUBLIC_URL)
//   SSO_SCOPES           Default "openid profile email"
//   SSO_USER_CLAIM       Claim with the web user name (default preferred_username)
//   SSO_DAEMON_USER      Sign everyone in as this web user of the daemon (instead of one by the claim above)
//   SSO_ALLOWED_GROUPS   Only these groups may sign in, comma separated (default: everyone that the provider allows)
//   SSO_GROUPS_CLAIM     Claim with the groups (default groups)
//   AIRDCPP_SSO_SECRET   Shared key with the daemon (set by entrypoint.sh)

import { createHmac, createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

const list = (value) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const isLoopback = (hostname) => hostname === 'localhost' || hostname === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(hostname);

/** Issuer URLs are compared without a trailing slash, as SSO_ISSUER may be written with or without one */
export const sameIssuer = (a, b) => String(a).replace(/\/+$/, '') === String(b).replace(/\/+$/, '');

export const readConfig = (e = process.env) => {
  const get = (name, fallback = '') => (e[name] ?? fallback).trim();
  const publicUrl = get('SSO_PUBLIC_URL').replace(/\/+$/, '');
  const config = {
    issuer: get('SSO_ISSUER'),
    clientId: get('SSO_CLIENT_ID'),
    clientSecret: get('SSO_CLIENT_SECRET'),
    publicUrl,
    port: Number(get('SSO_PORT', '5602')) || 5602,
    scopes: get('SSO_SCOPES', 'openid profile email'),
    userClaim: get('SSO_USER_CLAIM', 'preferred_username'),
    daemonUser: get('SSO_DAEMON_USER'),
    groups: list(get('SSO_ALLOWED_GROUPS')),
    groupsClaim: get('SSO_GROUPS_CLAIM', 'groups'),
    secret: get('AIRDCPP_SSO_SECRET'),
    origins: [],
    errors: [],
  };

  for (const [key, label] of [
    ['issuer', 'SSO_ISSUER'],
    ['clientId', 'SSO_CLIENT_ID'],
    ['publicUrl', 'SSO_PUBLIC_URL'],
    ['secret', 'AIRDCPP_SSO_SECRET'],
  ]) {
    if (!config[key]) {
      config.errors.push(`${label} is not set`);
    }
  }

  // The user is read from the ID token without checking its signature, which is only safe when the token comes
  // directly from the provider over TLS. Plain http is allowed only for a provider on the same machine (tests)
  if (config.issuer) {
    try {
      const url = new URL(config.issuer);
      if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback(url.hostname))) {
        config.errors.push('SSO_ISSUER must be an https:// address');
      }
    } catch {
      config.errors.push('SSO_ISSUER is not a valid address');
    }
  }

  try {
    const origin = new URL(publicUrl).origin;
    config.origins = list(get('SSO_ALLOWED_ORIGINS')).map((o) => o.replace(/\/+$/, ''));
    if (!config.origins.length) {
      config.origins = [origin];
    }
  } catch {
    if (publicUrl) {
      config.errors.push('SSO_PUBLIC_URL is not a valid address');
    }
  }

  return config;
};

const b64url = (data) => Buffer.from(data).toString('base64url');

/** The token that the daemon accepts: base64url(JSON) "." hex(HMAC-SHA256(secret, base64url(JSON))) */
export const makeToken = (secret, user, now = Date.now(), lifetime = 60) => {
  const payload = b64url(JSON.stringify({ u: user, e: Math.floor(now / 1000) + lifetime, n: randomBytes(16).toString('hex') }));
  return `${payload}.${createHmac('sha256', secret).update(payload).digest('hex')}`;
};

/** Reads the claims of an ID token that was received directly from the token endpoint over TLS */
export const idTokenClaims = (token) => {
  const parts = String(token).split('.');
  if (parts.length !== 3) {
    throw new Error('The identity provider returned an invalid ID token');
  }
  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
};

/** Checks the claims of an ID token (OpenID Connect Core 3.1.3.7) and returns the user name for the daemon */
export const checkClaims = (claims, config, issuer, nonce, now = Date.now()) => {
  if (claims.iss !== issuer) {
    throw new Error('The ID token is from another issuer');
  }

  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(config.clientId)) {
    throw new Error('The ID token is for another client');
  }

  if (typeof claims.exp !== 'number' || claims.exp * 1000 < now) {
    throw new Error('The ID token has expired');
  }

  if (claims.nonce !== nonce) {
    throw new Error('The ID token does not match the login request');
  }

  if (config.groups.length) {
    const have = [].concat(claims[config.groupsClaim] ?? []).map(String);
    if (!config.groups.some((g) => have.includes(g))) {
      throw new Error('Your account is not in a group that is allowed to sign in');
    }
  }

  const user = config.daemonUser || claims[config.userClaim];
  if (typeof user !== 'string' || !user) {
    throw new Error(`The ID token has no "${config.userClaim}" claim (check the scopes of the provider)`);
  }

  return user;
};

const TIMEOUT = 10_000;
const MAX_PENDING = 500;
const PENDING_MS = 10 * 60_000;
const COOKIE = 'airdcpp_sso';

export const createHandler = (config, fetcher = fetch) => {
  const pending = new Map();
  let discovery = null;

  const basePath = (() => {
    try {
      return new URL(config.publicUrl).pathname.replace(/\/+$/, '');
    } catch {
      return '';
    }
  })();
  const secure = config.publicUrl.startsWith('https:');

  const discover = async () => {
    if (!discovery) {
      const url = `${config.issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`;
      const response = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!response.ok) {
        throw new Error(`Cannot read the provider configuration (${response.status})`);
      }
      const doc = await response.json();
      if (!doc.authorization_endpoint || !doc.token_endpoint || !doc.issuer) {
        throw new Error('The provider configuration is incomplete');
      }
      // OpenID Connect Discovery 4.3: the issuer in the document must be the one that it was fetched for
      if (!sameIssuer(doc.issuer, config.issuer)) {
        throw new Error(`The provider configuration is for another issuer (${doc.issuer}); check SSO_ISSUER`);
      }
      discovery = doc;
    }
    return discovery;
  };

  const sweep = (now) => {
    for (const [key, item] of pending) {
      if (item.expires < now) {
        pending.delete(key);
      }
    }
  };

  const cookies = (req) =>
    Object.fromEntries(
      String(req.headers.cookie ?? '')
        .split(';')
        .map((c) => c.trim().split('='))
        .filter((p) => p.length >= 2)
        .map(([k, ...v]) => [k, v.join('=')]),
    );

  const text = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  };

  const redirect = (res, location, extra = {}) => {
    res.writeHead(302, { Location: location, 'Cache-Control': 'no-store', ...extra });
    res.end();
  };

  /** Back to the web UI. The result is in the fragment, so that it isn't sent to servers or written to logs */
  const back = (res, target, fragment) => {
    const url = new URL(target);
    url.hash = fragment;
    redirect(res, url.toString(), {
      'Set-Cookie': `${COOKIE}=; Path=${basePath || '/'}; Max-Age=0; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`,
    });
  };

  const allowedTarget = (value) => {
    try {
      const url = new URL(value);
      return config.origins.includes(url.origin) && (url.protocol === 'https:' || url.protocol === 'http:') ? url : null;
    } catch {
      return null;
    }
  };

  const login = async (req, res, query) => {
    const target = allowedTarget(query.get('return') ?? '');
    if (!target) {
      return text(res, 400, 'The return address is not allowed. Set SSO_ALLOWED_ORIGINS to the address of the web UI.');
    }

    const doc = await discover();
    const now = Date.now();
    sweep(now);
    if (pending.size >= MAX_PENDING) {
      return text(res, 429, 'Too many sign-in attempts, try again later');
    }

    const state = randomBytes(24).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    const nonce = randomBytes(16).toString('base64url');
    pending.set(state, { verifier, nonce, target: target.toString(), expires: now + PENDING_MS });

    const auth = new URL(doc.authorization_endpoint);
    auth.searchParams.set('response_type', 'code');
    auth.searchParams.set('client_id', config.clientId);
    auth.searchParams.set('redirect_uri', `${config.publicUrl}/callback`);
    auth.searchParams.set('scope', config.scopes);
    auth.searchParams.set('state', state);
    auth.searchParams.set('nonce', nonce);
    auth.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
    auth.searchParams.set('code_challenge_method', 'S256');

    redirect(res, auth.toString(), {
      'Set-Cookie': `${COOKIE}=${state}; Path=${basePath || '/'}; Max-Age=600; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`,
    });
  };

  const callback = async (req, res, query) => {
    const state = query.get('state') ?? '';
    const entry = pending.get(state);
    if (!entry || cookies(req)[COOKIE] !== state || entry.expires < Date.now()) {
      return text(res, 400, 'The sign-in request is not valid or has expired. Go back and try again.');
    }
    pending.delete(state);

    try {
      if (query.get('error')) {
        throw new Error(`The identity provider refused the sign-in (${query.get('error')})`);
      }

      const code = query.get('code');
      if (!code) {
        throw new Error('The identity provider did not return a code');
      }

      const doc = await discover();
      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: `${config.publicUrl}/callback`,
        client_id: config.clientId,
        code_verifier: entry.verifier,
      });
      if (config.clientSecret) {
        body.set('client_secret', config.clientSecret);
      }

      const response = await fetcher(doc.token_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body,
        signal: AbortSignal.timeout(TIMEOUT),
      });
      const tokens = await response.json().catch(() => ({}));
      if (!response.ok || !tokens.id_token) {
        throw new Error(`The identity provider did not accept the sign-in (${tokens.error ?? response.status})`);
      }

      const user = checkClaims(idTokenClaims(tokens.id_token), config, doc.issuer, entry.nonce);
      console.log(`[sso] sign-in for "${user}"`);
      back(res, entry.target, `sso=${makeToken(config.secret, user)}`);
    } catch (e) {
      console.error(`[sso] ${e.message}`);
      back(res, entry.target, `sso_error=${encodeURIComponent(e.message)}`);
    }
  };

  return async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      let path = url.pathname;
      if (basePath && path.startsWith(`${basePath}/`)) {
        path = path.slice(basePath.length);
      }

      if (req.method === 'GET' && path === '/login') {
        return await login(req, res, url.searchParams);
      } else if (req.method === 'GET' && path === '/callback') {
        return await callback(req, res, url.searchParams);
      } else if (req.method === 'GET' && path === '/health') {
        return text(res, 200, 'ok');
      }
      text(res, 404, 'Not found');
    } catch (e) {
      console.error(`[sso] ${e.message}`);
      text(res, 502, `Single sign-on is not available: ${e.message}`);
    }
  };
};

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const config = readConfig();
  if (config.errors.length) {
    console.error(`[sso] Cannot start: ${config.errors.join(', ')}`);
    process.exit(1);
  }

  // Only the daemon reaches the helper: it passes on the requests for /sso
  createServer(createHandler(config)).listen(config.port, '127.0.0.1', () => {
    console.log(`[sso] Listening on 127.0.0.1:${config.port}, callback ${config.publicUrl}/callback`);
  });
}
