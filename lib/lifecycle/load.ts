import { type LifecycleFacts } from '@/lib/lifecycle/journeys';

type Db = { from: (table: string) => any /* PostgREST builder is untyped */ };

const PRIOR = ['paid', 'provisioning', 'active', 'completed', 'pending_provisioning'];

export async function loadLifecycleFacts(
  db: Db,
  userId: string,
  staffRole: string | null
): Promise<LifecycleFacts> {
  const [settings, orders, services, tickets, reseller, partners, events] = await Promise.all([
    db.from('site_settings').select('new_customer_purchases_open').eq('id', 1).maybeSingle(),
    db.from('hosting_orders').select('status').eq('user_id', userId).order('created_at', { ascending: false }).limit(8),
    db.from('hosting_services').select('status').eq('user_id', userId).limit(30),
    db.from('support_tickets').select('status').eq('user_id', userId).limit(50),
    db.from('resellers').select('status').eq('user_id', userId).maybeSingle(),
    db.from('partner_applications').select('status, program').eq('user_id', userId).order('created_at', { ascending: false }).limit(10),
    db.from('account_lifecycle_events').select('journey, stage').eq('user_id', userId).order('created_at', { ascending: false }).limit(40),
  ]);

  const orderRows = (orders.data || []) as Array<{ status?: string }>;
  const ticketRows = (tickets.data || []) as Array<{ status?: string }>;
  const partnerRows = ((partners.data || []) as Array<{ status?: string; program?: string }>).filter(
    (row) => row.program === 'infra' || row.program === 'delivery'
  );
  const purchasesOpen = settings.data?.new_customer_purchases_open !== false;

  return {
    purchasesOpen,
    hasPriorPurchase: orderRows.some((row) => PRIOR.includes(String(row.status || '').toLowerCase())),
    latestOrderStatus: orderRows[0]?.status || null,
    serviceStatuses: ((services.data || []) as Array<{ status?: string }>).map((row) => String(row.status || '')),
    openTickets: ticketRows.filter((row) => String(row.status || '').toLowerCase() === 'open').length,
    inProgressTickets: ticketRows.filter((row) => ['in_progress', 'in progress'].includes(String(row.status || '').toLowerCase())).length,
    resellerStatus: reseller.data?.status || null,
    partnerStatus: partnerRows[0]?.status || null,
    staffRole,
    events: ((events.data || []) as Array<{ journey?: string; stage?: string }>).map((row) => ({
      journey: String(row.journey || ''),
      stage: String(row.stage || ''),
    })),
  };
}
