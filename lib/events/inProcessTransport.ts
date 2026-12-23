import {
  assertDomainEventEnvelope,
  type DomainEventEnvelope,
  type EventTransport,
} from '@vaulthost/contracts';

type Handler = (event: DomainEventEnvelope) => void | Promise<void>;

/** In-process EventTransport. Durable fan-out still belongs on the outbox. */
export class InProcessEventTransport implements EventTransport {
  private readonly handlers = new Map<string, Set<Handler>>();

  subscribe(type: string, handler: Handler): () => void {
    const set = this.handlers.get(type) ?? new Set<Handler>();
    set.add(handler);
    this.handlers.set(type, set);
    return () => {
      set.delete(handler);
    };
  }

  async publish(event: DomainEventEnvelope): Promise<void> {
    const envelope = assertDomainEventEnvelope(event);
    const typed = this.handlers.get(envelope.type);
    const star = this.handlers.get('*');
    const targets = [...(typed ?? []), ...(star ?? [])];
    for (const handler of targets) {
      await handler(envelope);
    }
  }
}
