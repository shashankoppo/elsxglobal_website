import fs from 'fs';
import path from 'path';

function layoutSrc(url) {
  return `import type { Metadata } from 'next';
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page';

export const metadata: Metadata = metadataForServicePath('${url}');

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceSeo path="${url}" />
      {children}
    </>
  );
}
`;
}

function writeLayout(dir, url) {
  if (!fs.existsSync(dir)) {
    console.log('missing dir', dir);
    return;
  }
  const layout = path.join(dir, 'layout.tsx');
  fs.writeFileSync(layout, layoutSrc(url));
  console.log('wrote', layout);
}

const vaulthost = [
  'vps',
  'shared',
  'cloud',
  'dedicated',
  'wordpress',
  'workers',
  'dns',
  'storage',
  'tunnel',
  'ai-gateway',
  'data-centers',
  'status',
  'partner-api',
  'addons',
  'migration',
  'ai-ops',
  'ai-pipelines',
  'analytics',
  'bot-management',
  'ci-cd',
  'compare',
  'containers',
  'database',
  'ddos',
  'domains',
  'downloads',
  'edge',
  'email',
  'email-routing',
  'images',
  'inference',
  'kb',
  'kv',
  'load-balancer',
  'managed-databases',
  'managed-supabase',
  'monitoring',
  'pages',
  'queues',
  'security',
  'serverless',
  'ssl',
  'stream',
  'vaultanalytics',
  'vaultautomation',
  'vaultchat',
  'vaultgit',
  'vectorize',
  'website-builder',
  'zero-trust',
];

const vaulthostRoot = path.join('app', '(vaulthost)', 'vaulthost');
for (const d of vaulthost) {
  writeLayout(path.join(vaulthostRoot, d), `/vaulthost/${d}`);
}

const enterprise = [
  ['services', 'custom-software', 'mobile-apps'],
  ['services', 'custom-software', 'saas-architecture'],
  ['services', 'ai-ml', 'predictive-analytics'],
  ['services', 'ai-ml', 'generative-ai'],
  ['services', 'ai-ml', 'computer-vision'],
  ['services', 'cloud-devops', 'kubernetes'],
  ['services', 'cloud-devops', 'migration'],
  ['services', 'cloud-devops', 'cybersecurity'],
  ['services', 'erp-crm', 'sap-integration'],
  ['services', 'erp-crm', 'salesforce'],
  ['services', 'digital-transformation', 'consulting'],
  ['services', 'digital-transformation', 'legacy-modernization'],
];

for (const parts of enterprise) {
  writeLayout(path.join('app', '(marketing)', ...parts), `/${parts.join('/')}`);
}

for (const d of ['api', 'developer', 'partner', 'customer', 'ai-agent', 'admin']) {
  writeLayout(path.join('app', '(marketing)', 'docs', d), `/docs/${d}`);
}
