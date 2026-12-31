import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { activeDeskLeafId } from '@/lib/portal/desk-leaf-nav';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

const REMAINING = [
  'durable-objects',
  'workflows',
  'browser-run',
  'sandboxes',
  'workers-ai',
  'ai-search',
  'vectorize',
  'agents',
  'pipelines',
  'artifacts',
  'hyperdrive',
  'images',
  'stream',
  'custom-hostnames',
  'snippets',
  'lists',
  'ip-lists',
  'shared-rules',
  'templates',
  'webhooks',
  'log-export',
  'audit-log',
  'preferences',
] as const;

const CONSOLE_FILE: Record<(typeof REMAINING)[number], string> = {
  'durable-objects': 'components/portal/desks/durable-objectsConsole.tsx',
  workflows: 'components/portal/desks/workflowsConsole.tsx',
  'browser-run': 'components/portal/desks/browser-runConsole.tsx',
  sandboxes: 'components/portal/desks/sandboxesConsole.tsx',
  'workers-ai': 'components/portal/desks/workers-aiConsole.tsx',
  'ai-search': 'components/portal/desks/ai-searchConsole.tsx',
  vectorize: 'components/portal/desks/vectorizeConsole.tsx',
  agents: 'components/portal/desks/agentsConsole.tsx',
  pipelines: 'components/portal/desks/pipelinesConsole.tsx',
  artifacts: 'components/portal/desks/artifactsConsole.tsx',
  hyperdrive: 'components/portal/desks/hyperdriveConsole.tsx',
  images: 'components/portal/desks/imagesConsole.tsx',
  stream: 'components/portal/desks/streamConsole.tsx',
  'custom-hostnames': 'components/portal/desks/custom-hostnamesConsole.tsx',
  snippets: 'components/portal/desks/snippetsConsole.tsx',
  lists: 'components/portal/desks/listsConsole.tsx',
  'ip-lists': 'components/portal/desks/ip-listsConsole.tsx',
  'shared-rules': 'components/portal/desks/shared-rulesConsole.tsx',
  templates: 'components/portal/desks/templatesConsole.tsx',
  webhooks: 'components/portal/desks/webhooksConsole.tsx',
  'log-export': 'components/portal/desks/log-exportConsole.tsx',
  'audit-log': 'components/portal/desks/audit-logConsole.tsx',
  preferences: 'components/portal/desks/preferencesConsole.tsx',
};

describe('remaining catalog desk leaves', () => {
  it('keeps remaining desks on in-place leaf hrefs', () => {
    for (const id of REMAINING) {
      const service = catalogServiceById(id);
      expect(service, id).toBeTruthy();
      const leaves = leavesForService(service!);
      expect(leaves[0]?.href).toBe(service!.href);
      for (const leaf of leaves.slice(1)) {
        expect(leaf.href).toBe(`${service!.href}/${leaf.id}`);
        expect(activeDeskLeafId(leaf.href, leaves, null)).toBe(leaf.id);
      }
    }
  });

  it('binds remaining desks to product consoles instead of generic inventory collapse', () => {
    const host = read('components/portal/CatalogDeskHost.tsx');
    for (const id of REMAINING) {
      expect(host.includes(`'${id}':`) || host.includes(`${id}:`)).toBe(true);
      const source = read(CONSOLE_FILE[id]);
      expect(source.includes('ConsoleTabs') || source.includes('CatalogRecordDesk')).toBe(true);
      expect(source).not.toMatch(/No dedicated adapter is attached for this desk/);
      expect(source).not.toMatch(/Cloudflare|AWS|GCP|S3-compatible/i);
    }
  });

  it('gives remaining desks product-specific leaf ids', () => {
    expect(leavesForService(catalogServiceById('images')!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'library',
      'variants',
      'transforms',
      'events',
      'settings',
    ]);
    expect(leavesForService(catalogServiceById('stream')!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'videos',
      'uploads',
      'playback',
      'events',
      'settings',
    ]);
    expect(leavesForService(catalogServiceById('pipelines')!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'pipelines',
      'sources',
      'sinks',
      'runs',
      'settings',
    ]);
    expect(leavesForService(catalogServiceById('snippets')!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'snippets',
      'body',
      'events',
      'settings',
    ]);
    expect(leavesForService(catalogServiceById('custom-hostnames')!).map((leaf) => leaf.id)).toEqual([
      'overview',
      'hostnames',
      'certificates',
      'events',
      'settings',
    ]);
  });

  it('gives reusability and settings desks leaf-specific editors', () => {
    expect(read(CONSOLE_FILE.snippets)).toMatch(/Snippet body/);
    expect(read(CONSOLE_FILE.lists)).toMatch(/List items/);
    expect(read(CONSOLE_FILE['ip-lists'])).toMatch(/IP entries/);
    expect(read(CONSOLE_FILE['shared-rules'])).toMatch(/Ruleset body/);
    expect(read(CONSOLE_FILE.templates)).toMatch(/Template body/);
    expect(read(CONSOLE_FILE['log-export'])).toMatch(/Export target/);
    expect(read(CONSOLE_FILE.preferences)).toMatch(/Preference values/);
    expect(read(CONSOLE_FILE.webhooks)).toMatch(/Test delivery/);
    expect(read(CONSOLE_FILE.webhooks)).toMatch(/Delivery events/);
    expect(read(CONSOLE_FILE['audit-log'])).toMatch(/read-only/i);
    expect(read(CONSOLE_FILE['custom-hostnames'])).toMatch(/Save settings/);
    expect(read(CONSOLE_FILE.images)).toMatch(/library/);
    expect(read(CONSOLE_FILE.stream)).toMatch(/playback/);
    expect(read(CONSOLE_FILE.pipelines)).toMatch(/sources/);
    expect(read('components/portal/desks/catalogRecordDesk.tsx')).toMatch(/isRecordLeaf/);
    expect(read('components/portal/desks/catalogRecordDesk.tsx')).toMatch(/LeafErrorPanel/);
    expect(read('components/portal/desks/catalogRecordDesk.tsx')).toMatch(/LeafLoadingPanel/);
    expect(read('components/portal/desks/catalogRecordDesk.tsx')).toMatch(/Refreshing/);
  });

  it('keeps specialized remaining desks on product leaves with recoverable chrome', () => {
    expect(read(CONSOLE_FILE['durable-objects'])).toMatch(/leaf === 'objects'/);
    expect(read(CONSOLE_FILE['durable-objects'])).toMatch(/leaf === 'alarms'/);
    expect(read(CONSOLE_FILE.workflows)).toMatch(/Run steps/);
    expect(read(CONSOLE_FILE['browser-run'])).toMatch(/Browser runtime is not available/);
    expect(read(CONSOLE_FILE.sandboxes)).toMatch(/Sandbox runtime: not available/);
    expect(read(CONSOLE_FILE['workers-ai'])).toMatch(/activeLeaf === 'playground'/);
    expect(read(CONSOLE_FILE['ai-search'])).toMatch(/activeLeaf === 'query'/);
    expect(read(CONSOLE_FILE.vectorize)).toMatch(/Search neighbors/);
    expect(read(CONSOLE_FILE.agents)).toMatch(/activeLeaf === 'sessions'/);
    expect(read(CONSOLE_FILE.pipelines)).toMatch(/Run copy/);
    expect(read(CONSOLE_FILE.artifacts)).toMatch(/Store bytes/);
    expect(read(CONSOLE_FILE.hyperdrive)).toMatch(/Save and probe origin/);
    expect(read(CONSOLE_FILE.hyperdrive)).toMatch(/SQL execution unavailable/);
    expect(read(CONSOLE_FILE.images)).toMatch(/Store variant/);
    expect(read(CONSOLE_FILE.images)).toMatch(/Save binding/);
    expect(read(CONSOLE_FILE.images)).toMatch(/Record trigger/);
    expect(read(CONSOLE_FILE.stream)).toMatch(/Upload media/);
    for (const id of [
      'durable-objects',
      'workflows',
      'browser-run',
      'sandboxes',
      'workers-ai',
      'ai-search',
      'vectorize',
      'agents',
      'pipelines',
      'artifacts',
      'hyperdrive',
      'images',
      'stream',
    ] as const) {
      expect(read(CONSOLE_FILE[id])).toMatch(/LeafErrorPanel/);
      expect(read(CONSOLE_FILE[id])).toMatch(/LeafLoadingPanel/);
    }
  });
});
