import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const scenarios = [
  ['appointment-conflict', ['PASS: competing bookings, ownership and idempotency']],
  ['delayed-notification', ['PASS: Redis queue retry, single receipt, signed callback and privacy']],
  ['unauthorized-record-access', ['PASS: role boundaries, consent race, subsequent denial and audit correlation']],
  ['incorrect-lab-association', ['PASS: invalid prescriptions, missing/mismatched lab results, billing ownership and logout']],
  ['database-outage', ['PASS: database outage readiness and safe error', 'PASS: database recovery and retained records']],
];

export function summarize(stdout, exitCode, timestampUtc = new Date().toISOString()) {
  if (!Number.isInteger(exitCode)) throw new Error('Invalid exit code');
  const lines = new Set(stdout.split(/\r?\n/).map(line => line.trim()));
  const checks = scenarios.map(([scenario, markers]) => ({
    scenario, status: markers.every(marker => lines.has(marker)) ? 'PASS' : 'NOT_CONFIRMED',
  }));
  const status = exitCode === 0 && checks.every(check => check.status === 'PASS') ? 'PASS' : 'FAIL';
  return { timestampUtc, scope: 'isolated-phase12-capstone', exitCode, status, checks };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [logPath, code, outputPath] = process.argv.slice(2);
    if (!logPath || !outputPath || !/^-?\d+$/.test(code ?? '')) throw new Error('Missing report arguments');
    const bytes = readFileSync(logPath);
    const stdout = bytes[0] === 255 && bytes[1] === 254 ? bytes.toString('utf16le').replace(/^\uFEFF/, '') : bytes.toString('utf8').replace(/^\uFEFF/, '');
    const result = summarize(stdout, Number(code));
    writeFileSync(outputPath, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
    console.table(result.checks);
    console.log(`Incident report: ${outputPath}`);
    console.log(`Overall: ${result.status}`);
    if (result.status !== 'PASS') process.exitCode = 1;
  } catch (error) { console.error('Could not generate incident report:', error.message); process.exitCode = 2; }
}
