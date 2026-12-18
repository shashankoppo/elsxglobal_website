/**
 * Wave 0 FIX 5 — real dependency-cruiser boundary rules.
 * Secondary ratchet: tools/boundary-ratchet.mjs (count-based, keep as secondary).
 */
const path = require('path');

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  options: {
    doNotFollow: { path: ['node_modules', '\\.next', 'dist', 'coverage'] },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    // Resolve @/ → project root (matches tsconfig paths)
    webpackConfig: {
      fileName: path.join(__dirname, 'dependency-cruiser.webpack.cjs'),
    },
  },
  forbidden: [
    {
      name: 'lib-no-app',
      comment: 'lib/** must not import app/**',
      severity: 'error',
      from: { path: '^lib/' },
      to: { path: '^app/' },
    },
    {
      name: 'packages-no-app-or-lib',
      comment: 'packages/** must not import lib/** or app/**',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: '^(lib|app)/' },
    },
    {
      name: 'no-circular',
      comment: 'no new circular dependencies',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'modules-no-cross-import',
      comment: 'pre-declared: future modules/* must not cross-import each other',
      severity: 'error',
      from: { path: '^lib/modules/([^/]+)/' },
      to: {
        path: '^lib/modules/([^/]+)/',
        pathNot: '^lib/modules/$1/',
      },
    },
  ],
};
