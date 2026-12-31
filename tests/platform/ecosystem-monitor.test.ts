import { describe, expect, it } from 'vitest';
import { classifyHttpProbe } from '@/lib/health/ecosystem';
import { resolveAuthHealthBase } from '@/lib/health/snapshot';

describe('ecosystem monitors', () => {
  it('treats auth-gated desk routes as alive', () => {
    expect(classifyHttpProbe(401, [401, 403]).status).toBe('operational');
    expect(classifyHttpProbe(404, [401, 403]).status).toBe('outage');
    expect(classifyHttpProbe(500, [401, 403]).status).toBe('outage');
    expect(classifyHttpProbe(null, [401, 403]).status).toBe('outage');
  });

  it('points local health at the published auth gateway', () => {
    const previousGoture = process.env.GOTRUE_URL;
    const previousPublic = process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.GOTRUE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    expect(resolveAuthHealthBase()).toBe('http://127.0.0.1:54321/auth/v1');
    if (previousGoture === undefined) delete process.env.GOTRUE_URL;
    else process.env.GOTRUE_URL = previousGoture;
    if (previousPublic === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousPublic;
  });
});
