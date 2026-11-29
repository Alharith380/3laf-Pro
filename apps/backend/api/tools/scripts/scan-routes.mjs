import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const root = process.cwd();
const src = join(root, 'src');

function resolveEndpointsDoc() {
  const candidates = [
    join(root, '..', 'ENDPOINTS.md'),
    join(root, '..', 'ENDPOINTS (2).md'),
    join(root, '..', '..', 'ENDPOINTS.md'),
    join(root, '..', '..', 'ENDPOINTS (2).md'),
    join(root, '..', '..', '..', 'ENDPOINTS.md'),
    join(root, '..', '..', '..', 'ENDPOINTS (2).md'),
    join(root, '..', '..', '..', 'apps', 'mobile', 'ENDPOINTS.md'),
    join(root, '..', '..', '..', 'apps', 'mobile', 'ENDPOINTS (2).md'),
    join(root, '..', '..', '..', 'apps', 'backend', 'ENDPOINTS.md'),
    join(root, '..', '..', '..', 'apps', 'backend', 'ENDPOINTS (2).md'),
  ];
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error(`ENDPOINTS doc not found. Tried: ${candidates.join(', ')}`);
  }
  return found;
}

const docs = resolveEndpointsDoc();

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const p = join(dir, entry);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** Paths literally listed in ENDPOINTS.md. */
export function documentedPaths() {
  const text = readFileSync(docs, 'utf8');
  const found = new Set();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\|\s*(GET|POST|PATCH|PUT|DELETE)\s*\|\s*`([^`]+)`/);
    if (!m) continue;
    let path = m[2].split('?')[0].replace(/\/$/, '');
    if (path.includes('\\|')) {
      // `POST /auth/register\|login\|...` — expand the alternatives.
      const parts = path.split('\\|');
      for (const part of parts) found.add(`${m[1]} ${/^\//.test(part) ? part : '/' + part}`);
      continue;
    }
    if (!path.startsWith('/')) path = '/' + path;
    found.add(`${m[1]} ${path}`);
  }
  return found;
}

/** Routes registered by Nest controllers. */
export function controllerPaths() {
  const found = new Set();
  for (const file of walk(src).filter((f) => f.endsWith('.controller.ts'))) {
    const code = readFileSync(file, 'utf8');
    const cm = code.match(/@Controller\(\s*'([^']*)'\s*\)/);
    const prefix = cm ? cm[1].replace(/^\//, '').replace(/\/$/, '') : '';
    const verbs = ['Get', 'Post', 'Patch', 'Put', 'Delete'];
    const re = new RegExp(`@(${verbs.join('|')})\\(\\s*(?:'([^']*)')?\\s*\\)`, 'g');
    for (const m of code.matchAll(re)) {
      const verb = m[1].toUpperCase();
      const suffix = (m[2] ?? '').replace(/^\//, '').replace(/\/$/, '');
      const path = ['', prefix, suffix].filter(Boolean).join('/');
      found.add(`${verb} /${path}`);
    }
  }
  return found;
}

if (process.argv[1] && process.argv[1].endsWith('scan-routes.mjs')) {
  const documented = documentedPaths();
  const implemented = controllerPaths();
  const missing = [...documented].filter((r) => !implemented.has(r)).sort();
  const extra = [...implemented].filter((r) => !documented.has(r)).sort();
  console.log(JSON.stringify({ documented: documented.size, implemented: implemented.size, missing, extra }, null, 2));
}
