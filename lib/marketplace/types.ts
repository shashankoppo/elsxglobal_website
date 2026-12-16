/** Marketplace / App Store domain types — modular commerce plane. */

export type ListingCategory =
  | 'integration'
  | 'panel'
  | 'security'
  | 'backup'
  | 'analytics'
  | 'ai'
  | 'devops'
  | 'commerce'
  | 'edge'
  | 'other';

export type ListingVisibility = 'public' | 'unlisted' | 'private';
export type ListingMaturity = 'ga' | 'beta' | 'alpha' | 'roadmap';
export type PricingModel = 'free' | 'paid_plan' | 'usage' | 'private_offer';
export type InstallKind = 'entitlement' | 'addon' | 'connector' | 'manual';
export type ListingStatus = 'draft' | 'in_review' | 'published' | 'rejected' | 'archived';
export type InstallStatus = 'pending' | 'active' | 'suspended' | 'uninstalled' | 'failed';
export type PublisherStatus = 'pending' | 'approved' | 'suspended' | 'rejected';

export interface MarketplaceListing {
  id: string;
  slug: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  category: ListingCategory;
  visibility: ListingVisibility;
  maturity: ListingMaturity;
  pricing_model: PricingModel;
  plan_id?: string | null;
  price_monthly_paise: number;
  icon_url?: string | null;
  homepage_url?: string | null;
  install_kind: InstallKind;
  connector_id?: string | null;
  requires_review: boolean;
  status: ListingStatus;
  publisher_id?: string | null;
  published_at?: string | null;
  metadata?: Record<string, unknown>;
}

export interface MarketplaceInstall {
  id: string;
  listing_id: string;
  user_id: string;
  org_id?: string | null;
  order_id?: string | null;
  status: InstallStatus;
  config?: Record<string, unknown>;
  installed_at: string;
}

export interface FirstPartyListingSeed {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: ListingCategory;
  maturity: ListingMaturity;
  pricing_model: PricingModel;
  plan_id?: string;
  price_monthly_paise: number;
  install_kind: InstallKind;
  connector_id?: string;
  homepage_url?: string;
}
