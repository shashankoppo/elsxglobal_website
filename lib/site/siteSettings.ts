import { pgGetSingleRow } from '@/lib/db/pgFallback';
import type { SiteSettingsRow } from '@/lib/site/siteSettingsPublic';

export type {
  TrustBadge,
  SiteSettingsRow,
  PublicSiteSettings,
} from '@/lib/site/siteSettingsPublic';
export {
  normalizeTrustBadges,
  publicTrustBadges,
  sanitizeSiteSettingsForSave,
  toPublicSiteSettings,
} from '@/lib/site/siteSettingsPublic';

export async function loadSiteSettingsRow(): Promise<SiteSettingsRow | null> {
  try {
    const row = await pgGetSingleRow('site_settings', 1);
    return (row as SiteSettingsRow) || null;
  } catch {
    return null;
  }
}
