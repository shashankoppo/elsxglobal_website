#!/usr/bin/env node
/**
 * Migration hygiene guard — fails CI on AGENTS.md §3.4 violations.
 * Usage: node tools/migration-guard.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '..', 'supabase', 'migrations');

const errors = [];
const warnings = [];

function checkFile(file, content) {
  const lines = content.split(/\r?\n/);

  // confirmed_at writes (GENERATED ALWAYS in GoTrue ≥ 2.197)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/ADD COLUMN IF NOT EXISTS confirmed_at/i.test(line)) {
      errors.push(`${file}:${i + 1}: never ADD confirmed_at (GoTrue generated column)`);
    }
    if (/^\s*confirmed_at\s+/i.test(line) && /CREATE TABLE/i.test(content.slice(Math.max(0, content.indexOf(line) - 400), content.indexOf(line)))) {
      // Flag plain column defs in auth.users creates
      if (/auth\.users|CREATE TABLE IF NOT EXISTS auth\.users/i.test(content)) {
        errors.push(`${file}:${i + 1}: do not define confirmed_at on auth.users stubs`);
      }
    }
  }

  // CREATE POLICY without DROP POLICY IF EXISTS for same name (heuristic)
  const policyCreates = [...content.matchAll(/CREATE POLICY\s+"([^"]+)"/gi)];
  for (const m of policyCreates) {
    const name = m[1];
    const dropRe = new RegExp(`DROP POLICY IF EXISTS\\s+"${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'i');
    if (!dropRe.test(content)) {
      warnings.push(`${file}: CREATE POLICY "${name}" without DROP POLICY IF EXISTS`);
    }
  }

  // CREATE INDEX without IF NOT EXISTS
  const indexCreates = [...content.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!IF NOT EXISTS)("?[\w]+"?)/gi)];
  for (const m of indexCreates) {
    warnings.push(`${file}: CREATE INDEX ${m[1]} without IF NOT EXISTS`);
  }
}

if (!fs.existsSync(MIGRATIONS_DIR)) {
  console.error(`[migration-guard] Missing ${MIGRATIONS_DIR}`);
  process.exit(1);
}

const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
for (const file of files) {
  // Soft-grandfather early 202606* policy warnings; still hard-fail confirmed_at
  const content = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
  const beforeErr = errors.length;
  const beforeWarn = warnings.length;
  checkFile(file, content);
  if (file < '20261101' && errors.length === beforeErr) {
    // keep only new warnings for recent files as errors? No — warnings stay warnings.
    void beforeWarn;
  }
}

console.log(`[migration-guard] Scanned ${files.length} migrations`);
// Grandfathered hygiene warnings (pre-202611) — summarize only; fail only on hard errors.
const isLegacy = (w) => /^20260(6|7|8|9|10)/.test(w);
const recentWarnings = warnings.filter((w) => !isLegacy(w));
const legacyCount = warnings.length - recentWarnings.length;
for (const w of recentWarnings) console.warn(`  WARN  ${w}`);
if (legacyCount > 0) {
  console.warn(`  WARN  ${legacyCount} legacy (pre-202611) policy/index hygiene warning(s) suppressed`);
}
for (const e of errors) console.error(`  ERROR ${e}`);

if (errors.length) {
  console.error(`[migration-guard] FAILED with ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(1);
}

console.log(`[migration-guard] OK (${recentWarnings.length} active warning(s), ${legacyCount} legacy)`);
process.exit(0);
