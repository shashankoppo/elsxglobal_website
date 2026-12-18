/**
 * Captures a versioned schema fingerprint for @vaulthost/contracts.
 * Bump CONTRACTS_VERSION in src/node-status.ts when intentionally changing schema.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

// Prefer built CJS; fall back to building instruction
const cjsEntry = path.join(root, 'dist', 'cjs', 'index.js');
if (!fs.existsSync(cjsEntry)) {
  console.error('[contracts] dist/cjs missing — run npm run build -w @vaulthost/contracts first');
  process.exit(1);
}

const mod = require(cjsEntry);
const payload = {
  contractsVersion: mod.CONTRACTS_VERSION,
  nodeStatusValues: [...mod.ALL_KNOWN_NODE_STATUSES].sort(),
  healthyAliases: [...mod.HEALTHY_NODE_STATUS_ALIASES].sort(),
  canonicalHealthy: mod.CANONICAL_HEALTHY_STATUS,
  exportKeys: Object.keys(mod).sort(),
};
const canonical = JSON.stringify(payload);
const sha256 = createHash('sha256').update(canonical).digest('hex');
const out = { sha256, ...payload };
const outPath = path.join(root, 'schema-snapshot.json');
fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n');
console.log('[contracts] wrote schema-snapshot.json', sha256);
