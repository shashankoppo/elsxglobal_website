/**
 * Customer service access — owner, company seat, or active org member.
 * Credentials stay with owner and operator seats. Viewers and billing seats read status only.
 */

type AccessClient = {
  from: (table: string) => any; /* PostgREST builder — TODO: generate types */
};

export type CustomerAccessRole = 'owner' | 'operator' | 'billing' | 'viewer';

export type CustomerServiceAccess = {
  allowed: boolean;
  role: CustomerAccessRole | null;
  ownerId: string;
  mayRead: boolean;
  mayOperate: boolean;
  mayCredentials: boolean;
  mayBilling: boolean;
};

const DENIED: CustomerServiceAccess = {
  allowed: false,
  role: null,
  ownerId: '',
  mayRead: false,
  mayOperate: false,
  mayCredentials: false,
  mayBilling: false,
};

function asRole(value: unknown): CustomerAccessRole | null {
  const role = String(value || '').toLowerCase();
  if (role === 'owner' || role === 'operator' || role === 'billing' || role === 'viewer') return role;
  return null;
}

function accessFor(role: CustomerAccessRole, ownerId: string): CustomerServiceAccess {
  return {
    allowed: true,
    role,
    ownerId,
    mayRead: true,
    mayOperate: role === 'owner' || role === 'operator',
    mayCredentials: role === 'owner' || role === 'operator',
    mayBilling: role === 'owner' || role === 'billing',
  };
}

export async function listCompanySeatGrants(
  supabase: AccessClient,
  callerId: string
): Promise<Array<{ ownerId: string; role: CustomerAccessRole }>> {
  const withStatus = await supabase
    .from('iam_bindings')
    .select('entity_id, role, status')
    .eq('user_id', callerId)
    .eq('entity_type', 'customer');
  const rows = withStatus.error
    ? (
        await supabase
          .from('iam_bindings')
          .select('entity_id, role')
          .eq('user_id', callerId)
          .eq('entity_type', 'customer')
      ).data
    : withStatus.data;
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => {
      const status = String(row.status || 'active').toLowerCase();
      return status === 'active';
    })
    .map((row) => {
      const role = asRole(row.role);
      const ownerId = String(row.entity_id || '');
      return role && ownerId ? { ownerId, role } : null;
    })
    .filter((row): row is { ownerId: string; role: CustomerAccessRole } => Boolean(row));
}

export async function resolveCustomerServiceAccess(
  supabase: AccessClient,
  service: Record<string, unknown>,
  callerId: string
): Promise<CustomerServiceAccess> {
  const ownerId = String(service.user_id || '');
  if (!callerId || !ownerId) return DENIED;
  if (ownerId === callerId) return accessFor('owner', ownerId);

  const grants = await listCompanySeatGrants(supabase, callerId);
  const seat = grants.find((row) => row.ownerId === ownerId);
  if (seat) return accessFor(seat.role, ownerId);

  const orgId = String(service.org_id || '');
  if (orgId) {
    const { data: membership } = await supabase
      .from('organization_members')
      .select('role, status')
      .eq('org_id', orgId)
      .eq('user_id', callerId)
      .eq('status', 'active')
      .maybeSingle();
    const role = asRole(membership?.role);
    if (role) return accessFor(role, ownerId);
  }

  return DENIED;
}

export async function listAccessibleOwnerIds(
  supabase: AccessClient,
  callerId: string
): Promise<string[]> {
  const grants = await listCompanySeatGrants(supabase, callerId);
  return Array.from(new Set([callerId, ...grants.map((row) => row.ownerId)]));
}

export async function listOperatorOwnerIds(
  supabase: AccessClient,
  callerId: string
): Promise<string[]> {
  const grants = await listCompanySeatGrants(supabase, callerId);
  return Array.from(
    new Set([
      callerId,
      ...grants.filter((row) => row.role === 'operator').map((row) => row.ownerId),
    ])
  );
}

export async function listOperatorOrgIds(
  supabase: AccessClient,
  callerId: string
): Promise<string[]> {
  const { data } = await supabase
    .from('organization_members')
    .select('org_id, role, status')
    .eq('user_id', callerId)
    .eq('status', 'active');
  return Array.from(
    new Set(
      (Array.isArray(data) ? data : [])
        .filter((row) => {
          const role = asRole(row.role);
          return Boolean(row.org_id) && (role === 'owner' || role === 'operator');
        })
        .map((row) => String(row.org_id))
    )
  );
}

export function canOperateListedDomain(
  row: { user_id?: unknown; org_id?: unknown },
  operatorOwnerIds: string[],
  operatorOrgIds: string[]
): boolean {
  if (operatorOwnerIds.includes(String(row.user_id || ''))) return true;
  const orgId = String(row.org_id || '');
  return Boolean(orgId && operatorOrgIds.includes(orgId));
}

export async function listBillingOwnerIds(
  supabase: AccessClient,
  callerId: string
): Promise<string[]> {
  const grants = await listCompanySeatGrants(supabase, callerId);
  return Array.from(
    new Set([
      callerId,
      ...grants.filter((row) => row.role === 'billing' || row.role === 'operator').map((row) => row.ownerId),
    ])
  );
}

export async function callerMayBillOwner(
  supabase: AccessClient,
  callerId: string,
  ownerId: string
): Promise<boolean> {
  if (!callerId || !ownerId) return false;
  if (callerId === ownerId) return true;
  const grants = await listCompanySeatGrants(supabase, callerId);
  return grants.some(
    (row) => row.ownerId === ownerId && (row.role === 'billing' || row.role === 'operator')
  );
}

export async function callerMayOperateSupportOwner(
  supabase: AccessClient,
  callerId: string,
  ownerId: string
): Promise<boolean> {
  if (!callerId || !ownerId) return false;
  if (callerId === ownerId) return true;
  const grants = await listCompanySeatGrants(supabase, callerId);
  return grants.some((row) => row.ownerId === ownerId && row.role === 'operator');
}
