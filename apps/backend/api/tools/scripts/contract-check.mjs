import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { controllerPaths, documentedPaths } from './scan-routes.mjs';

const root = join(process.cwd(), '..');
const repoRoot = join(root, '..', '..');
const backendOpenapiPath = join(root, 'contracts', 'openapi.yaml');
const rootOpenapiPath = join(repoRoot, 'contracts', 'openapi.yaml');
const openapi = JSON.parse(readFileSync(backendOpenapiPath, 'utf8'));
const golden = JSON.parse(readFileSync(join(process.cwd(), 'tools', 'fixtures', 'golden.json'), 'utf8'));

const failures = [];
const assert = (condition, message) => {
  if (!condition) failures.push(message);
};

// Canonical contract sync: backend OpenAPI is the source; root copy must match.
if (existsSync(rootOpenapiPath)) {
  const rootSpec = readFileSync(rootOpenapiPath, 'utf8');
  const backendSpec = readFileSync(backendOpenapiPath, 'utf8');
  assert(
    rootSpec === backendSpec,
    `contracts/openapi.yaml (repo root) must be identical to apps/backend/contracts/openapi.yaml; regenerate/copy to sync`,
  );
}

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

const warn = (label, expected, actual) => {
  const missing = [...expected].filter((r) => !actual.has(r)).sort();
  const extra = [...actual].filter((r) => !expected.has(r)).sort();
  if (missing.length) console.warn(`WARN ${label}: missing ${missing.join(', ')}`);
  if (extra.length) console.warn(`WARN ${label}: extra ${extra.join(', ')}`);
};

// Machine-enforced contract: implementation <-> openapi.yaml <-> golden fixtures.
compare('implementation vs openapi.yaml', specRoutes, implemented);
// ENDPOINTS.md is the human reference; drift is reported but not a hard fail
// because the backend may have documented extensions not yet mirrored there.
warn('openapi.yaml vs ENDPOINTS.md (drift)', documented, specRoutes);
warn('implementation vs ENDPOINTS.md (drift)', documented, implemented);

assert(openapi.openapi === '3.0.3', 'openapi version must be 3.0.3');
assert(openapi.servers?.some((s) => s.url === '/api/v1'), 'missing /api/v1 server');
assert(openapi.components?.schemas?.Envelope, 'missing Envelope schema');
assert(openapi.components?.schemas?.ErrorEnvelope, 'missing ErrorEnvelope schema');

for (const [route, fixture] of Object.entries(golden)) {
  assert(specRoutes.has(route), `golden fixture route not in openapi.yaml: ${route}`);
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
console.log(
  `Contract check OK: openapi=${specRoutes.size} routes, implementation=${implemented.size} routes, endpoints-doc=${documented.size} routes, golden=${Object.keys(golden).length} fixtures.`,
);
