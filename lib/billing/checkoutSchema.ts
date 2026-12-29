import { z } from 'zod';

export const checkoutSchema = z.object({
  planId: z.string().min(1, 'planId is required'),
  planName: z.string().min(1, 'planName is required'),
  planTier: z.string().optional().default('cloud'),
  billingCycle: z.enum(['pay_as_you_go', 'payg', 'monthly', 'semi_annual', 'annual']).default('monthly'),
  /** Prepaid months when billingCycle is monthly (1–5). Ignored for 6/12/PAYG. */
  termMonths: z.coerce.number().int().min(1).max(5).optional().default(1),
  /** Domain registration or renewal years. Ignored for other SKUs. */
  termYears: z.coerce.number().int().min(1).max(10).optional().default(1),
  domain: z.string()
    .regex(/^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/, 'Invalid domain name format')
    .optional()
    .or(z.literal('')),
  os: z.string().optional(),
  one_click_app: z.string().max(80).optional().or(z.literal('')),
  panel: z.string().optional(),
  location: z.string().optional(),
  hostname: z.string().max(120).optional().or(z.literal('')),
  ssh_public_key: z.string().max(4096).optional().or(z.literal('')),
  coupon_code: z.string().max(64).optional().nullable(),
  // Books stay INR. Tax profile follows the buyer billing country.
  include_gst: z.boolean().optional().default(true),
  billing_country: z
    .string()
    .length(2)
    .regex(/^[A-Za-z]{2}$/)
    .optional()
    .default('IN'),
  billing_region: z.string().max(8).optional().nullable().or(z.literal('')),
  tax_profile: z.string().max(32).optional().nullable(),
  buyer_gstin: z.string().max(20).optional().nullable().or(z.literal('')),
  use_credits: z.boolean().optional().default(false),
  custom_vcpu: z.number().optional(),
  custom_ram: z.number().optional(),
  custom_storage: z.number().optional(),
  addons: z.array(z.string()).optional().default([]),
  /** Optional agency org — must be a billable membership for the buyer. */
  org_id: z.string().uuid().optional().nullable(),
  /** When set, payment extends this server instead of creating another one. */
  renewal_service_id: z.string().uuid().optional().nullable(),
  /** Saved domain transfer request being paid for. */
  domain_transfer_id: z.string().uuid().optional().nullable(),
  /** Customer referral code (VH-XXXXXXXX). */
  referral_code: z.string().max(32).optional().nullable().or(z.literal('')),
  /** Required when the plan registry marks the SKU as beta or alpha. */
  betaAcknowledged: z.boolean().optional().default(false),
  /** Public storefront slug from /r/[slug] — server resolves reseller_id. */
  reseller_slug: z.string().max(48).optional().nullable().or(z.literal('')),
  /** Staff quote id from /vaulthost/checkout?quote= — server locks plan and total. */
  quote_id: z.string().uuid().optional().nullable().or(z.literal('')),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
