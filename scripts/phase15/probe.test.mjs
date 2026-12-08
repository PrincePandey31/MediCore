import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probe, validateOrigin } from './probe.mjs';
const origin='https://demo.example';
const responses=[200,200,200,401,404,404,403];
function mock(statuses=responses) { let i=0; return async () => { const status=statuses[i++]; return new Response(JSON.stringify({status:i===2?'healthy':'ready'}),{status}); }; }
test('valid HTTPS and local origins',()=>{ assert.equal(validateOrigin(origin),origin); assert.equal(validateOrigin('http://localhost:8181'),'http://localhost:8181'); });
test('rejects insecure or malformed origins',()=>{ for(const v of ['http://demo.example','https://demo.example/path','https://demo.example/','https://x:y@demo.example']) assert.throws(()=>validateOrigin(v)); });
test('checks seven deployment boundaries',async()=>{ const results=[]; await probe(origin,mock(),v=>results.push(v)); assert.equal(results.length,7); });
test('readiness failure is rejected',async()=>{ await assert.rejects(probe(origin,mock([200,200,503]),()=>{})); });
test('unexpected webhook exposure is rejected',async()=>{ await assert.rejects(probe(origin,mock([200,200,200,401,204]),()=>{})); });
test('unexpected public documentation is rejected',async()=>{ await assert.rejects(probe(origin,mock([200,200,200,401,404,200]),()=>{})); });
