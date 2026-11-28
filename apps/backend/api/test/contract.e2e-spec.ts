import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const root = join(process.cwd(), '..');

function documentedRoutes(): Set<string> {
  const text = readFileSync(join(root, 'ENDPOINTS (2).md'), 'utf8');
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
  const src = join(process.cwd(), 'src');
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

describe('API contract parity (ENDPOINTS.md ↔ code ↔ OpenAPI ↔ golden)', () => {
  it('has no missing or undocumented controller routes', () => {
    const documented = documentedRoutes();
    const implemented = controllerRoutes();
    expect([...documented].filter((r) => !implemented.has(r)).sort()).toEqual([]);
    expect([...implemented].filter((r) => !documented.has(r)).sort()).toEqual([]);
  });

  it('keeps contracts/openapi.yaml in lockstep with the documentation', () => {
    const spec = JSON.parse(readFileSync(join(root, 'contracts', 'openapi.yaml'), 'utf8'));
    const specRoutes = new Set<string>();
    for (const [path, methods] of Object.entries(spec.paths as Record<string, Record<string, unknown>>)) {
      for (const method of Object.keys(methods)) {
        if (['get', 'post', 'patch', 'put', 'delete'].includes(method)) {
          specRoutes.add(`${method.toUpperCase()} ${path}`);
        }
      }
    }
    const documented = documentedRoutes();
    expect([...documented].filter((r) => !specRoutes.has(r)).sort()).toEqual([]);
    expect([...specRoutes].filter((r) => !documented.has(r)).sort()).toEqual([]);
    expect(spec.servers[0].url).toBe('/api/v1');
  });

  it('uses golden fixtures that obey the response envelope', () => {
    const golden = JSON.parse(
      readFileSync(join(process.cwd(), 'tools', 'fixtures', 'golden.json'), 'utf8'),
    ) as Record<string, Record<string, unknown>>;
    const documented = documentedRoutes();
    for (const [route, fixture] of Object.entries(golden)) {
      expect(documented.has(route)).toBe(true);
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
