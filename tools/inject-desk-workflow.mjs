import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

const FILE_DESK = [
  ['app/(portal)/portal/cloud/workers/page.tsx', 'workers'],
  ['app/(portal)/portal/cloud/pages/page.tsx', 'pages'],
  ['app/(portal)/portal/cloud/queues/page.tsx', 'queues'],
  ['app/(portal)/portal/cloud/containers/page.tsx', 'containers'],
  ['app/(portal)/portal/cloud/ai/page.tsx', 'ai-gateway'],
  ['app/(portal)/portal/cloud/storage/page.tsx', 'object-storage'],
  ['app/(portal)/portal/cloud/kv/page.tsx', 'kv'],
  ['app/(portal)/portal/cloud/database/page.tsx', 'managed-sql'],
  ['app/(portal)/portal/cloud/dns/page.tsx', 'dns'],
  ['app/(portal)/portal/cloud/tunnels/page.tsx', 'tunnels'],
  ['app/(portal)/portal/cloud/waf/page.tsx', 'waf'],
  ['app/(portal)/portal/cloud/cdn/page.tsx', 'cache'],
  ['app/(portal)/portal/domains/page.tsx', 'domain-list'],
  ['app/(portal)/portal/domains/domain-leaves.tsx', 'domain-list'],
  ['app/(portal)/portal/domains/zone-dns-leaf.tsx', 'dns'],
  ['app/(portal)/portal/email/email-desk.tsx', 'email-routing'],
  ['app/(portal)/portal/dashboard/page.tsx', 'overview'],
  ['app/(portal)/portal/console/page.tsx', 'console'],
  ['app/(portal)/portal/service/page.tsx', 'services'],
  ['app/(portal)/portal/recent/recent-desk.tsx', 'recent'],
  ['app/(portal)/portal/hub/observability/observability-desk.tsx', 'obs-overview'],
  ['app/(portal)/portal/analytics/page.tsx', 'analytics'],
  ['app/(portal)/portal/notifications/page.tsx', 'alerts'],
  ['app/(portal)/portal/usage/page.tsx', 'usage'],
  ['app/(portal)/portal/billing/page.tsx', 'usage'],
  ['app/(portal)/portal/invoice/page.tsx', 'usage'],
  ['app/(portal)/portal/invoice/[id]/page.tsx', 'usage'],
  ['app/(portal)/portal/quotes/page.tsx', 'usage'],
  ['app/(portal)/portal/credit-notes/page.tsx', 'usage'],
  ['app/(portal)/portal/retainers/page.tsx', 'usage'],
  ['app/(portal)/portal/licenses/page.tsx', 'usage'],
  ['app/(portal)/portal/connectors/connectors-desk.tsx', 'connectors'],
  ['app/(portal)/portal/profile/page.tsx', 'profile'],
  ['app/(portal)/portal/marketplace/page.tsx', 'integration-apps'],
  ['app/(portal)/portal/organization/page.tsx', 'members'],
  ['components/zerotrust/ZeroTrustDesk.tsx', 'zt-overview'],
  ['components/portal/EnterpriseDesk.tsx', 'ent-config'],
];

function insertAfterBanner(src) {
  const start = src.indexOf('<ProviderStatusBanner');
  if (start < 0) return src;
  const selfClose = src.indexOf('/>', start);
  if (selfClose < 0) return src;
  const insertAt = selfClose + 2;
  if (src.slice(insertAt, insertAt + 80).includes('<DeskWorkflow')) return src;
  return `${src.slice(0, insertAt)}\n      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />${src.slice(insertAt)}`;
}

let changed = 0;
for (const [rel, deskId] of FILE_DESK) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) {
    console.log('missing', rel);
    continue;
  }
  let src = fs.readFileSync(file, 'utf8');
  if (!src.includes('ProviderStatusBanner')) {
    console.log('no-banner', rel);
    continue;
  }
  if (!src.includes("from '@/components/portal/DeskWorkflow'")) {
    src = src.replace(
      /from '@\/components\/portal\/ProviderStatusBanner';?/,
      (match) => `${match}\nimport { DeskWorkflow } from '@/components/portal/DeskWorkflow';`,
    );
  }
  if (!src.includes('DESK_WORKFLOW_ID')) {
    src = src.replace(
      /('use client';\r?\n)/,
      `$1\nconst DESK_WORKFLOW_ID = '${deskId}';\n`,
    );
    if (!src.includes('DESK_WORKFLOW_ID')) {
      src = `const DESK_WORKFLOW_ID = '${deskId}';\n${src}`;
    }
  }
  const next = insertAfterBanner(src);
  if (next !== fs.readFileSync(file, 'utf8')) {
    fs.writeFileSync(file, next);
    changed += 1;
    console.log('updated', rel);
  }
}
console.log('changed', changed);
