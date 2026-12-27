import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

describe('middleware Edge safety', () => {
  it('does not import Node-only ALS/crypto modules', () => {
    const src = fs.readFileSync(path.join(ROOT, 'middleware.ts'), 'utf8');
    expect(src).not.toMatch(/async_hooks/);
    expect(src).not.toMatch(/@\/lib\/core\/correlation['"]/);
    expect(src).not.toMatch(/@\/lib\/tenancy\/signedContext/);
    expect(src).not.toMatch(/inboundHeaders\.delete\('x-vh-tenant-context'\)/);
    expect(src).toMatch(/@\/lib\/core\/correlation-edge/);
  });

  it('correlation-edge has no Node imports', () => {
    const src = fs.readFileSync(path.join(ROOT, 'lib/core/correlation-edge.ts'), 'utf8');
    expect(src).not.toMatch(/async_hooks/);
    expect(src).not.toMatch(/from ['"]crypto['"]/);
    expect(src).not.toMatch(/from ['"]node:/);
  });

  it('preserves query strings on portal login redirects so invite tokens survive', () => {
    const src = fs.readFileSync(path.join(ROOT, 'middleware.ts'), 'utf8');
    expect(src).toMatch(/loginReturnPath/);
    expect(src).toMatch(/request\.nextUrl\.search/);
  });
});
