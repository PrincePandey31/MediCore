import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
export function validateOrigin(value) {
  const url = new URL(value);
  assert.equal(url.origin, value, 'Use an origin without a trailing slash or path');
  assert.ok(url.protocol === 'https:' || value === 'http://localhost:8181', 'HTTPS required outside local demo');
  return url.origin;
}
export async function probe(origin, request = fetch, report = console.log) {
  const base = validateOrigin(origin);
  async function check(path, status, opts = {}, field) {
    const result = await request(base + path, { ...opts, redirect: 'error', signal: AbortSignal.timeout(10000) });
    assert.equal(result.status, status, `${path}: unexpected HTTP status`);
    if (field) assert.equal((await result.json()).status, field, `${path}: unexpected status body`);
    report(`PASS ${opts.method || 'GET'} ${path} ${status}`);
  }
  await check('/', 200);
  await check('/health', 200, {}, 'healthy');
  await check('/ready', 200, {}, 'ready');
  await check('/api/v1/auth/me', 401);
  await check('/api/v1/notifications/webhook', 404, {method:'POST'});
  await check('/api-docs/index.html', 404);
  await check('/api/v1/auth/login', 403, {method:'POST',headers:{origin:'https://invalid.example','content-type':'application/json'},body:'{}'});
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await probe(process.argv[2] || 'http://localhost:8181'); console.log('Deployment probe passed.'); }
  catch { console.error('Deployment probe failed. Check HTTPS, origin, service readiness and private route boundaries.'); process.exitCode = 1; }
}
