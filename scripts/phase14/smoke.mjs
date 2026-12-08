import assert from 'node:assert/strict';
const container=process.argv.includes('--container');
const base=container?'http://localhost:8180':'http://127.0.0.1:5100';
const origin=container?'http://localhost:8180':'http://localhost:3100';
async function check(path, status, options={}, verify=()=>{}) {
  const result=await fetch(base+path,{...options,redirect:'error',signal:AbortSignal.timeout(8000)});
  assert.equal(result.status,status,`${path}: unexpected status`);
  assert.match(result.headers.get('content-type')||'',/application\/json/);
  verify(await result.json());
  console.log(`PASS ${options.method||'GET'} ${path} ${status}`);
}
function error(body) { assert.equal(typeof body.error?.message,'string'); assert.equal(typeof body.error?.code,'string'); assert.equal(typeof body.error?.requestId,'string'); }
await check('/health',200,{},v=>assert.equal(v.status,'healthy'));
await check('/ready',200,{},v=>assert.equal(v.status,'ready'));
await check('/api/v1/auth/me',401,{},error);
await check('/api/v1/appointments',401,{},error);
await check('/api/v1/auth/login',400,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:'{}'},error);
await check('/api/v1/auth/login',403,{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://invalid.example'},body:'{}'},v=>assert.equal(typeof v.error?.message,'string'));
console.log('Live contract smoke passed (no clinical records changed).');
