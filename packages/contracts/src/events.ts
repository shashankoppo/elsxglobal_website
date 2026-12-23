import { randomUUID } from 'crypto';
import { z } from 'zod';

/**
 * Domain event envelope — PR-E contracts surface for outbox / audit correlation.
 */
export const DomainEventEnvelopeSchema = z.object({
  id: z.string().uuid(),
  type: z.string().min(1).max(200),
  tenantId: z.string().min(1).max(128),
  occurredAt: z.string().datetime(),
  correlationId: z.string().min(1).max(128).optional(),
  causationId: z.string().min(1).max(128).optional(),
  payload: z.record(z.unknown()),
  schemaVersion: z.number().int().positive().default(1),
});

export type DomainEventEnvelope = z.infer<typeof DomainEventEnvelopeSchema>;

/** Publish/subscribe surface for DomainEventEnvelope. Durable delivery uses the outbox. */
export interface EventTransport {
  publish(event: DomainEventEnvelope): Promise<void>;
}

export function assertDomainEventEnvelope(input: unknown): DomainEventEnvelope {
  return DomainEventEnvelopeSchema.parse(input);
}

export function createDomainEvent(input: {
  type: string;
  tenantId: string;
  payload: Record<string, unknown>;
  correlationId?: string;
  causationId?: string;
  id?: string;
  occurredAt?: string;
}): DomainEventEnvelope {
  return assertDomainEventEnvelope({
    id: input.id ?? randomUUID(),
    type: input.type,
    tenantId: input.tenantId,
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    correlationId: input.correlationId,
    causationId: input.causationId,
    payload: input.payload,
    schemaVersion: 1,
  });
}
