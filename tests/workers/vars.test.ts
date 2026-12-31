import { describe, expect, it } from 'vitest';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import {
  parseWorkerEnv,
  publicWorkerEnv,
  removeWorkerEnv,
  sanitizeWorkerHostname,
  upsertWorkerEnv,
  workerEnvValues,
} from '@/lib/workers/vars';

describe('worker variables and hostnames', () => {
  it('keeps secret worker values off the public list', () => {
    const saved = upsertWorkerEnv({}, { key: 'API_TOKEN', value: 'hidden', secret: true });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(publicWorkerEnv(saved.env)).toEqual([{ key: 'API_TOKEN', secret: true, hasValue: true }]);
    expect(JSON.stringify(publicWorkerEnv(saved.env))).not.toMatch(/hidden/);
    expect(workerEnvValues(parseWorkerEnv(saved.env)).API_TOKEN).toBe('hidden');
    expect(removeWorkerEnv(saved.env, 'API_TOKEN').ok).toBe(true);
    expect(sanitizeWorkerHostname('https://api.example.com/path')).toBe('api.example.com');
    expect(sanitizeWorkerHostname('localhost')).toBeUndefined();
  });

  it('exposes routes, domains, and variables leaves on the Workers desk', () => {
    const service = catalogServiceById('workers');
    expect(service).toBeTruthy();
    expect(leavesForService(service!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'bindings',
      'triggers',
      'routes',
      'domains',
      'variables',
      'deployments',
      'metrics',
      'logs',
      'settings',
    ]);
  });
});
