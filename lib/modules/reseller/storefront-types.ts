/**
 * Public reseller storefront types — catalog desk only.
 * Amounts stay in paise. Checkout stays on VaultHost. Settlement stays INR.
 */

export type PublicStorefrontGate =
  | 'invalid'
  | 'unknown'
  | 'blocked'
  | 'empty'
  | 'ready'
  | 'unavailable';

export type PublicStorefrontPlan = {
  id: string;
  name: string;
  category: string;
  price_monthly_paise: number;
  price_annual_paise: number | null;
  short_description: string;
  features: string[];
  maturity: string;
  checkout_href: string;
  is_popular?: boolean;
};

export type PublicStorefront = {
  slug: string;
  company_name: string;
  brand_logo_url: string | null;
  brand_support_email: string | null;
  brand_primary_color: string | null;
  brand_tagline: string | null;
  brand_website_url: string | null;
  catalog: PublicStorefrontPlan[];
  site?: import('./site').ResellerSiteConfig;
  custom_domain?: string | null;
  hide_platform_brand?: boolean;
};

export type PublicStorefrontRow = {
  storefront_slug: string | null;
  company_name: string;
  brand_logo_url: string | null;
  brand_support_email: string | null;
  brand_primary_color: string | null;
  brand_tagline: string | null;
  brand_website_url: string | null;
  status: string;
  license_allowed?: boolean | null;
  site_config?: unknown;
  custom_domain?: string | null;
  domain_status?: string | null;
  hide_platform_brand?: boolean | null;
};

export type PublicStorefrontLookup = {
  gate: PublicStorefrontGate;
  slug: string;
  storefront: PublicStorefront | null;
};

export const STOREFRONT_VAULTHOST_CHECKOUT = '/vaulthost/checkout/';
