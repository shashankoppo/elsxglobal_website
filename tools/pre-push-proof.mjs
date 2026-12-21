#!/usr/bin/env node
/**
 * Lightweight local gate so feature waves cannot push service-role sprawl (100>89)
 * or a broken depcruise path unnoticed. Not a substitute for full CI.
 *
 * Usage: node tools/pre-push-proof.mjs
 * Optional git hook: git config core.hooksPath .githooks  (see .githooks/pre-push)
 */
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function run(label, cmd, args) {
  console.log(`\n[pre-push-proof] ${label}`);
  const res = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: false });
  if (res.status !== 0) {
    console.error(`[pre-push-proof] FAIL: ${label} exit=${res.status}`);
    process.exit(res.status ?? 1);
  }
}

run('service-role-ratchet', process.execPath, ['tools/service-role-ratchet.mjs', '--check']);
run('depcruise:ci', process.execPath, [
  'node_modules/dependency-cruiser/bin/dependency-cruise.mjs',
  'app',
  'lib',
  'packages',
  '--config',
  '.dependency-cruiser.cjs',
  '--ignore-known',
  'dependency-cruiser-known-violations.json',
]);
console.log('\n[pre-push-proof] PASS');
