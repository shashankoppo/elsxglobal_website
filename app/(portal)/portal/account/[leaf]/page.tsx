import { redirect } from 'next/navigation';
import { CatalogDesk } from '@/components/portal/CatalogDesk';
import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { MANAGE_ACCOUNT_LEAVES } from '@/lib/portal/catalog-leaves';

const CATALOG_IDS: Record<string, string> = {
  'audit-log': 'audit-log',
  preferences: 'preferences',
};

const UNIQUE_IDS: Record<string, string> = {
  members: 'members',
  profile: 'profile',
  'access-settings': 'access-settings',
  access: 'access-settings',
};

const REDIRECTS: Record<string, string> = {
  billing: '/portal/billing',
  'billable-usage': '/portal/usage',
  'domain-registration': '/portal/domains',
  notifications: '/portal/notifications',
  configurations: '/portal/enterprise/configurations',
  'api-tokens': '/portal/account/api-tokens',
};

export default function AccountLeafPage({ params }: { params: { leaf: string } }) {
  const target = REDIRECTS[params.leaf];
  if (target) redirect(target);

  if (params.leaf === 'tagged-resources') redirect('/portal/account/tagged-resources');

  const catalogId = CATALOG_IDS[params.leaf];
  if (catalogId) return <CatalogDesk id={catalogId} leaf="overview" />;

  const uniqueId = UNIQUE_IDS[params.leaf];
  if (uniqueId) return <UniqueDeskLeaf deskId={uniqueId} leaf="overview" />;

  const leaf = MANAGE_ACCOUNT_LEAVES.find((item) => item.id === params.leaf);
  if (!leaf) return <ConsoleEmpty title="Unknown account page" hint="That Manage Account leaf is not on this portal." />;

  return (
    <ConsoleEmpty
      title={`${leaf.label} is not bound on this account leaf`}
      hint="Empty stays empty until that desk writes a record."
    />
  );
}
