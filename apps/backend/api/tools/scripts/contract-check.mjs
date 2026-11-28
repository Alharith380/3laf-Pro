import { readFileSync } from 'fs';
import { join } from 'path';
import { controllerPaths, documentedPaths } from './scan-routes.mjs';

const root = join(process.cwd(), '..');
const openapi = JSON.parse(readFileSync(join(root, 'contracts', 'openapi.yaml'), 'utf8'));
const golden = JSON.parse(readFileSync(join(process.cwd(), 'tools', 'fixtures', 'golden.json'), 'utf8'));

const failures = [];
const assert = (condition, message) => {
  if (!condition) failures.push(message);
};

const documented = documentedPaths();
const implemented = controllerPaths();
const specRoutes = new Set();
for (const [path, methods] of Object.entries(openapi.paths)) {
  for (const method of Object.keys(methods)) {
    if (!['get', 'post', 'patch', 'put', 'delete'].includes(method)) continue;
    specRoutes.add(`${method.toUpperCase()} ${path}`);
    // NestJS default: POST → 201, everything else → 200. The mock server and
    // HTTP E2E tests assert the same statuses, so the frontend gets one answer.
    const successStatus = method === 'post' ? 201 : 200;
    assert(
      methods[method].responses?.[successStatus],
      `${method.toUpperCase()} ${path} must document ${successStatus} success`,
    );
  }
}

const compare = (label, expected, actual) => {
  const missing = [...expected].filter((r) => !actual.has(r)).sort();
  const extra = [...actual].filter((r) => !expected.has(r)).sort();
  if (missing.length) failures.push(`${label}: missing ${missing.join(', ')}`);
  if (extra.length) failures.push(`${label}: extra ${extra.join(', ')}`);
};

compare('implementation vs ENDPOINTS.md', documented, implemented);
compare('openapi.yaml vs ENDPOINTS.md', documented, specRoutes);

assert(openapi.openapi === '3.0.3', 'openapi version must be 3.0.3');
assert(openapi.servers?.some((s) => s.url === '/api/v1'), 'missing /api/v1 server');
assert(openapi.components?.schemas?.Envelope, 'missing Envelope schema');
assert(openapi.components?.schemas?.ErrorEnvelope, 'missing ErrorEnvelope schema');

for (const [route, fixture] of Object.entries(golden)) {
  assert(documented.has(route), `golden fixture route not in contract: ${route}`);
  assert(fixture.success === true, `golden fixture must have success:true: ${route}`);
  assert(Object.hasOwn(fixture, 'data'), `golden fixture missing data: ${route}`);
  if (fixture.meta) {
    for (const key of ['page', 'limit', 'total']) {
      assert(Object.hasOwn(fixture.meta, key), `golden meta missing ${key}: ${route}`);
    }
  }
}

if (failures.length) {
  console.error('Contract check FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log(`Contract check OK: ${documented.size} routes, ${Object.keys(golden).length} golden fixtures.`);
