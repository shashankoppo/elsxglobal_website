/**
 * W1.1 — @vaulthost/contracts must load under plain Node (CJS + ESM).
 * Requires prebuild: npm run contracts:build
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const PKG = path.join(ROOT, 'packages', 'contracts');
const CJS = path.join(PKG, 'dist', 'cjs', 'index.js');
const ESM = path.join(PKG, 'dist', 'esm', 'index.js');

function ensureBuilt() {
  if (!fs.existsSync(CJS) || !fs.existsSync(ESM)) {
    execFileSync('npm', ['run', 'build', '-w', '@vaulthost/contracts'], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
  }
}

describe('W1.1 @vaulthost/contracts plain Node load', () => {
  it('loads via require() (CJS)', () => {
    ensureBuilt();
    const req = createRequire(import.meta.url);
    const mod = req(CJS);
    expect(mod.CONTRACTS_VERSION).toBe('0.1.0');
    expect(mod.CANONICAL_HEALTHY_STATUS).toBe('active');
    expect(mod.NodeStatusSchema.parse('active')).toBe('active');
  });

  it('loads via dynamic import() (ESM)', async () => {
    ensureBuilt();
    const mod = await import(pathToFileUrl(ESM));
    expect(mod.CONTRACTS_VERSION).toBe('0.1.0');
    expect(mod.HEALTHY_NODE_STATUS_ALIASES).toContain('online');
  });

  it('tarball pack installs and requires under a clean temp dir', () => {
    ensureBuilt();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-contracts-'));
    try {
      const packOut = execFileSync('npm', ['pack', '--pack-destination', tmp], {
        cwd: PKG,
        encoding: 'utf8',
        shell: process.platform === 'win32',
      });
      const tgz = packOut
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .pop()!;
      const tgzPath = path.join(tmp, path.basename(tgz));
      expect(fs.existsSync(tgzPath)).toBe(true);

      const installDir = path.join(tmp, 'consumer');
      fs.mkdirSync(installDir);
      fs.writeFileSync(
        path.join(installDir, 'package.json'),
        JSON.stringify({ name: 'consumer', private: true, type: 'commonjs' })
      );
      execFileSync('npm', ['install', tgzPath, '--no-package-lock'], {
        cwd: installDir,
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
      const req = createRequire(path.join(installDir, 'package.json'));
      const mod = req('@vaulthost/contracts');
      expect(mod.CONTRACTS_VERSION).toBe('0.1.0');
      expect(mod.NodeStatus.ACTIVE).toBe('active');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 120_000);
});

describe('W1.1 schema snapshot guard', () => {
  it('schema:check passes against committed snapshot', () => {
    ensureBuilt();
    execFileSync('npm', ['run', 'schema:check', '-w', '@vaulthost/contracts'], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
  });

  it('schema:check fails on unversioned schema change (throwaway then revert)', () => {
    ensureBuilt();
    const srcPath = path.join(PKG, 'src', 'node-status.ts');
    const original = fs.readFileSync(srcPath, 'utf8');
    try {
      // Unversioned change: extend ALL_KNOWN_NODE_STATUSES without regenerating snapshot
      const mutated = original.replace(
        'NodeStatus.DISABLED,\n] as const satisfies readonly NodeStatusValue[];',
        "NodeStatus.DISABLED,\n  'ephemeral_test' as NodeStatusValue,\n] as const satisfies readonly NodeStatusValue[];"
      );
      expect(mutated).not.toBe(original);
      fs.writeFileSync(srcPath, mutated);
      execFileSync('npm', ['run', 'build', '-w', '@vaulthost/contracts'], {
        cwd: ROOT,
        stdio: 'pipe',
        shell: process.platform === 'win32',
      });
      let failed = false;
      try {
        execFileSync('npm', ['run', 'schema:check', '-w', '@vaulthost/contracts'], {
          cwd: ROOT,
          stdio: 'pipe',
          shell: process.platform === 'win32',
        });
      } catch {
        failed = true;
      }
      expect(failed).toBe(true);
    } finally {
      fs.writeFileSync(srcPath, original);
      execFileSync('npm', ['run', 'build', '-w', '@vaulthost/contracts'], {
        cwd: ROOT,
        stdio: 'pipe',
        shell: process.platform === 'win32',
      });
    }
  }, 120_000);
});

function pathToFileUrl(p: string) {
  const resolved = path.resolve(p).replace(/\\/g, '/');
  return resolved.startsWith('/') ? `file://${resolved}` : `file:///${resolved}`;
}
