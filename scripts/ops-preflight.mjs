#!/usr/bin/env node
/**
 * scripts/ops-preflight.mjs — Ops truth preflight (Wave 0.6)
 *
 * Usage:
 *   node scripts/ops-preflight.mjs
 *   PREFLIGHT_MODE=container node scripts/ops-preflight.mjs
 *   PREFLIGHT_MODE=host node scripts/ops-preflight.mjs
 *
 * Exit: non-zero only when one or more checks FAIL.
 * Never prints secret values (names + presence only).
 *
 * See docs/runbooks/preflight.md
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { runPreflight } from './lib/ops-preflight-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Load .env / .env.local without overriding existing process.env
for (const envName of ['.env.local', '.env']) {
  const envPath = path.join(ROOT, envName);
  if (!fs.existsSync(envPath)) continue;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(k in process.env)) process.env[k] = v;
  }
}

const report = await runPreflight();
process.exit(report.exitCode);
