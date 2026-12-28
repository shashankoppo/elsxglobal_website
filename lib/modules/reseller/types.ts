/**
 * Reseller office domain types — dedicated module boundary for the signed-in console.
 * Amounts stay in paise. Settlement currency is INR.
 */

import type { LedgerAccountType, LedgerEntryType } from './ledger';
import type { ResellerCatalogItem } from './catalog';
import type { ResellerApiKeyRow } from './keys';
import type { ResellerBrandKit } from './brand';

export type { ResellerBrandKit };

export type ResellerStatus = 'pending' | 'active' | 'suspended' | 'inactive' | string;

export type ResellerSettlementMode = 'commission_payout' | 'wholesale_invoice' | string;

export interface ResellerAccount {
  id: string;
  user_id: string;
  company_name: string;
  margin_percent: number;
  credit_limit_paise: number;
  credit_used_paise: number;
  commission_payable_paise: number;
  balance_paise: number;
  status: ResellerStatus;
  jurisdiction?: string | null;
  gst_number?: string | null;
  tax_id?: string | null;
  settlement_mode: ResellerSettlementMode;
  allow_commission_offset: boolean;
  brand_logo_url?: string | null;
  brand_support_email?: string | null;
  brand_primary_color?: string | null;
  brand_tagline?: string | null;
  brand_website_url?: string | null;
  storefront_slug?: string | null;
  license?: {
    allowed: boolean;
    status: string;
    reason: string;
    expires_at: string | null;
    grace_until: string | null;
    tier: string;
    features: Record<string, boolean>;
    white_label: {
      enabled: boolean;
      custom_domain: string | null;
      hide_platform_brand: boolean;
    };
  } | null;
}

export interface ResellerCustomerLink {
  id: string;
  customer_user_id: string;
  organization_id?: string | null;
  email?: string | null;
  created_at: string;
}

export interface ResellerOrderRow {
  id: string;
  user_id: string;
  plan_id?: string | null;
  plan_name: string | null;
  status: string;
  total: number;
  currency?: string | null;
  reseller_id?: string | null;
  billing_cycle?: string | null;
  domain?: string | null;
  user_email?: string | null;
  created_at: string;
}

export interface ResellerServiceRow {
  id: string;
  user_id?: string;
  order_id?: string | null;
  plan_name: string | null;
  status: string;
  hostname: string | null;
  domain?: string | null;
  location: string | null;
  reseller_id?: string | null;
  renewal_date: string | null;
  created_at?: string;
}

export interface ResellerLedgerRow {
  id: string;
  account_type: LedgerAccountType | string;
  entry_type: LedgerEntryType | string;
  amount_paise: number;
  reference_type: string | null;
  reference_id: string | null;
  idempotency_key?: string;
  created_at: string;
}

export interface ResellerPayoutRow {
  id: string;
  amount_paise: number;
  gross_paise?: number;
  tds_paise?: number;
  gst_paise?: number;
  net_paid_paise?: number;
  reseller_invoice_no?: string | null;
  bank_utr?: string | null;
  status?: string | null;
  note: string | null;
  created_at: string;
}

export interface ResellerInviteRow {
  id: string;
  email: string;
  expires_at: string;
  accepted_user_id: string | null;
  created_at?: string;
}

export interface ResellerStorefrontRef {
  slug: string | null;
  href: string | null;
  officeHref: string;
}

export interface ResellerWebhookEndpointRow {
  id: string;
  url: string;
  description: string | null;
  secret_prefix: string;
  events: string[];
  is_active: boolean;
  created_at: string;
}

export interface ResellerWebhookDeliveryRow {
  id: string;
  endpoint_id: string;
  event_type: string;
  response_status: number | null;
  success: boolean;
  created_at: string;
}

export interface ResellerCatalogView {
  margin_percent: number;
  note: string;
  plans: ResellerCatalogItem[];
}

export interface ResellerKpis {
  linkedCustomers: number;
  ordersTotal: number;
  ordersPendingPayment: number;
  ordersAttributedPaid: number;
  servicesActive: number;
  attributedRevenuePaise: number;
  estimatedCommissionPaise: number;
  commissionPayablePaise: number;
  creditUtilizationPct: number;
  activeApiKeys: number;
  payoutsRecorded: number;
}

export interface ResellerCommercePresentation {
  settlementCurrency: 'INR';
  settlementRail: 'Razorpay';
  jurisdiction: string;
  taxIdentityLabel: string;
  taxIdentity: string | null;
  taxIdentityMissing: boolean;
  indiaGst: boolean;
  /** Office snapshot does not quote a buyer GST rate. Order tax follows the buyer country profile. */
  gstRate: number;
  invoiceNote: string;
  limits: string[];
}

export interface ResellerConsoleSnapshot {
  reseller: ResellerAccount | null;
  customers: ResellerCustomerLink[];
  orders: ResellerOrderRow[];
  services: ResellerServiceRow[];
  ledger: ResellerLedgerRow[];
  payouts: ResellerPayoutRow[];
  invites: ResellerInviteRow[];
  apiKeys: ResellerApiKeyRow[];
  catalog: ResellerCatalogView | null;
  kpis?: ResellerKpis;
  brand?: ResellerBrandKit;
  storefront?: ResellerStorefrontRef;
  site?: {
    config: import('./site').ResellerSiteConfig;
    domain: import('./domain-desk').ResellerDomainDesk;
  };
  webhooks?: {
    endpoints: ResellerWebhookEndpointRow[];
    deliveries: ResellerWebhookDeliveryRow[];
    events: string[];
  };
  audit: Array<Record<string, unknown>>;
  commerce?: ResellerCommercePresentation;
  connectors?: {
    note: string;
    catalogPath: string;
  };
  keysAllowed?: boolean;
  blocked?: boolean;
}

export type ResellerConsoleGate =
  | 'loading'
  | 'unauthorized'
  | 'error'
  | 'not_reseller'
  | 'blocked'
  | 'ready';

export type ResellerConsoleTab =
  | 'overview'
  | 'customers'
  | 'orders'
  | 'services'
  | 'catalog'
  | 'storefront'
  | 'website'
  | 'ledger'
  | 'keys'
  | 'brand'
  | 'webhooks'
  | 'modules'
  | 'downloads'
  | 'sync'
  | 'audit'
  | 'docs';
