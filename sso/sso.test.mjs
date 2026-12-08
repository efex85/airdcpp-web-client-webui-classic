import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkClaims, idTokenClaims, makeToken, readConfig } from './sso.mjs';

// Run with: node --test sso/sso.test.mjs

const env = {
  SSO_ISSUER: 'https://auth.example.com/application/o/dc/',
  SSO_CLIENT_ID: 'client',
  SSO_PUBLIC_URL: 'https://dc.example.com/sso/',
  AIRDCPP_SSO_SECRET: 'secret',
};

const issuer = 'https://auth.example.com/application/o/dc/';
const claims = (extra = {}) => ({
  iss: issuer,
  aud: 'client',
  exp: Math.floor(Date.now() / 1000) + 300,
  nonce: 'n1',
  preferred_username: 'nolan',
  groups: ['dc-users'],
  ...extra,
});

describe('readConfig', () => {
  it('has defaults and checks the required settings', () => {
    const config = readConfig(env);
    assert.deepEqual(config.errors, []);
    assert.equal(config.publicUrl, 'https://dc.example.com/sso');
    assert.deepEqual(config.origins, ['https://dc.example.com']);
    assert.equal(config.userClaim, 'preferred_username');
    assert.equal(readConfig({}).errors.length, 4);
    assert.deepEqual(readConfig({ ...env, SSO_ALLOWED_ORIGINS: 'https://a.example.com/, http://b:5600' }).origins, [
      'https://a.example.com',
      'http://b:5600',
    ]);
  });
});

describe('makeToken', () => {
  it('is signed like the daemon checks it', () => {
    const token = makeToken('secret', 'nolan', 1_000_000, 60);
    const [payload, mac] = token.split('.');
    assert.equal(mac, createHmac('sha256', 'secret').update(payload).digest('hex'));
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    assert.equal(data.u, 'nolan');
    assert.equal(data.e, 1060);
    assert.match(data.n, /^[0-9a-f]{32}$/);
    assert.notEqual(makeToken('secret', 'nolan').split('.')[0], payload);
  });
});

describe('checkClaims', () => {
  const config = readConfig(env);

  it('accepts a valid token and gives the user', () => {
    assert.equal(checkClaims(claims(), config, issuer, 'n1'), 'nolan');
  });

  it('can use another claim or one user for everyone', () => {
    assert.equal(
      checkClaims(claims({ email: 'n@example.com' }), { ...config, userClaim: 'email' }, issuer, 'n1'),
      'n@example.com',
    );
    assert.equal(checkClaims(claims(), { ...config, daemonUser: 'admin' }, issuer, 'n1'), 'admin');
  });

  it('rejects the wrong issuer, audience, nonce and expired tokens', () => {
    assert.throws(() => checkClaims(claims({ iss: 'x' }), config, issuer, 'n1'), /issuer/);
    assert.throws(() => checkClaims(claims({ aud: 'other' }), config, issuer, 'n1'), /client/);
    assert.doesNotThrow(() => checkClaims(claims({ aud: ['a', 'client'] }), config, issuer, 'n1'));
    assert.throws(() => checkClaims(claims(), config, issuer, 'n2'), /login request/);
    assert.throws(() => checkClaims(claims({ exp: 1 }), config, issuer, 'n1'), /expired/);
  });

  it('checks the groups and the user claim', () => {
    const grouped = { ...config, groups: ['admins', 'dc-users'] };
    assert.equal(checkClaims(claims(), grouped, issuer, 'n1'), 'nolan');
    assert.throws(() => checkClaims(claims({ groups: ['other'] }), grouped, issuer, 'n1'), /group/);
    assert.throws(() => checkClaims(claims({ groups: undefined }), grouped, issuer, 'n1'), /group/);
    assert.throws(() => checkClaims(claims({ preferred_username: undefined }), config, issuer, 'n1'), /claim/);
  });
});

describe('idTokenClaims', () => {
  it('reads the payload', () => {
    const payload = Buffer.from(JSON.stringify({ a: 1 })).toString('base64url');
    assert.deepEqual(idTokenClaims(`x.${payload}.y`), { a: 1 });
    assert.throws(() => idTokenClaims('nope'));
  });
});
