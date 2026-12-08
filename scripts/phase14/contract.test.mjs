import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const spec = JSON.parse(read('docs/api/openapi.json'));
const collection = JSON.parse(read('docs/api/MediCore.postman_collection.json'));
const ops = Object.entries(spec.paths).flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method, op })));
const key = (method, path) => `${method.toUpperCase()} ${path}`;
const modules = ['security','registry','appointments','encounters','lab-billing','analytics','integrations'];
test('each Express route has one documented operation', () => {
  const expected = new Set(['GET /health','GET /ready','GET /']);
  for (const module of modules) {
    const source = read(`apps/backend/src/modules/${module}/routes.ts`);
    for (const match of source.matchAll(/router\.(get|post|put|patch|delete)\("([^"\n]+)"/g)) {
      expected.add(key(match[1], match[2].replace(/:(\w+)/g, '{$1}')));
    }
  }
  assert.deepEqual([...ops.map(({ method, path }) => key(method, path))].sort(), [...expected].sort());
  assert.equal(new Set(ops.map(({op}) => op.operationId)).size, ops.length);
});
test('path parameters, authentication, response and error contracts', () => {
  for (const {path, op} of ops) {
    const params = [...path.matchAll(/{(\w+)}/g)].map(m => m[1]);
    assert.deepEqual(op.parameters.filter(p=>p.in==='path').map(p=>p.name).sort(), params.sort());
    assert.ok(op.parameters.filter(p=>p.in==='path').every(p=>p.required && p.schema.format==='uuid'));
    assert.ok(Object.keys(op.responses).some(code=>/^2\d\d$/.test(code)));
    for (const requirement of op.security) for (const name of Object.keys(requirement)) assert.ok(spec.components.securitySchemes[name]);
    for (const [code, response] of Object.entries(op.responses)) {
      if (code==='204') assert.equal(response.content, undefined);
      if (Number(code)>=400 && !(path==='/ready' && code==='503')) assert.equal(response.content['application/json'].schema.$ref, '#/components/schemas/Error');
    }
  }
  assert.equal(spec.paths['/auth/login'].post.security.length, 0);
  assert.deepEqual(spec.paths['/auth/refresh'].post.security, [{refreshCookie:[]}]);
  assert.equal(spec.paths['/notifications/webhook'].post['x-internal'], true);
});
function validate(schema, value, label) {
  if (schema.$ref) return validate(spec.components.schemas[schema.$ref.split('/').at(-1)], value, label);
  if (value===null && schema.nullable) return;
  if (schema.enum) assert.ok(schema.enum.includes(value), label);
  if (schema.type==='object') {
    assert.ok(value && typeof value==='object' && !Array.isArray(value), label);
    for (const k of schema.required || []) assert.ok(Object.hasOwn(value,k), `${label}.${k} missing`);
    if (schema.minProperties) assert.ok(Object.keys(value).length>=schema.minProperties,label);
    for (const [k,v] of Object.entries(value)) {
      if (schema.properties?.[k]) validate(schema.properties[k],v,`${label}.${k}`);
      else assert.notEqual(schema.additionalProperties,false,`${label}.${k} unknown`);
    }
  } else if(schema.type==='array') { assert.ok(Array.isArray(value),label); value.forEach((v,i)=>validate(schema.items,v,`${label}[${i}]`)); }
  else if(schema.type==='string') {
    assert.equal(typeof value,'string',label);
    if(schema.minLength!==undefined) assert.ok(value.length>=schema.minLength,label);
    if(schema.maxLength!==undefined) assert.ok(value.length<=schema.maxLength,label);
    if(schema.pattern) assert.match(value,new RegExp(schema.pattern),label);
    if(schema.format==='uuid') assert.match(value,/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,label);
    if(schema.format==='date-time') assert.ok(Number.isFinite(Date.parse(value)) && /(?:Z|[+-]\d\d:\d\d)$/.test(value),label);
    if(schema.format==='date') assert.match(value,/^\d{4}-\d{2}-\d{2}$/,label);
  } else if(schema.type==='integer' || schema.type==='number') {
    assert.ok(Number.isFinite(value),label); if(schema.type==='integer') assert.ok(Number.isInteger(value),label);
    if(schema.minimum!==undefined) assert.ok(value>=schema.minimum,label);
    if(schema.maximum!==undefined) assert.ok(value<=schema.maximum,label);
  } else if(schema.type==='boolean') assert.equal(typeof value,'boolean',label);
}
test('all supplied JSON examples match their documented schema', () => {
  for (const {path,method,op} of ops) {
    const content=[op.requestBody?.content, ...Object.values(op.responses).map(r=>r.content)];
    for (const c of content) if(c?.['application/json'] && Object.hasOwn(c['application/json'],'example')) {
      const {schema,example}=c['application/json'];validate(schema,example,`${method} ${path}`);
    }
  }
});
test('Postman has all public requests and blank exported credentials', () => {
  const requests=collection.item.flatMap(folder=>folder.item);
  assert.equal(requests.length,ops.filter(({op})=>!op['x-internal']).length);
  assert.deepEqual(requests.map(r=>r.name).sort(),ops.filter(({op})=>!op['x-internal']).map(({op})=>op.summary).sort());
  assert.ok(requests.every(r=>!String(r.request.url).includes('/notifications/webhook')));
  for (const file of ['local','container']) {
    const env=JSON.parse(read(`docs/api/MediCore.${file}.postman_environment.json`));
    for (const name of ['password','accessToken']) assert.equal(env.values.find(v=>v.key===name).value,'');
    const keys=new Set(env.values.map(v=>v.key));
    for(const request of requests) for(const match of JSON.stringify(request.request).matchAll(/{{(\w+)}}/g)) assert.ok(keys.has(match[1]),match[1]);
  }
});
