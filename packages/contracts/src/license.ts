import { z } from 'zod';

/** Portable license contract — every sellable module uses this shape. */
export const LicenseTierSchema = z.enum(['starter', 'standard', 'pro', 'business', 'enterprise']);
export type LicenseTier = z.infer<typeof LicenseTierSchema>;

export const LicenseStatusSchema = z.enum(['active', 'grace', 'expired', 'suspended', 'revoked']);
export type LicenseStatus = z.infer<typeof LicenseStatusSchema>;

export const LicenseHolderTypeSchema = z.enum(['user', 'org', 'reseller', 'dedicated']);
export type LicenseHolderType = z.infer<typeof LicenseHolderTypeSchema>;

export const ModuleLicenseSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  holderType: LicenseHolderTypeSchema,
  holderId: z.string().min(1),
  tier: LicenseTierSchema,
  status: LicenseStatusSchema,
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  graceUntil: z.string().datetime().nullable(),
  seats: z.number().int().nonnegative(),
  featureFlags: z.record(z.boolean()),
  whiteLabel: z.object({
    enabled: z.boolean(),
    customDomain: z.string().nullable(),
    hidePlatformBrand: z.boolean(),
  }),
  meterProduct: z.string().min(1),
});

export type ModuleLicense = z.infer<typeof ModuleLicenseSchema>;

export function assertModuleLicense(value: unknown): ModuleLicense {
  return ModuleLicenseSchema.parse(value);
}
