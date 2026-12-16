/** Odoo-class platform app module manifests. */

export type AppMaturity = 'ga' | 'beta' | 'roadmap';

export type AppCategory =
  | 'commerce'
  | 'cloud'
  | 'channel'
  | 'collaboration'
  | 'security'
  | 'ops'
  | 'growth'
  | 'privacy';

export interface AppNavItem {
  href: string;
  label: string;
  /** Portal persona: customer | partner | reseller | investor */
  persona?: 'customer' | 'partner' | 'reseller' | 'investor' | 'all';
}

export interface PlatformAppDefinition {
  id: string;
  name: string;
  description: string;
  category: AppCategory;
  maturity: AppMaturity;
  /** Default enabled on fresh deploy */
  defaultEnabled: boolean;
  dependsOn?: string[];
  portalNav?: AppNavItem[];
  adminNav?: AppNavItem[];
  apiPrefixes?: string[];
  planCategories?: string[];
  ossProviders?: string[];
  manageHref?: string;
  settingsHref?: string;
}

export interface PlatformAppState extends PlatformAppDefinition {
  enabled: boolean;
}
