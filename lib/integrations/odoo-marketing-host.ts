/**
 * External marketing Odoo host — invariant-protected (Wave 0.1).
 *
 * This constant documents the founder-owned external host
 * `digitalmarketing.elsxglobal.com`. Runtime Odoo client wiring remains in
 * `lib/odoo-client.ts` (NEXT_PUBLIC_ODOO_URL / site_settings). Do not change
 * this export without human owner review (see .github/CODEOWNERS).
 */
export const ODOO_MARKETING_HOST = 'digitalmarketing.elsxglobal.com' as const;

export const ODOO_MARKETING_CONFIG = {
  host: ODOO_MARKETING_HOST,
  origin: `https://${ODOO_MARKETING_HOST}`,
} as const;
