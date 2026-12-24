/**
 * Pure license evaluation — expiry, grace, suspension, feature flags.
 * No I/O. Callers persist and meter separately.
 */

import type { LicenseStatus, LicenseTier } from '@vaulthost/contracts';
import { licenseHasFeature, resellerPanelTier, type LicenseFeature } from './tiers';
import { productLicenseTier } from './products';

export const LICENSE_GRACE_DAYS = 7;

export interface LicenseRecord {
  id?: string;
  productId: string;
  holderType: string;
  holderId: string;
  tier: LicenseTier | string;
  status: string;
  issuedAt?: string | null;
  expiresAt: string | null;
  graceUntil?: string | null;
  seats?: number;
  featureFlags?: Record<string, boolean> | null;
  whiteLabelEnabled?: boolean;
  whiteLabelDomain?: string | null;
  hidePlatformBrand?: boolean;
}

export interface LicenseEvaluation {
  allowed: boolean;
  status: LicenseStatus;
  reason: 'ok' | 'missing' | 'suspended' | 'revoked' | 'expired' | 'grace';
  expiresAt: string | null;
  graceUntil: string | null;
  tier: string;
  features: Record<string, boolean>;
  whiteLabel: {
    enabled: boolean;
    customDomain: string | null;
    hidePlatformBrand: boolean;
  };
}

function parseTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function addDaysIso(from: Date, days: number): string {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function evaluateLicense(
  license: LicenseRecord | null | undefined,
  now: Date = new Date()
): LicenseEvaluation {
  const emptyWhite = { enabled: false, customDomain: null, hidePlatformBrand: false };
  if (!license) {
    return {
      allowed: false,
      status: 'expired',
      reason: 'missing',
      expiresAt: null,
      graceUntil: null,
      tier: 'starter',
      features: {},
      whiteLabel: emptyWhite,
    };
  }

  const tierDef =
    license.productId === 'reseller_panel'
      ? resellerPanelTier(license.tier)
      : productLicenseTier(license.productId, String(license.tier || 'starter'));
  const features = { ...tierDef.features, ...(license.featureFlags || {}) };
  const whiteLabel = {
    enabled: Boolean(license.whiteLabelEnabled ?? features.white_label),
    customDomain: license.whiteLabelDomain || null,
    hidePlatformBrand: Boolean(license.hidePlatformBrand ?? features.hide_platform_brand),
  };

  if (license.status === 'revoked') {
    return {
      allowed: false,
      status: 'revoked',
      reason: 'revoked',
      expiresAt: license.expiresAt,
      graceUntil: license.graceUntil ?? null,
      tier: String(license.tier || 'starter'),
      features,
      whiteLabel,
    };
  }
  if (license.status === 'suspended') {
    return {
      allowed: false,
      status: 'suspended',
      reason: 'suspended',
      expiresAt: license.expiresAt,
      graceUntil: license.graceUntil ?? null,
      tier: String(license.tier || 'starter'),
      features,
      whiteLabel,
    };
  }

  const nowMs = now.getTime();
  const expiresMs = parseTime(license.expiresAt);
  const graceMs =
    parseTime(license.graceUntil) ??
    (expiresMs != null ? expiresMs + LICENSE_GRACE_DAYS * 24 * 60 * 60 * 1000 : null);

  if (expiresMs != null && nowMs > expiresMs) {
    if (graceMs != null && nowMs <= graceMs) {
      return {
        allowed: true,
        status: 'grace',
        reason: 'grace',
        expiresAt: license.expiresAt,
        graceUntil: license.graceUntil ?? (graceMs ? new Date(graceMs).toISOString() : null),
        tier: String(license.tier || 'starter'),
        features,
        whiteLabel,
      };
    }
    return {
      allowed: false,
      status: 'expired',
      reason: 'expired',
      expiresAt: license.expiresAt,
      graceUntil: license.graceUntil ?? (graceMs ? new Date(graceMs).toISOString() : null),
      tier: String(license.tier || 'starter'),
      features,
      whiteLabel,
    };
  }

  return {
    allowed: true,
    status: 'active',
    reason: 'ok',
    expiresAt: license.expiresAt,
    graceUntil: license.graceUntil ?? (graceMs ? new Date(graceMs).toISOString() : null),
    tier: String(license.tier || 'starter'),
    features,
    whiteLabel,
  };
}

export function licenseAllowsFeature(
  evaluation: LicenseEvaluation,
  feature: LicenseFeature
): boolean {
  return evaluation.allowed && licenseHasFeature(evaluation.features, feature);
}
