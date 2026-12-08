import { readFileSync, writeFileSync } from 'node:fs';
const spec = JSON.parse(readFileSync(new URL('../../docs/api/openapi.json', import.meta.url), 'utf8'));
for (const [path, methods] of Object.entries(spec.paths)) {
  for (const [method, operation] of Object.entries(methods)) {
    if (operation['x-internal']) delete methods[method];
  }
  if (!Object.keys(methods).length) delete spec.paths[path];
}
delete spec.components.securitySchemes.webhookSignature;
writeFileSync(new URL('../../apps/frontend/public/api-docs/openapi.json', import.meta.url), JSON.stringify(spec, null, 2) + '\n');
