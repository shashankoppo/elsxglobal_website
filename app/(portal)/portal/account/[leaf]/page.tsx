import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AccessSettingsConsole } from '@/components/portal/desks/access-settingsConsole';
import { AuditLogConsole } from '@/components/portal/desks/audit-logConsole';
import { MembersConsole } from '@/components/portal/desks/membersConsole';
import { PreferencesConsole } from '@/components/portal/desks/preferencesConsole';
import { ProfileConsole } from '@/components/portal/desks/profileConsole';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { MANAGE_ACCOUNT_LEAVES } from '@/lib/portal/catalog-leaves';

const REDIRECTS: Record<string, string> = {
  billing: '/portal/billing',
  'billable-usage': '/portal/usage',
  'domain-registration': '/portal/domains',
  notifications: '/portal/notifications',
  configurations: '/portal/enterprise/configurations',
  'api-tokens': '/portal/account/api-tokens',
};

function AccountLeafShell({ deskId, children }: { deskId: string; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId={deskId} leaf="overview" />
      {children}
    </div>
  );
}

export default function AccountLeafPage({ params }: { params: { leaf: string } }) {
  const target = REDIRECTS[params.leaf];
  if (target) redirect(target);

  if (params.leaf === 'tagged-resources') redirect('/portal/account/tagged-resources');
  if (params.leaf === 'audit-log') {
    return (
      <AccountLeafShell deskId="audit-log">
        <AuditLogConsole leaf="overview" />
      </AccountLeafShell>
    );
  }
  if (params.leaf === 'preferences') {
    return (
      <AccountLeafShell deskId="preferences">
        <PreferencesConsole leaf="overview" />
      </AccountLeafShell>
    );
  }
  if (params.leaf === 'members') {
    return (
      <AccountLeafShell deskId="members">
        <MembersConsole leaf="overview" />
      </AccountLeafShell>
    );
  }
  if (params.leaf === 'profile') {
    return (
      <AccountLeafShell deskId="profile">
        <ProfileConsole leaf="overview" />
      </AccountLeafShell>
    );
  }
  if (params.leaf === 'access-settings' || params.leaf === 'access') {
    return (
      <AccountLeafShell deskId="access-settings">
        <AccessSettingsConsole leaf="overview" />
      </AccountLeafShell>
    );
  }

  const leaf = MANAGE_ACCOUNT_LEAVES.find((item) => item.id === params.leaf);
  if (!leaf) return <ConsoleEmpty title="Unknown account page" hint="That Manage Account leaf is not on this portal." />;

  return (
    <ConsoleEmpty
      title={`${leaf.label} is not bound on this account leaf`}
      hint="Empty stays empty until that desk writes a record."
    />
  );
}
