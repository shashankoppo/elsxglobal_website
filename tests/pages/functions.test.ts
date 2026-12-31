import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PAGES_FUNCTION_SCRIPT,
  pagesEnvValues,
  parsePagesEnv,
  parsePagesFunctions,
  publicPagesEnv,
  removePagesEnv,
  removePagesFunction,
  sanitizePagesFunctionName,
  upsertPagesEnv,
  upsertPagesFunction,
} from '@/lib/pages/functions';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { catalogServiceById } from '@/lib/portal/service-catalog';

describe('pages functions inventory', () => {
  it('stores named functions and keeps secret env values off the public list', () => {
    expect(sanitizePagesFunctionName('Hello API')).toBe('hello-api');
    const saved = upsertPagesFunction([], { name: 'hello', script: DEFAULT_PAGES_FUNCTION_SCRIPT });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.saved.route).toBe('/functions/hello');
    expect(parsePagesFunctions(saved.functions)).toHaveLength(1);
    expect(removePagesFunction(saved.functions, 'hello').ok).toBe(true);

    const env = upsertPagesEnv({}, { key: 'API_TOKEN', value: 'secret-value', secret: true });
    expect(env.ok).toBe(true);
    if (!env.ok) return;
    expect(publicPagesEnv(env.env)).toEqual([{ key: 'API_TOKEN', secret: true, hasValue: true }]);
    expect(JSON.stringify(publicPagesEnv(env.env))).not.toMatch(/secret-value/);
    expect(pagesEnvValues(parsePagesEnv(env.env)).API_TOKEN).toBe('secret-value');
    expect(removePagesEnv(env.env, 'API_TOKEN').ok).toBe(true);
  });

  it('exposes Pages functions and environment leaves on the desk', () => {
    const service = catalogServiceById('pages');
    expect(service).toBeTruthy();
    const leaves = leavesForService(service!);
    expect(leaves.map((leaf) => leaf.id)).toEqual([
      'overview',
      'deployments',
      'functions',
      'environment',
      'domains',
      'settings',
    ]);
    expect(leaves.find((leaf) => leaf.id === 'functions')?.href).toBe('/portal/cloud/pages/functions');
  });
});
