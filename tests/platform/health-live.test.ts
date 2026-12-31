import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('health liveness vs readiness', () => {
  it('keeps /api/health/live as process liveness and /api/health as dependency readiness', () => {
    const live = read('app/api/health/live/route.ts');
    const ready = read('app/api/health/route.ts');
    expect(live).toMatch(/status: 'alive'/);
    expect(live).not.toMatch(/collectHealthSnapshot/);
    expect(ready).toMatch(/collectHealthSnapshot/);
    expect(ready).toMatch(/hasValidAdminSecret/);
    expect(ready).toMatch(/payloadLeaksInternal/);
    expect(live).toMatch(/Cache-Control/);
  });

  it('does not mark the public registrar row healthy from saved keys alone', () => {
    const status = read('lib/health/status.ts');
    expect(status).toMatch(/probeRegistrar/);
    expect(status).toMatch(/authenticated/);
  });
});
