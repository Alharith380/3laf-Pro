import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { documentedPaths } from './scan-routes.mjs';

const outDir = join(process.cwd(), '..', 'contracts');
mkdirSync(outDir, { recursive: true });

const PUBLIC_ROUTES = new Set([
  'GET /health',
  'GET /health/ready',
  'POST /auth/register',
  'POST /auth/login',
]);

const operationId = (method, path) => {
  const parts = path.split('/').filter(Boolean).map((part) => {
    if (part.startsWith(':')) return `By${capitalize(part.slice(1))}`;
    return capitalize(part.replace(/[^a-zA-Z0-9]/g, ''));
  });
  return `${method.toLowerCase()}${parts.join('') || 'Root'}`;
};
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const tagOf = (path) => path.split('/').filter(Boolean)[0] ?? 'system';

function parametersFor(path, method) {
  const params = [];
  for (const m of path.matchAll(/:([A-Za-z0-9_]+)/g)) {
    params.push({
      name: m[1],
      in: 'path',
      required: true,
      schema: { type: 'string' },
    });
  }
  if (method === 'GET' && !path.includes(':')) {
    params.push(
      { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
      { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100 } },
    );
  }
  return params;
}

const paths = {};
for (const route of [...documentedPaths()].sort()) {
  const [method, rawPath] = route.split(' ');
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  paths[path] ??= {};
  const operation = {
    tags: [tagOf(path)],
    summary: `${method} ${path}`,
    operationId: operationId(method, path),
    parameters: parametersFor(path, method),
    responses: {
      // NestJS returns 201 for POST by default; keep the generated contract
      // identical to the running API so the frontend can rely on it.
      [method === 'POST' ? 201 : 200]: { $ref: '#/components/responses/Success' },
      400: { $ref: '#/components/responses/Error' },
      401: { $ref: '#/components/responses/Error' },
      403: { $ref: '#/components/responses/Error' },
      404: { $ref: '#/components/responses/Error' },
      409: { $ref: '#/components/responses/Error' },
      422: { $ref: '#/components/responses/Error' },
    },
  };
  if (!PUBLIC_ROUTES.has(route)) {
    operation.security = [{ bearerAuth: [] }];
  } else {
    operation.security = [];
  }
  if (['POST', 'PATCH', 'PUT'].includes(method)) {
    operation.requestBody = {
      required: true,
      content: {
        'application/json': { schema: { type: 'object', additionalProperties: true } },
      },
    };
  }
  paths[path][method.toLowerCase()] = operation;
}

const document = {
  openapi: '3.0.3',
  info: {
    title: 'Feed & Grain Platform API',
    version: '1.0.0',
    description: 'Generated from ENDPOINTS.md — the single source of truth. Do not edit by hand.',
  },
  servers: [{ url: '/api/v1' }],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Meta: {
        type: 'object',
        properties: {
          requestId: { type: 'string' },
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
        },
      },
      ErrorBody: {
        type: 'object',
        required: ['code', 'message'],
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
          details: { nullable: true },
        },
      },
      Envelope: {
        type: 'object',
        required: ['success', 'data'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          data: {},
          meta: { $ref: '#/components/schemas/Meta' },
        },
      },
      ErrorEnvelope: {
        type: 'object',
        required: ['success', 'error'],
        properties: {
          success: { type: 'boolean', enum: [false] },
          error: { $ref: '#/components/schemas/ErrorBody' },
        },
      },
    },
    responses: {
      Success: {
        description: 'Successful response (meta only on list endpoints)',
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/Envelope' } },
        },
      },
      Error: {
        description: 'Domain / validation / auth error',
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } },
        },
      },
    },
  },
};

writeFileSync(join(outDir, 'openapi.yaml'), `${JSON.stringify(document, null, 2)}\n`, 'utf8');
console.log(`Wrote ${Object.keys(paths).length} paths to contracts/openapi.yaml`);
