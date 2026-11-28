import { createServer } from 'http';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const openapi = JSON.parse(readFileSync(join(here, 'openapi.yaml'), 'utf8'));
const golden = JSON.parse(
  readFileSync(join(here, '..', 'api', 'tools', 'fixtures', 'golden.json'), 'utf8'),
);
const port = Number(process.env.PORT ?? 4000);

const pathPattern = (path) =>
  new RegExp(`^${path.replace(/:[A-Za-z0-9_]+/g, '[^/]+').replace(/\//g, '\\/')}$`);

const routes = Object.entries(openapi.paths).flatMap(([path, methods]) =>
  Object.keys(methods)
    .filter((m) => ['get', 'post', 'patch', 'put', 'delete'].includes(m))
    .map((method) => ({ method: method.toUpperCase(), path, regex: pathPattern(path) })),
);

const send = (req, res, status, body) => {
  const requestId = req.headers['x-request-id'] ?? `mock-${Date.now()}`;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'x-request-id': requestId,
  });
  res.end(JSON.stringify(body));
};

createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,authorization,x-request-id,idempotency-key',
    });
    res.end();
    return;
  }
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  const raw = url.pathname.replace(/^\/api\/v1/, '') || '/';
  const route = routes.find((r) => r.method === req.method && r.regex.test(raw));
  if (!route) {
    send(req, res, 404, {
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `No mock route for ${req.method} ${raw}`,
        details: [],
      },
    });
    return;
  }
  const key = `${route.method} ${route.path}`;
  const status = req.method === 'POST' ? 201 : 200;
  const fixture = golden[key];
  if (fixture) {
    send(req, res, status, fixture);
    return;
  }
  const isList = req.method === 'GET' && !route.path.includes(':');
  send(req, res, status, {
    success: true,
    data: isList ? [] : {},
    ...(isList ? { meta: { page: 1, limit: 20, total: 0 } } : {}),
  });
}).listen(port, () => {
  console.log(`Feed & Grain mock API listening on http://localhost:${port}/api/v1 (${routes.length} routes)`);
});
