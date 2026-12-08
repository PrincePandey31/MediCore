import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarios, summarize } from './incident-report.mjs';
const all = scenarios.flatMap(([, markers]) => markers).join('\n');
const at = '2026-01-01T00:00:00.000Z';
test('all markers and zero exit are required', () => {
  const result = summarize(all, 0, at);
  assert.equal(result.status, 'PASS');
  assert.equal(result.checks.length, 5);
  assert.ok(result.checks.every(check => check.status === 'PASS'));
});
test('early exit preserves only observed successes', () => {
  const result = summarize(scenarios[0][1][0], 1, at);
  assert.equal(result.status, 'FAIL');
  assert.equal(result.checks[0].status, 'PASS');
  assert.equal(result.checks.filter(check => check.status === 'NOT_CONFIRMED').length, 4);
});
test('outage requires failure AND recovery markers', () => {
  const result = summarize(all.replace(scenarios[4][1][1], ''), 0);
  assert.equal(result.checks[4].status, 'NOT_CONFIRMED');
  assert.equal(result.status, 'FAIL');
});
test('cleanup failure blocks overall success', () => assert.equal(summarize(all, 1).status, 'FAIL'));
test('only exact marker lines count; arbitrary log data omitted', () => {
  const result = summarize('prefix ' + scenarios[0][1][0] + '\nsecret=example', 0);
  assert.equal(result.checks[0].status, 'NOT_CONFIRMED');
  assert.ok(!JSON.stringify(result).includes('secret'));
});
test('Windows line endings supported', () => assert.equal(summarize(all.replaceAll('\n', '\r\n'), 0).status, 'PASS'));
