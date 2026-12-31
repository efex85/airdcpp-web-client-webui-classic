// Health check of the container (HEALTHCHECK in the Dockerfile): asks the daemon's web server for the sign-in
// options, which needs no account. Exits with 0 when the daemon answers, 1 when it doesn't.
//
// The address comes from the web server settings that the daemon itself uses (/.airdcpp/web-server.json), so a
// changed port or bind address is followed. The plain HTTP port is preferred; HTTPS is used when it's turned off.

import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { pathToFileURL } from 'node:url';

const CONFIG = process.env.HEALTHCHECK_CONFIG || '/.airdcpp/web-server.json';
const TIMEOUT_MS = 8000;

const validPort = (value) => Number.isInteger(value) && value > 0 && value <= 65535;

// An address that listens on all interfaces is reached through the loopback address
const host = (bind) => {
  if (typeof bind !== 'string' || bind === '' || bind === '0.0.0.0') return '127.0.0.1';
  if (bind === '::') return '::1';
  return bind;
};

/** Where the web server can be reached, from the contents of web-server.json (null: no port is on) */
export const target = (config) => {
  const settings = (config && typeof config === 'object' && config.settings) || {};
  const plain = settings.web_plain_port ?? 5600;
  const tls = settings.web_tls_port ?? 5601;
  if (validPort(plain)) return { protocol: 'http:', host: host(settings.web_plain_bind_address), port: plain };
  if (validPort(tls)) return { protocol: 'https:', host: host(settings.web_tls_bind_address), port: tls };
  return null;
};

const readConfig = () => {
  try {
    return JSON.parse(readFileSync(CONFIG, 'utf8'));
  } catch {
    // Not written yet (first start): the daemon uses its defaults
    return {};
  }
};

export const check = (to) =>
  new Promise((resolve) => {
    const request = (to.protocol === 'https:' ? https : http).get(
      {
        host: to.host,
        port: to.port,
        path: '/api/v1/sessions/authorize',
        timeout: TIMEOUT_MS,
        // The certificate is usually the daemon's own, which nothing has signed
        rejectUnauthorized: false,
      },
      (response) => {
        response.resume();
        resolve(response.statusCode === 200);
      },
    );
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(false));
  });

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const to = target(readConfig());
  if (!to) {
    console.log('The web server has no port turned on');
    process.exit(1);
  }

  const ok = await check(to);
  if (!ok) console.log(`No answer from ${to.protocol}//${to.host}:${to.port}`);
  process.exit(ok ? 0 : 1);
}
