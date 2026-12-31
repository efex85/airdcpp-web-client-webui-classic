// Tests of the container health check: node --test healthcheck/healthcheck.test.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { check, target } from './healthcheck.mjs';

test('uses the default plain port without settings', () => {
  assert.deepEqual(target({}), { protocol: 'http:', host: '127.0.0.1', port: 5600 });
  assert.deepEqual(target({ settings: null }), { protocol: 'http:', host: '127.0.0.1', port: 5600 });
});

test('follows changed ports and bind addresses', () => {
  assert.deepEqual(target({ settings: { web_plain_port: 8080, web_plain_bind_address: '192.168.1.5' } }), {
    protocol: 'http:',
    host: '192.168.1.5',
    port: 8080,
  });
  assert.deepEqual(target({ settings: { web_plain_bind_address: '::' } }).host, '::1');
});

test('uses HTTPS when the plain port is off, and nothing when both are', () => {
  assert.deepEqual(target({ settings: { web_plain_port: 0, web_tls_port: 5601 } }), {
    protocol: 'https:',
    host: '127.0.0.1',
    port: 5601,
  });
  assert.equal(target({ settings: { web_plain_port: 0, web_tls_port: 0 } }), null);
});

const serve = (status) =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.statusCode = req.url === '/api/v1/sessions/authorize' ? status : 404;
      res.end('{}');
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

test('is healthy only when the server answers with 200', async () => {
  for (const [status, expected] of [
    [200, true],
    [500, false],
  ]) {
    const server = await serve(status);
    const ok = await check({ protocol: 'http:', host: '127.0.0.1', port: server.address().port });
    server.close();
    assert.equal(ok, expected);
  }

  // Nothing listens there
  const server = await serve(200);
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  assert.equal(await check({ protocol: 'http:', host: '127.0.0.1', port }), false);
});
