import { CONTACT } from '@/lib/contact';

export type TrustBadge = {
  id: string;
  name: string;
  logo_url: string;
  verify_url: string;
  verified: boolean;
  display: boolean;
};

export type SiteSettingsRow = {
  id?: number;
  org_name?: string | null;
  tagline?: string | null;
  support_email?: string | null;
  support_phone?: string | null;
  trust_badges?: unknown;
  new_customer_purchases_open?: boolean | null;
  updated_at?: string | null;
};

export type PublicSiteSettings = {
  org_name: string;
  tagline: string;
  trust_badges: TrustBadge[];
  new_customer_purchases_open: boolean;
  public_contact: {
    email: string;
    phone: string;
  };
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function normalizeTrustBadges(raw: unknown): TrustBadge[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const name = text(row.name) || 'Badge';
      return {
        id: text(row.id) || `badge-${idx + 1}`,
        name,
        logo_url: text(row.logo_url),
        verify_url: text(row.verify_url),
        verified: Boolean(row.verified),
        display: Boolean(row.display),
      };
    })
    .filter((badge) => badge.name);
}

export const NAMESILO_BADGE: TrustBadge = {
  id: 'namesilo-reseller',
  name: 'NameSilo Authorized Reseller',
  logo_url: '',
  verify_url: 'https://www.namesilo.com',
  verified: true,
  display: true,
};

const RETIRED_BADGE_IDS = new Set(['meta-partner', 'godaddy-reseller', 'aws-partner', 'microsoft-partner', 'google-cloud']);
const RETIRED_BADGE_NAMES = /^(meta business partner|godaddy authorized reseller|aws partner network|microsoft cloud partner|google cloud partner)$/i;

function isRetiredBadge(badge: TrustBadge): boolean {
  return RETIRED_BADGE_IDS.has(badge.id) || RETIRED_BADGE_NAMES.test(badge.name);
}

export function publicTrustBadges(raw: unknown): TrustBadge[] {
  const all = normalizeTrustBadges(raw);
  const shown = all.filter((badge) => badge.verified && badge.display && !isRetiredBadge(badge));
  if (all.some(isRetiredBadge) && !all.some((badge) => badge.id === NAMESILO_BADGE.id)) {
    return [NAMESILO_BADGE, ...shown];
  }
  return shown;
}

export function sanitizeSiteSettingsForSave(incoming: unknown): { row: SiteSettingsRow; error?: string } {
  const src = incoming && typeof incoming === 'object' ? (incoming as Record<string, unknown>) : {};
  const orgName = text(src.org_name);
  const tagline = text(src.tagline);
  const supportEmail = text(src.support_email);
  const supportPhone = text(src.support_phone);
  if (supportEmail && !EMAIL_RE.test(supportEmail)) {
    return { row: {}, error: 'Support email must be a valid address' };
  }
  if (orgName.length > 120) return { row: {}, error: 'Organization name is too long' };
  if (tagline.length > 180) return { row: {}, error: 'Tagline is too long' };
  const badges = normalizeTrustBadges(src.trust_badges);
  for (const badge of badges) {
    if (badge.logo_url && !/^https?:\/\//i.test(badge.logo_url) && !badge.logo_url.startsWith('/')) {
      return { row: {}, error: `Badge "${badge.name}" logo URL must be http(s) or a site path` };
    }
    if (badge.verify_url && !/^https?:\/\//i.test(badge.verify_url)) {
      return { row: {}, error: `Badge "${badge.name}" verification URL must start with http(s)` };
    }
  }
  return {
    row: {
      org_name: orgName || CONTACT.company.legal,
      tagline,
      support_email: supportEmail,
      support_phone: supportPhone,
      trust_badges: badges,
      new_customer_purchases_open: src.new_customer_purchases_open !== false,
    },
  };
}

export function toPublicSiteSettings(row: SiteSettingsRow | null): PublicSiteSettings {
  return {
    org_name: text(row?.org_name) || CONTACT.company.brand,
    tagline: text(row?.tagline),
    trust_badges: publicTrustBadges(row?.trust_badges),
    new_customer_purchases_open: row?.new_customer_purchases_open !== false,
    public_contact: {
      email: CONTACT.email.support,
      phone: CONTACT.phone.primary,
    },
  };
}
