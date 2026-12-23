import { InProcessEventTransport } from '@/lib/events/inProcessTransport';

declare global {
  // eslint-disable-next-line no-var
  var __vaulthost_event_transport: InProcessEventTransport | undefined;
}

export function getEventTransport(): InProcessEventTransport {
  if (!globalThis.__vaulthost_event_transport) {
    globalThis.__vaulthost_event_transport = new InProcessEventTransport();
  }
  return globalThis.__vaulthost_event_transport;
}
