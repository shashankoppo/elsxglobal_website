import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const snapPath = path.join(root, 'schema-snapshot.json');
const cjsEntry = path.join(root, 'dist', 'cjs', 'index.js');

if (!fs.existsSync(snapPath)) {
  console.error('[contracts] schema-snapshot.json missing — run schema:snapshot');
  process.exit(1);
}
if (!fs.existsSync(cjsEntry)) {
  console.error('[contracts] dist/cjs missing — run build');
  process.exit(1);
}

const require = createRequire(import.meta.url);
const mod = require(cjsEntry);
const expected = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
const payload = {
  contractsVersion: mod.CONTRACTS_VERSION,
  nodeStatusValues: [...mod.ALL_KNOWN_NODE_STATUSES].sort(),
  healthyAliases: [...mod.HEALTHY_NODE_STATUS_ALIASES].sort(),
  canonicalHealthy: mod.CANONICAL_HEALTHY_STATUS,
  exportKeys: Object.keys(mod).sort(),
};
const sha256 = createHash('sha256').update(JSON.stringify(payload)).digest('hex');

if (sha256 !== expected.sha256) {
  console.error('[contracts] SCHEMA SNAPSHOT MISMATCH');
  console.error('  expected:', expected.sha256);
  console.error('  actual:  ', sha256);
  console.error('  If this change is intentional: bump CONTRACTS_VERSION, then npm run schema:snapshot -w @vaulthost/contracts');
  process.exit(1);
}
if (payload.contractsVersion !== expected.contractsVersion) {
  console.error('[contracts] CONTRACTS_VERSION drifted from snapshot without regenerating snapshot');
  process.exit(1);
}
console.log('[contracts] schema snapshot OK', sha256);
