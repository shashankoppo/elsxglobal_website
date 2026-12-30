/** Optional Umami forwarder. First-party Postgres ingest remains the fallback store. */

import { envUrl } from '@/lib/oss/probe';

export function umamiConfig(): { url: string; websiteId: string } | null {
  const url = envUrl('UMAMI_URL');
  const websiteId = String(process.env.UMAMI_WEBSITE_ID || '').trim();
  if (!url || !websiteId) return null;
  return { url, websiteId };
}

export async function forwardEventsToUmami(
  events: Array<{ event_name?: string; path?: string; referrer?: string; visitor_id?: string }>,
): Promise<boolean> {
  const config = umamiConfig();
  if (!config) return false;
  try {
    for (const event of events) {
      const res = await fetch(`${config.url}/api/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'event',
          payload: {
            website: config.websiteId,
            hostname: undefined,
            url: event.path || '/',
            referrer: event.referrer || '',
            name: event.event_name || 'pageview',
            id: event.visitor_id || undefined,
          },
        }),
        signal: AbortSignal.timeout(2000),
      });
      if (!res.ok) return false;
    }
    return true;
  } catch {
    return false;
  }
}
