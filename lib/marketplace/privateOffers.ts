/**
 * Private offers — contracts that bind a listing (optional) to sales_quotes pricing.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { createSalesQuote, quoteCheckoutHref } from '@/lib/billing/salesQuotes';

export async function createPrivateOffer(
  admin: SupabaseClient,
  input: {
    listingId?: string | null;
    planId: string;
    billingCycle?: string;
    amountPaise: number;
    buyerUserId?: string | null;
    buyerOrgId?: string | null;
    validUntil?: string | null;
    terms?: string | null;
    createdBy?: string | null;
    leadId?: string | null;
    notes?: string | null;
  }
): Promise<{
  offer: Record<string, unknown>;
  quote: Record<string, unknown>;
  checkoutHref: string;
}> {
  const quote = await createSalesQuote(admin, {
    planId: input.planId,
    billingCycle: (input.billingCycle as 'monthly' | 'annual') || 'monthly',
    amountPaise: input.amountPaise,
    userId: input.buyerUserId || null,
    leadId: input.leadId || null,
    notes: input.notes || input.terms || 'Marketplace private offer',
    status: 'sent',
    createdBy: input.createdBy || null,
  });

  const { data: offer, error } = await admin
    .from('marketplace_private_offers')
    .insert({
      listing_id: input.listingId || null,
      quote_id: quote.id,
      buyer_user_id: input.buyerUserId || null,
      buyer_org_id: input.buyerOrgId || null,
      amount_paise: input.amountPaise,
      currency: 'INR',
      status: 'sent',
      valid_until: input.validUntil || quote.valid_until || null,
      terms: input.terms || null,
      created_by: input.createdBy || null,
    })
    .select('*')
    .single();

  if (error || !offer) {
    throw new Error(error?.message || 'Failed to create private offer');
  }

  return {
    offer: offer as Record<string, unknown>,
    quote: quote as unknown as Record<string, unknown>,
    checkoutHref: quoteCheckoutHref(quote),
  };
}

export async function listPrivateOffers(admin: SupabaseClient, limit = 50) {
  const { data } = await admin
    .from('marketplace_private_offers')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  return data || [];
}
