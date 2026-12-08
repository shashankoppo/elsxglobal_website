import { NextResponse } from 'next/server';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { createServiceClient } from '@/lib/supabase/server';

const ENTITLED_ORDER = ['paid', 'provisioning', 'active', 'completed', 'pending_provisioning'];

export async function blockIfUnpaidCreate(
  user: Identity | null,
  verb: string | undefined | null
): Promise<NextResponse | null> {
  if (!actionNeedsPurchase(verb)) return null;
  return blockUnpaidCloudCreate(user);
}

export function actionNeedsPurchase(action: string | undefined | null): boolean {
  const value = String(action || '').toLowerCase();
  return /create|deploy|provision|add_rule|add_zone/.test(value);
}

type Identity = {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
};

/** Staff bypass. Everyone else needs a paid order or a service row. */
export async function blockUnpaidCloudCreate(user: Identity | null): Promise<NextResponse | null> {
  if (!user?.id) {
    return NextResponse.json(
      { error: 'Sign in before creating a product.', checkout: '/portal/login' },
      { status: 401 }
    );
  }
  if (isStaffAdminFromAppMetadata(user)) return null;

  try {
    const admin = createServiceClient();
    const { data: orders } = await admin
      .from('hosting_orders')
      .select('id')
      .eq('user_id', user.id)
      .in('status', ENTITLED_ORDER)
      .limit(1);
    if (orders && orders.length > 0) return null;

    const { data: services } = await admin
      .from('hosting_services')
      .select('id')
      .eq('user_id', user.id)
      .limit(1);
    if (services && services.length > 0) return null;
  } catch {
    /* fail closed */
  }

  return NextResponse.json(
    {
      error: 'This is not on your account yet. Purchase a plan before creating it. Power actions on a server you already own are unchanged.',
      checkout: '/vaulthost/pricing',
    },
    { status: 402 }
  );
}
