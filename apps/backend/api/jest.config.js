// Jest config for unit tests in src (files ending with .spec.ts).
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  moduleFileExtensions: ['js', 'json', 'ts'],
  transform: {
    '^.+\\.(t|j)s$': ['ts-jest', { tsconfig: { allowJs: true, module: 'commonjs' } }],
  },
  // @nestjs/jwt v12 ships as ESM; let ts-jest compile it to CommonJS.
  // Also allow pnpm nested node_modules paths.
  transformIgnorePatterns: ['/node_modules/(?!.*@nestjs[/+]jwt)'],
  collectCoverageFrom: ['**/*.ts'],
  coverageDirectory: '../coverage',
  testTimeout: 30000,
};
