import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  mapAdminPagesDeployment,
  mapAdminPagesProject,
  pagesInventoryEmptyCopy,
  previewHrefForProject,
  projectMatchesQuery,
  staffGitRemote,
  staffPagesBackendCopy,
  storedHostnameNote,
  stripPagesSecrets,
  summarizePagesProjects,
} from '@/lib/admin/pagesDesk';

const ROOT = process.cwd();
const idleProbe = { configured: false, reachable: false, loopback: false };

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin pages desk', () => {
  it('maps stored inventory without inventing a preview host', () => {
    const project = mapAdminPagesProject(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        tenant_id: '22222222-2222-4222-8222-222222222222',
        name: 'storefront',
        git_repo: 'https://github.com/acme/storefront.git',
        branch: 'main',
        build_command: 'npm run build',
        output_dir: '.next',
        domain: null,
        status: 'idle',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      idleProbe,
      'owner@example.com',
    );
    expect(project.ownerEmail).toBe('owner@example.com');
    expect(project.gitRepo).toBe('https://github.com/acme/storefront');
    expect(project.previewUrl).toBeNull();
    expect(previewHrefForProject(project)).toBeNull();
    expect(project.hostnameNote).toMatch(/does not invent a preview URL/);
    expect(JSON.stringify(project)).not.toMatch(/pages\.dev|vercel\.app|netlify\.app/i);
  });

  it('exposes a stored hostname only when catalog data exists', () => {
    const project = mapAdminPagesProject(
      { id: 'p1', name: 'shop', domain: 'shop.example.com', status: 'live' },
      idleProbe,
      '',
    );
    expect(project.domainPublished).toBe(true);
    expect(previewHrefForProject(project)).toBe('https://shop.example.com');
    expect(storedHostnameNote(false, null)).toMatch(/does not invent a preview URL/);
  });

  it('searches across owner email, tenant, git remote, and branch', () => {
    const project = mapAdminPagesProject(
      {
        id: 'abcd',
        name: 'docs',
        tenant_id: 'tenant-9',
        git_repo: 'https://gitlab.com/acme/docs',
        branch: 'release/1.2',
        status: 'idle',
      },
      idleProbe,
      'buyer@example.com',
    );
    expect(projectMatchesQuery(project, 'buyer@')).toBe(true);
    expect(projectMatchesQuery(project, 'tenant-9')).toBe(true);
    expect(projectMatchesQuery(project, 'gitlab.com/acme/docs')).toBe(true);
    expect(projectMatchesQuery(project, 'release/1.2')).toBe(true);
    expect(projectMatchesQuery(project, 'missing')).toBe(false);
  });

  it('strips credential-like fields and git URL userinfo', () => {
    expect(staffGitRemote('https://user:secret@github.com/acme/storefront.git')).toBe(
      'https://github.com/acme/storefront',
    );
    const cleaned = stripPagesSecrets({
      name: 'storefront',
      coolify_project_id: 'abc',
      api_key: 'tok',
      tenant_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'storefront', tenant_id: 'u1' });
  });

  it('keeps empty inventory distinct from a failed load', () => {
    expect(pagesInventoryEmptyCopy(false)).toMatchObject({
      title: 'No Pages projects',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(pagesInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(pagesInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizePagesProjects([])).toMatchObject({ projects: 0, withStoredHostname: 0 });
  });

  it('reports builder probe honesty and stored deployment labels', () => {
    const absent = staffPagesBackendCopy(idleProbe);
    expect(absent.fleet).toBe(false);
    expect(absent.detail).toMatch(/no preview URL is issued/);
    const deployment = mapAdminPagesDeployment(
      { id: 'd1', project_id: 'p1', status: 'queued', created_at: '2026-12-02' },
      idleProbe,
    );
    expect(deployment.statusLabel).toMatch(/no builder is attached/);
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/pages/page.tsx');
    const desk = read('app/admin/components/pages-desk.tsx');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-pages-inventory/);
    expect(adminRoute).toMatch(/PAGES_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/Pages inventory could not be loaded/);
    expect(adminPage).toMatch(/PagesDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-pages-inventory/);
    expect(desk).toMatch(/pagesInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/pages\.dev|Play\/Pause|Record deploy/);
    expect(canPerformAdminAction('ops_admin', 'list-pages-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-pages-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-pages-inventory')).toBe(false);
  });
});
