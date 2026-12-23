/**
 * Copies lib/sdk into packages/sdk/dist as ESM + CJS stubs for packaging.
 * Full tsc emit can replace this later; keeps monorepo import path as SSOT.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'lib', 'sdk', 'index.ts');
const outDir = path.join(root, 'packages', 'sdk', 'dist');
const srcDir = path.join(root, 'packages', 'sdk', 'src');

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(srcDir, { recursive: true });
fs.copyFileSync(src, path.join(srcDir, 'index.ts'));

const banner = `/** Generated from lib/sdk/index.ts — edit source there. */\n`;
const reexport = `${banner}export * from '../../../lib/sdk/index.ts';\nexport { default } from '../../../lib/sdk/index.ts';\n`;

// For consumers outside Next, ship a thin note + re-export path documentation
fs.writeFileSync(path.join(outDir, 'index.js'), `${banner}export * from '../../../lib/sdk/index.js';\n`);
fs.writeFileSync(path.join(outDir, 'index.cjs'), `${banner}module.exports = require('../../../lib/sdk/index.js');\n`);
fs.writeFileSync(
  path.join(outDir, 'index.d.ts'),
  `${banner}export * from '../../../lib/sdk/index';\nexport { default } from '../../../lib/sdk/index';\n`
);
fs.writeFileSync(path.join(outDir, 'SOURCE.txt'), `Canonical source: ${src}\n`);

console.log('SDK package dist stubs written to packages/sdk/dist');
