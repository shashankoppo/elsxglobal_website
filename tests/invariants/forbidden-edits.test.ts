/**
 * Forbidden-edits invariant — SHA-256 content snapshots (no git calls).
 * Hashes were captured from `main` blobs at Wave 0 remediation (not working tree).
 * CODEOWNERS still protects these paths; CI also has a PR-only path diff guard.
 */
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * SHA-256 of `git show main:<path>` raw bytes (LF as stored in git).
 * Regenerated only when main intentionally changes these files (human + CODEOWNERS).
 */
const MAIN_CONTENT_SHA256: Record<string, string> = {
  'lib/odoo.ts': '31f988764979d591994e03763aded353b4ddbd80564ceb7511db6224a8c4cce0',
  'lib/odoo-client.ts': '8fbbd84dbd393295f5e9aa52699f214aab7b1ecdb2983e0f723d9f1aaefcbe49',
  'lib/locations/registry.ts':
    '7dc94a2e76acf506b196d4410c3deba1344dab88b62d1d242eaf801205e1b6a0',
  'supabase/functions/odoo-sync-lead/index.ts':
    '589ee19894ea22b3fe638ba996d70cebbda0d209ad7f9e8f0e8620ecdd737433',
};

function sha256File(relPath: string): string {
  const abs = join(process.cwd(), relPath);
  const buf = readFileSync(abs);
  return createHash('sha256').update(buf).digest('hex');
}

describe('invariant: forbidden edits (Odoo + office registry content snapshots)', () => {
  it('lib/odoo*, odoo-sync-lead, and office registry match main SHA-256 snapshots', () => {
    for (const [rel, expected] of Object.entries(MAIN_CONTENT_SHA256)) {
      expect(sha256File(rel), rel).toBe(expected);
    }
  });
});
