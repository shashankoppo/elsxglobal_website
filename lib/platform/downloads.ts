/**
 * Downloadable first-party packs: TypeScript SDK, OpenAPI, app modules, marketplace kits.
 * Honesty: @vaulthost/sdk is in-repo and downloadable here; it is not published on npm.
 * Go / Python / Terraform providers are not shipped.
 */

import fs from 'fs';
import path from 'path';
import { APP_REGISTRY } from '@/lib/apps/registry';
import { FIRST_PARTY_LISTINGS } from '@/lib/marketplace/catalog';
import { buildStoreZip } from '@/lib/platform/zip';

export type DownloadArtifact = {
  id: string;
  name: string;
  kind: 'sdk' | 'openapi' | 'app' | 'module';
  description: string;
  filename: string;
  href: string;
  maturity: string;
};

function readFirstExisting(candidates: string[]): string | null {
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return fs.readFileSync(candidate, 'utf8');
    } catch {
      /* try next */
    }
  }
  return null;
}

function sdkSource(): string {
  const cwd = process.cwd();
  return (
    readFirstExisting([
      path.join(cwd, 'packages', 'sdk', 'src', 'index.ts'),
      path.join(cwd, 'lib', 'sdk', 'index.ts'),
    ]) ||
    `/** VaultHost TypeScript SDK source was not on disk in this runtime.\n *  Import from the deployed app or rebuild packages/sdk. OpenAPI: GET /api/openapi */\nexport {};\n`
  );
}

function sdkReadme(): string {
  const cwd = process.cwd();
  return (
    readFirstExisting([path.join(cwd, 'packages', 'sdk', 'README.md')]) ||
    '# @vaulthost/sdk\n\nDownloadable TypeScript client. Not published on npm. Go/Python/Terraform are not shipped.\n'
  );
}

function sdkPackageJson(): string {
  const cwd = process.cwd();
  return (
    readFirstExisting([path.join(cwd, 'packages', 'sdk', 'package.json')]) ||
    JSON.stringify({ name: '@vaulthost/sdk', version: '0.2.0', private: false }, null, 2)
  );
}

export function listDownloadArtifacts(): DownloadArtifact[] {
  const apps: DownloadArtifact[] = APP_REGISTRY.map((app) => ({
    id: `app-${app.id}`,
    name: `${app.name} module pack`,
    kind: 'app',
    description: `${app.description}. Manifest, install notes, and manage links.`,
    filename: `vaulthost-app-${app.id}.zip`,
    href: `/api/downloads/app-${app.id}`,
    maturity: app.maturity,
  }));
  const modules: DownloadArtifact[] = FIRST_PARTY_LISTINGS.map((listing) => ({
    id: `module-${listing.slug}`,
    name: `${listing.name} kit`,
    kind: 'module',
    description: `${listing.tagline}. Enable the entitlement in Modules, then follow INSTALL.md.`,
    filename: `vaulthost-module-${listing.slug}.zip`,
    href: `/api/downloads/module-${listing.slug}`,
    maturity: listing.maturity,
  }));
  return [
    {
      id: 'sdk-typescript',
      name: 'VaultHost TypeScript SDK',
      kind: 'sdk',
      description:
        'In-repo @vaulthost/sdk 0.2.0 source + README. Not published on npm. Go, Python, and Terraform providers are not shipped.',
      filename: 'vaulthost-sdk-typescript.zip',
      href: '/api/downloads/sdk-typescript',
      maturity: 'ga',
    },
    {
      id: 'openapi',
      name: 'OpenAPI 3.1 contract',
      kind: 'openapi',
      description: 'Live OpenAPI JSON used by the TypeScript SDK and partner integrations.',
      filename: 'vaulthost-openapi.json',
      href: '/api/downloads/openapi',
      maturity: 'ga',
    },
    ...apps,
    ...modules,
  ];
}

async function openApiJson(): Promise<string> {
  const { GET } = await import('@/app/api/openapi/route');
  const res = await GET();
  return JSON.stringify(await res.json(), null, 2);
}

export async function buildDownloadArtifact(
  id: string
): Promise<{ filename: string; contentType: string; body: Buffer } | null> {
  if (id === 'openapi') {
    const json = await openApiJson();
    return {
      filename: 'vaulthost-openapi.json',
      contentType: 'application/json; charset=utf-8',
      body: Buffer.from(json, 'utf8'),
    };
  }

  if (id === 'sdk-typescript') {
    const zip = buildStoreZip([
      { name: 'vaulthost-sdk/README.md', data: sdkReadme() },
      { name: 'vaulthost-sdk/package.json', data: sdkPackageJson() },
      { name: 'vaulthost-sdk/src/index.ts', data: sdkSource() },
      {
        name: 'vaulthost-sdk/INSTALL.md',
        data: [
          '# Install the VaultHost TypeScript SDK',
          '',
          'This pack is the first-party TypeScript client. It is **not** published on npm.',
          'Go, Python, and Terraform providers are not shipped.',
          '',
          '1. Unzip this archive.',
          '2. Copy `src/index.ts` into your project, or compile it with your TypeScript toolchain.',
          '3. Point `baseUrl` at your VaultHost origin (production: https://www.elsxglobal.com).',
          '4. Authenticate with a portal API key. Never put the service-role key in a client.',
          '',
          'OpenAPI: GET /api/openapi',
          '',
        ].join('\n'),
      },
    ]);
    return { filename: 'vaulthost-sdk-typescript.zip', contentType: 'application/zip', body: zip };
  }

  if (id.startsWith('app-')) {
    const appId = id.slice(4);
    const app = APP_REGISTRY.find((a) => a.id === appId);
    if (!app) return null;
    const zip = buildStoreZip([
      {
        name: `${app.id}/module.json`,
        data: JSON.stringify(
          {
            id: app.id,
            name: app.name,
            description: app.description,
            category: app.category,
            maturity: app.maturity,
            dependsOn: app.dependsOn || [],
            manageHref: app.manageHref || null,
            settingsHref: app.settingsHref || null,
            apiPrefixes: app.apiPrefixes || [],
            portalNav: app.portalNav || [],
          },
          null,
          2
        ),
      },
      {
        name: `${app.id}/INSTALL.md`,
        data: [
          `# ${app.name}`,
          '',
          app.description,
          '',
          `Maturity: ${app.maturity}`,
          '',
          '## Ready path',
          `1. Staff enable the app in Admin → Platform apps (registry id \`${app.id}\`).`,
          app.manageHref ? `2. Open ${app.manageHref} in the portal.` : '2. Open Portal → Manage apps.',
          '3. Download this pack any time from /portal/downloads or /vaulthost/downloads.',
          '',
          'This pack is a first-party module kit (manifest + install notes). Enabling an app grants product access on this platform. It does not SSH-install software onto a customer VPS — that path is Portal → Queue panel stack.',
          '',
        ].join('\n'),
      },
    ]);
    return { filename: `vaulthost-app-${app.id}.zip`, contentType: 'application/zip', body: zip };
  }

  if (id.startsWith('module-')) {
    const slug = id.slice(7);
    const listing = FIRST_PARTY_LISTINGS.find((l) => l.slug === slug);
    if (!listing) return null;
    const zip = buildStoreZip([
      {
        name: `${listing.slug}/module.json`,
        data: JSON.stringify(listing, null, 2),
      },
      {
        name: `${listing.slug}/INSTALL.md`,
        data: [
          `# ${listing.name}`,
          '',
          listing.description,
          '',
          `Maturity: ${listing.maturity}`,
          listing.plan_id ? `Required plan: ${listing.plan_id}` : 'No paid plan required for the listing itself.',
          '',
          '## Ready path',
          '1. Download this kit (manifest + install notes).',
          listing.plan_id
            ? `2. Purchase plan \`${listing.plan_id}\` if the listing is paid.`
            : '2. Sign in to the portal.',
          `3. Portal → Modules → Enable **${listing.name}**. Enable grants the account entitlement.`,
          listing.homepage_url ? `4. Open ${listing.homepage_url}.` : '4. Open Portal → Manage apps.',
          '',
          'The ZIP is the install-ready kit. Enable is the account entitlement. Queue panel stack is the SSH path on a VPS you already own.',
          '',
        ].join('\n'),
      },
    ]);
    return { filename: `vaulthost-module-${listing.slug}.zip`, contentType: 'application/zip', body: zip };
  }

  return null;
}
