/**
 * Architecture lint rules (pnpm lint:arch).
 * Clean Architecture + Feature-First boundaries:
 *  - features may depend on shared, never on another feature's internals
 *  - cross-feature imports only through the feature's index.ts public API
 *  - domain must not import application/infrastructure/presentation
 *  - application must not import infrastructure/presentation
 *  - presentation must not import infrastructure
 *  - shared kernel must never depend on features
 *
 * The cross-feature rule is generated per feature because dependency-cruiser
 * regexes cannot share a capture group between `from` and `to`.
 */
const FEATURES = [
  'auth',
  'audit',
  'users',
  'settings',
  'notifications',
  'credit',
  'farmer',
  'guarantees',
  'ledger',
  'commissions',
  'payments',
  'settlements',
  'consignment',
  'reports',
  'outbox',
  'materials',
  'prices',
  'shipment',
  'media',
  'deals',
  'delivery',
  'disputes',
];

const noCrossFeatureInternals = FEATURES.map((feature) => ({
  name: `no-cross-feature-internals:${feature}`,
  severity: 'error',
  comment: `Files inside features/${feature} may only import another feature through its index.ts.`,
  from: { path: `^src/features/${feature}/` },
  to: {
    path: '^src/features/[^/]+/.+',
    pathNot: [
      `^src/features/${feature}/`, // same feature — always allowed
      `^src/features/[^/]+/index\\.ts$`, // public API — always allowed
    ],
  },
}));

module.exports = {
  forbidden: [
    ...noCrossFeatureInternals,
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment: 'Domain layer must not depend on outer layers.',
      from: { path: '^src/features/[^/]+/domain/' },
      to: {
        path:
          '^src/(.*/(application|infrastructure|presentation)/|app\\.module|main)',
      },
    },
    {
      name: 'application-no-presentation-or-infrastructure',
      severity: 'error',
      comment: 'Application layer must not depend on presentation/infrastructure.',
      from: { path: '^src/features/[^/]+/application/' },
      to: { path: '^src/features/[^/]+/(presentation|infrastructure)/' },
    },
    {
      name: 'no-database-leak-into-domain',
      severity: 'error',
      comment: 'Prisma types must not reach domain or application layers.',
      from: { path: '^src/features/[^/]+/(domain|application)/' },
      to: { path: '@prisma/client' },
    },
    {
      name: 'shared-does-not-import-features',
      severity: 'error',
      comment: 'Shared kernel must never depend on features.',
      from: { path: '^src/shared/' },
      to: { path: '^src/features/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
};
