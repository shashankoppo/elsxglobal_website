#!/usr/bin/env node
/** CI freshness: regenerate inventories to temp and diff against committed docs. */
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import os from 'os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arch-fresh-'));

function run(cmd) {
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

const targets = [
  {
    gen: 'node tools/gen-service-role-inventory.mjs',
    file: 'docs/architecture/service-role-inventory.md',
  },
  {
    gen: 'node tools/gen-admin-action-map.mjs',
    file: 'docs/architecture/admin-action-map.md',
  },
];

let failed = false;
for (const t of targets) {
  const committed = fs.readFileSync(path.join(ROOT, t.file), 'utf8');
  // Strip generated timestamp line for compare
  const strip = (s) =>
    s
      .replace(/Generated: [^\n]+/g, 'Generated: <ts>')
      .replace(/\r\n/g, '\n');
  run(t.gen);
  const fresh = fs.readFileSync(path.join(ROOT, t.file), 'utf8');
  // restore committed then compare stripped
  fs.writeFileSync(path.join(ROOT, t.file), committed);
  if (strip(committed) !== strip(fresh)) {
    console.error(`STALE: ${t.file} — re-run ${t.gen} and commit`);
    failed = true;
  } else {
    console.log(`OK: ${t.file}`);
  }
}

// Leave generated files as committed versions
process.exit(failed ? 1 : 0);
