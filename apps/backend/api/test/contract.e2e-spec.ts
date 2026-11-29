import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join } from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const yaml = require('js-yaml') as { load: (s: string) => unknown };

const apiRoot = process.cwd();
const backendRoot = join(apiRoot, '..');
const repoRoot = join(backendRoot, '..', '..');

function resolveEndpoints(): string {
  const candidates = [
    join(backendRoot, 'ENDPOINTS (2).md'),
    join(backendRoot, 'ENDPOINTS.md'),
    join(repoRoot, 'apps', 'mobile', 'ENDPOINTS (2).md'),
    join(repoRoot, 'ENDPOINTS (2).md'),
    join(repoRoot, 'ENDPOINTS.md'),
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error('ENDPOINTS file not found');
}

function documentedRoutes(): Set<string> {
  const text = readFileSync(resolveEndpoints(), 'utf8');
  const found = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\|\s*(GET|POST|PATCH|PUT|DELETE)\s*\|\s*`([^`]+)`/);
    if (!match) continue;
    let path = match[2].split('?')[0].replace(/\/$/, '');
    if (path.includes('\\|')) {
      for (const part of path.split('\\|')) {
        found.add(`${match[1]} ${part.startsWith('/') ? part : `/${part}`}`);
      }
      continue;
    }
    if (!path.startsWith('/')) path = `/${path}`;
    found.add(`${match[1]} ${path}`);
  }
  return found;
}

function controllerRoutes(): Set<string> {
  const src = join(apiRoot, 'src');
  const found = new Set<string>();
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((entry) => {
      const p = join(dir, entry);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  for (const file of walk(src).filter((f) => f.endsWith('.controller.ts'))) {
    const code = readFileSync(file, 'utf8');
    const cm = code.match(/@Controller\(\s*'([^']*)'\s*\)/);
    const prefix = (cm?.[1] ?? '').replace(/^\//, '').replace(/\/$/, '');
    for (const m of code.matchAll(/@(Get|Post|Patch|Put|Delete)\(\s*(?:'([^']*)')?\s*\)/g)) {
      const suffix = (m[2] ?? '').replace(/^\//, '').replace(/\/$/, '');
      const path = ['', prefix, suffix].filter(Boolean).join('/');
      found.add(`${m[1].toUpperCase()} /${path}`);
    }
  }
  return found;
}

function openApiRoutes(): Set<string> {
  const specPath = join(backendRoot, 'contracts', 'openapi.yaml');
  const raw = readFileSync(specPath, 'utf8');
  const spec = specPath.endsWith('.json') ? JSON.parse(raw) : (yaml.load(raw) as any);
  const found = new Set<string>();
  for (const [path, methods] of Object.entries((spec.paths ?? {}) as Record<string, Record<string, unknown>>)) {
    for (const method of Object.keys(methods)) {
      if (['get', 'post', 'patch', 'put', 'delete'].includes(method)) {
        found.add(`${method.toUpperCase()} ${path}`);
      }
    }
  }
  return found;
}

describe('API contract parity (ENDPOINTS.md ↔ code ↔ OpenAPI ↔ golden)', () => {
  it('keeps implementation and OpenAPI in lockstep (ENDPOINTS drift allowed as warning)', () => {
    const documented = documentedRoutes();
    const implemented = controllerRoutes();
    const specRoutes = openApiRoutes();

    // Hard: implementation <-> OpenAPI must match
    expect([...implemented].filter((r) => !specRoutes.has(r)).sort()).toEqual([]);
    expect([...specRoutes].filter((r) => !implemented.has(r)).sort()).toEqual([]);

    // Soft: ENDPOINTS drift is reported but not a hard failure here (contract-check warns)
    const missingInImpl = [...documented].filter((r) => !implemented.has(r)).sort();
    const extraInImpl = [...implemented].filter((r) => !documented.has(r)).sort();
    if (missingInImpl.length || extraInImpl.length) {
      // eslint-disable-next-line no-console
      console.warn('ENDPOINTS drift (warn):', { missingInImpl, extraInImpl });
    }
  });

  it('uses golden fixtures that obey the response envelope and map to known routes', () => {
    const goldenPath = join(apiRoot, 'tools', 'fixtures', 'golden.json');
    const golden = JSON.parse(readFileSync(goldenPath, 'utf8')) as Record<string, Record<string, unknown>>;
    const specRoutes = openApiRoutes();
    for (const [route, fixture] of Object.entries(golden)) {
      expect(specRoutes.has(route)).toBe(true);
      expect(fixture.success).toBe(true);
      expect(Object.hasOwn(fixture, 'data')).toBe(true);
      if (fixture.meta) {
        expect(Object.hasOwn(fixture.meta as object, 'page')).toBe(true);
        expect(Object.hasOwn(fixture.meta as object, 'limit')).toBe(true);
        expect(Object.hasOwn(fixture.meta as object, 'total')).toBe(true);
      }
    }
  });
});
