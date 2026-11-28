/**
 * Shared configuration for the generated OpenAPI contract and the mock server.
 * Paths are relative to the repository root (the NestJS API lives in ./api).
 */
export const openApiConfig = {
  specPath: 'contracts/openapi.yaml',
  goldenFixturePath: 'api/tools/fixtures/golden.json',
  mockServerPath: 'contracts/mock-server.mjs',
  basePath: '/api/v1',
  defaultMockPort: 4000,
  sourceOfTruth: 'ENDPOINTS (2).md',
} as const;
