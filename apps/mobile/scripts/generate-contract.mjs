import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.resolve(root, '../../contracts/openapi.yaml');
const outputPath = path.resolve(root, 'src/generated/contract.ts');
const document = YAML.parse(fs.readFileSync(sourcePath, 'utf8'));
const supportedMethods = new Set(['GET', 'POST', 'PATCH', 'PUT', 'DELETE']);

const endpoints = [];
for (const [openApiPath, pathItem] of Object.entries(document.paths ?? {})) {
  for (const [method, operation] of Object.entries(pathItem)) {
    if (!supportedMethods.has(method.toUpperCase())) continue;
    const queryParameters = (operation.parameters ?? [])
      .filter((parameter) => parameter.in === 'query')
      .map((parameter) => ({
        name: parameter.name,
        defaultValue: parameter.schema?.default === undefined ? '' : String(parameter.schema.default),
      }));
    // The HTTP client already prefixes API_BASE_URL with /api/v1, so generated
    // paths must stay relative to that base (the contract declares full paths).
    const path = openApiPath
      .replace(/^\/api\/v1/, '')
      .replace(/\{([^}]+)\}/g, ':$1');
    const pathWithQuery = queryParameters.length > 0
      ? `${path}?${queryParameters.map(({ name, defaultValue }) => `${name}=${defaultValue}`).join('&')}`
      : path;
    endpoints.push({ method: method.toUpperCase(), path: pathWithQuery });
  }
}

const enums = Object.entries(document.components?.schemas ?? {})
  .filter(([, schema]) => Array.isArray(schema.enum))
  .map(([name, schema]) => ({ name, values: schema.enum }));

if (endpoints.length === 0) {
  throw new Error(`No endpoints were found in ${sourcePath}`);
}

const banner = '// AUTO-GENERATED from contracts/openapi.yaml. Do not edit manually.\n';
const output = `${banner}\nexport const API_ENDPOINTS = ${JSON.stringify(endpoints, null, 2)} as const;\n\nexport const ENUMS = ${JSON.stringify(enums, null, 2)} as const;\n\nexport type ApiMethod = (typeof API_ENDPOINTS)[number]['method'];\nexport type ApiPath = (typeof API_ENDPOINTS)[number]['path'];\n`;
const checkOnly = process.argv.includes('--check');
if (checkOnly) {
  const current = fs.existsSync(outputPath) ? fs.readFileSync(outputPath, 'utf8') : '';
  if (current !== output) {
    console.error(`Generated contract drift detected: ${outputPath} is not up to date. Run npm run contract:generate.`);
    process.exitCode = 1;
  } else {
    console.log(`Generated contract is up to date: ${endpoints.length} endpoints and ${enums.length} enums.`);
  }
} else {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, output);
  console.log(`Generated ${endpoints.length} endpoints and ${enums.length} enums.`);
}
