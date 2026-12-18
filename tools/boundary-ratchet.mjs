#!/usr/bin/env node
/**
 * W0.4 — SECONDARY boundary ratchet (count-based).
 * Primary gate: `npm run depcruise:ci` (dependency-cruiser + known-violations baseline).
 * This script remains as a secondary smell-count ratchet only — do not treat it as
 * the sole architecture boundary enforcer.
 *
 * Rule (Wave 1 target): modules may only import packages/contracts + platform-kit.
 * Today the monolith violates everything — we only ratchet the count down.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASELINE_PATH = path.join(ROOT, 'docs/architecture/boundary-ratchet-baseline.json');

const MODULE_GLOBS = [
  'lib/modules/',
  'lib/action-gateway/',
  'lib/billing/',
  'lib/orchestration/',
  'lib/provisioning/',
  'lib/mcp/',
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.next') continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(ent.name)) out.push(p);
  }
  return out;
}

function moduleOf(file) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  for (const g of MODULE_GLOBS) {
    if (rel.startsWith(g)) return g.replace(/\/$/, '');
  }
  return null;
}

/** A violation: a module file importing another module area or app internals. */
function findViolations() {
  const files = [];
  for (const g of MODULE_GLOBS) walk(path.join(ROOT, g), files);
  walk(path.join(ROOT, 'app'), files);

  const violations = [];
  const importRe = /from\s+['"](@\/[^'"]+|relative:[^'"]+)['"]|from\s+['"](\.\.?\/[^'"]+)['"]/g;

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const fromMod = moduleOf(file);
    const relFile = path.relative(ROOT, file).replace(/\\/g, '/');

    // Scan @/ imports
    for (const m of src.matchAll(/from\s+['"](@\/[^'"]+)['"]/g)) {
      const spec = m[1];
      const target = spec.replace(/^@\//, '');
      // Module → app internals
      if (fromMod && target.startsWith('app/')) {
        violations.push({ file: relFile, import: spec, rule: 'module-imports-app' });
      }
      // Module → another module root
      if (fromMod) {
        for (const g of MODULE_GLOBS) {
          const other = g.replace(/\/$/, '');
          if (fromMod !== other && target.startsWith(other + '/')) {
            violations.push({ file: relFile, import: spec, rule: 'cross-module' });
          }
        }
      }
    }
  }
  return violations;
}

function topViolators(violations, n = 20) {
  const counts = new Map();
  for (const v of violations) {
    counts.set(v.file, (counts.get(v.file) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([file, count]) => ({ file, count }));
}

const violations = findViolations();
const count = violations.length;
const top20 = topViolators(violations, 20);

const writeBaseline = process.argv.includes('--write-baseline');
const check = process.argv.includes('--check') || !writeBaseline;

if (writeBaseline) {
  const payload = {
    generatedAt: new Date().toISOString(),
    count,
    top20,
    note: 'Ratchet baseline — CI fails if count increases. Do not raise without Wave approval.',
  };
  fs.mkdirSync(path.dirname(BASELINE_PATH), { recursive: true });
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(payload, null, 2) + '\n');
  console.log(`Wrote baseline count=${count} → ${BASELINE_PATH}`);
  console.log('Top 20 violators:');
  for (const t of top20) console.log(`  ${t.count}\t${t.file}`);
  process.exit(0);
}

if (check) {
  if (!fs.existsSync(BASELINE_PATH)) {
    console.error('Missing baseline. Run: node tools/boundary-ratchet.mjs --write-baseline');
    process.exit(1);
  }
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  console.log(`Boundary ratchet: current=${count} baseline=${baseline.count}`);
  console.log('Top 20 violators:');
  for (const t of top20) console.log(`  ${t.count}\t${t.file}`);
  if (count > baseline.count) {
    console.error(`FAIL: violation count grew ${baseline.count} → ${count}`);
    process.exit(1);
  }
  console.log('PASS: count did not increase');
  process.exit(0);
}
