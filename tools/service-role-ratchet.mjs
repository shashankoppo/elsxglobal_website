#!/usr/bin/env node
/**
 * W1.3 — service-role call-site count ratchet.
 * CI fails if createServiceClient / service_role createClient sites increase.
 * Lowering the baseline requires an explicit --write-baseline after conversions.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASELINE_PATH = path.join(ROOT, 'docs/architecture/service-role-ratchet-baseline.json');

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

function isCommentOrDocLine(line) {
  const t = line.trim();
  if (!t) return true;
  if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('*/')) return true;
  // Box-drawing / table docs in block comments (e.g. lib/supabase/server.ts banner)
  if (t.startsWith('│') || (t.startsWith('|') && t.includes('createServiceClient'))) return true;
  return false;
}

function collectSites() {
  const files = [
    ...walk(path.join(ROOT, 'app')),
    ...walk(path.join(ROOT, 'lib')),
    ...walk(path.join(ROOT, 'scripts')),
  ];
  const rows = [];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    // Definition home is not a "call site" for sprawl — callers must use getServiceRoleClient / createServiceClient.
    if (rel === 'lib/supabase/server.ts' || rel === 'lib/supabase/service-role.ts') continue;
    const lines = src.split(/\r?\n/);
    lines.forEach((line, i) => {
      if (isCommentOrDocLine(line)) return;
      if (
        /createServiceClient\s*\(/.test(line) ||
        (/createClient\s*\(/.test(line) &&
          /SERVICE_ROLE|service_role|SUPABASE_SERVICE/.test(
            src.slice(Math.max(0, src.indexOf(line) - 200), src.indexOf(line) + 200)
          ))
      ) {
        rows.push({ file: rel, line: i + 1, snippet: line.trim().slice(0, 100) });
      }
    });
  }
  rows.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return rows;
}

const sites = collectSites();
const count = sites.length;
const writeBaseline = process.argv.includes('--write-baseline');
const check = process.argv.includes('--check') || !writeBaseline;

if (writeBaseline) {
  const payload = {
    generatedAt: new Date().toISOString(),
    count,
    wave: 'W1.3',
    note: 'Ratchet baseline — CI fails if count increases. Lower only after verified conversions.',
    sample: sites.slice(0, 15).map((s) => `${s.file}:${s.line}`),
  };
  fs.mkdirSync(path.dirname(BASELINE_PATH), { recursive: true });
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(payload, null, 2) + '\n');
  console.log(`Wrote service-role baseline count=${count} → ${BASELINE_PATH}`);
  process.exit(0);
}

if (check) {
  if (!fs.existsSync(BASELINE_PATH)) {
    console.error('Missing baseline. Run: node tools/service-role-ratchet.mjs --write-baseline');
    process.exit(1);
  }
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  console.log(`Service-role ratchet: current=${count} baseline=${baseline.count}`);
  if (count > baseline.count) {
    console.error(`FAIL: service-role site count grew ${baseline.count} → ${count}`);
    process.exit(1);
  }
  if (count < baseline.count) {
    console.warn(
      `WARN: count dropped ${baseline.count} → ${count}. Re-run --write-baseline to lock the lower ceiling.`
    );
  }
  console.log('PASS: count did not increase');
  process.exit(0);
}
