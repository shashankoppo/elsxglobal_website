import { z } from 'zod';

/**
 * TenantContext — portable contract for request-scoped tenancy (W1.2).
 * Privilege fields must originate from verified JWT app_metadata only.
 */
export const TenantContextSchema = z.object({
  userId: z.string().uuid(),
  tenantId: z.string().min(1),
  role: z.string().nullable(),
  /** ISO timestamp when context was established from verified auth */
  establishedAt: z.string().datetime(),
  /** Source of truth for tenantId — must be app_metadata (never user_metadata) */
  tenantSource: z.literal('app_metadata'),
});

export type TenantContext = z.infer<typeof TenantContextSchema>;

export function assertTenantContext(value: unknown): TenantContext {
  return TenantContextSchema.parse(value);
}
