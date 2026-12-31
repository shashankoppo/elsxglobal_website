/**
 * Renewal dunning — create Razorpay payment links for upcoming renewals.
 * Does not auto-charge saved cards; customer pays via short URL.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveRazorpayCredentials } from '@/lib/billing/paymentSettings';
import { inrToPaise } from '@/lib/billing/paymentAmount';
import { CONTACT } from '@/lib/contact';

type LinkResult = {
  created: number;
  sent: number;
  skipped: number;
  failed: number;
  links: Array<{ serviceId: string; shortUrl: string | null }>;
};

async function loadRazorpayCreds(admin: SupabaseClient): Promise<{ keyId: string; keySecret: string } | null> {
  const { data: row } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
  const creds = resolveRazorpayCredentials(row || null);
  if (!creds.enabled || !creds.keyId || !creds.keySecret) return null;
  return { keyId: creds.keyId, keySecret: creds.keySecret };
}

async function createRazorpayPaymentLink(input: {
  keyId: string;
  keySecret: string;
  amountPaise: number;
  description: string;
  customerEmail?: string | null;
  referenceId: string;
  callbackUrl: string;
  notes?: Record<string, string>;
}): Promise<{ id: string; short_url: string } | null> {
  const auth = Buffer.from(`${input.keyId}:${input.keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.max(100, Math.round(input.amountPaise)),
      currency: 'INR',
      accept_partial: false,
      description: input.description.slice(0, 200),
      reference_id: input.referenceId.slice(0, 40),
      reminder_enable: true,
      notify: { email: true, sms: false },
      customer: input.customerEmail ? { email: input.customerEmail } : undefined,
      callback_url: input.callbackUrl,
      callback_method: 'get',
      notes: input.notes || undefined,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.warn('[renewalPaymentLinks] razorpay', res.status, text.slice(0, 200));
    return null;
  }
  const json = (await res.json()) as { id?: string; short_url?: string };
  if (!json.id || !json.short_url) return null;
  return { id: json.id, short_url: json.short_url };
}

/**
 * For services renewing in ≤3 days with a pending renewal invoice, mint a payment link
 * and store it on renewal_payment_links (idempotent per service+reminder_day).
 */
export async function createRenewalPaymentLinks(
  admin: SupabaseClient,
  opts?: { maxDays?: number; limit?: number }
): Promise<LinkResult> {
  const result: LinkResult = { created: 0, sent: 0, skipped: 0, failed: 0, links: [] };
  const creds = await loadRazorpayCreds(admin);
  if (!creds) {
    result.skipped += 1;
    return result;
  }

  const maxDays = opts?.maxDays ?? 3;
  const limit = Math.min(opts?.limit ?? 50, 100);
  const horizon = new Date();
  horizon.setUTCDate(horizon.getUTCDate() + maxDays);

  const { data: invoices } = await admin
    .from('hosting_invoices')
    .select('id, user_id, subscription_id, total, status, due_date')
    .in('status', ['pending', 'draft', 'unpaid', 'overdue'])
    .not('subscription_id', 'is', null)
    .lte('due_date', horizon.toISOString())
    .limit(limit);

  if (!invoices?.length) return result;

  const site =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') || CONTACT.website.main;

  for (const inv of invoices) {
    const { data: sub } = await admin
      .from('hosting_subscriptions')
      .select('id, service_id, user_id, plan_name, amount')
      .eq('id', inv.subscription_id)
      .maybeSingle();
    if (!sub?.service_id || !sub.user_id) {
      result.skipped += 1;
      continue;
    }

    const reminderDay = 3;
    const { data: existing } = await admin
      .from('renewal_payment_links')
      .select('id, short_url')
      .eq('service_id', sub.service_id)
      .eq('reminder_day', reminderDay)
      .in('status', ['created', 'sent'])
      .maybeSingle();
    if (existing?.short_url) {
      result.skipped += 1;
      result.links.push({ serviceId: String(sub.service_id), shortUrl: existing.short_url });
      continue;
    }

    // hosting_invoices.total and hosting_subscriptions.amount are INR rupees.
    const totalRupees = Number(inv.total) || Number(sub.amount) || 0;
    const amountPaise = inrToPaise(totalRupees);
    if (amountPaise < 100) {
      result.skipped += 1;
      continue;
    }

    const { data: authUser } = await admin.auth.admin.getUserById(String(sub.user_id));
    const email = authUser?.user?.email || null;

    const { collectPendingInvoice } = await import('@/lib/billing/collectInvoice');
    const collected = await collectPendingInvoice(admin, {
      id: String(inv.id),
      user_id: String(sub.user_id),
      total: totalRupees,
      user_email: email,
    });
    if (collected.collected) {
      result.created += 1;
      continue;
    }
    if (collected.method === 'payment_link' && collected.shortUrl) {
      const { persistCollectionLink, findOpenCollectionLink } = await import('@/lib/billing/collectionLinks');
      const already = await findOpenCollectionLink(admin, {
        serviceId: String(sub.service_id),
        reminderDay,
      });
      if (!already) {
        const open = await findOpenCollectionLink(admin, { invoiceId: String(inv.id) });
        if (open?.razorpay_payment_link_id) {
          await persistCollectionLink(admin, {
            userId: String(sub.user_id),
            serviceId: String(sub.service_id),
            invoiceId: String(inv.id),
            reminderDay,
            amountPaise,
            razorpayPaymentLinkId: String(open.razorpay_payment_link_id),
            shortUrl: collected.shortUrl,
            referenceId: String(open.reference_id || inv.id).slice(0, 40),
            kind: 'renewal',
            status: email ? 'sent' : 'created',
          });
        }
      }
      result.created += 1;
      result.links.push({ serviceId: String(sub.service_id), shortUrl: collected.shortUrl });
      if (email) {
        const { emitMailEvent } = await import('@/lib/mail');
        void emitMailEvent('renewal_reminder', {
          to: email,
          serviceId: String(sub.service_id),
          planName: String(sub.plan_name || 'VaultHost'),
          daysLeft: reminderDay,
          href: collected.shortUrl,
        });
        result.sent += 1;
      }
      continue;
    }

    const referenceId = `ren-${String(sub.service_id).replace(/-/g, '').slice(0, 12)}`;
    const link = await createRazorpayPaymentLink({
      keyId: creds.keyId,
      keySecret: creds.keySecret,
      amountPaise,
      description: `Renewal: ${sub.plan_name || 'VaultHost'}`,
      customerEmail: email,
      referenceId,
      callbackUrl: `${site}/portal/billing/return?renewal=paid`,
      notes: {
        kind: 'renewal',
        service_id: String(sub.service_id),
        invoice_id: String(inv.id),
        reference_id: referenceId,
      },
    });

    if (!link) {
      result.failed += 1;
      continue;
    }

    const { error } = await admin.from('renewal_payment_links').insert({
      service_id: sub.service_id,
      user_id: sub.user_id,
      invoice_id: inv.id,
      reminder_day: reminderDay,
      amount_paise: amountPaise,
      razorpay_payment_link_id: link.id,
      short_url: link.short_url,
      reference_id: referenceId,
      status: 'created',
    });

    if (error) {
      result.failed += 1;
      continue;
    }

    result.created += 1;
    result.links.push({ serviceId: String(sub.service_id), shortUrl: link.short_url });

    if (email) {
      const { emitMailEvent } = await import('@/lib/mail');
      void emitMailEvent('renewal_reminder', {
        to: email,
        serviceId: String(sub.service_id),
        planName: String(sub.plan_name || 'VaultHost'),
        daysLeft: reminderDay,
        href: link.short_url,
      });
      await admin
        .from('renewal_payment_links')
        .update({ status: 'sent' })
        .eq('razorpay_payment_link_id', link.id);
      result.sent += 1;
    }
  }

  return result;
}
