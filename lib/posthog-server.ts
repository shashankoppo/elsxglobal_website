import { PostHog } from 'posthog-node';

/**
 * Server-side PostHog capture for Next.js route handlers.
 *
 * Handlers are short-lived, so the client sends immediately and each capture is
 * followed by a bounded, error-swallowing flush. A missing token never breaks
 * the app: capture becomes a no-op (with a warning outside production).
 */
function createServerClient(): PostHog | null {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  if (!token) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        'NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured'
      );
    }
    return null;
  }
  return new PostHog(token, {
    host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || undefined,
    flushAt: 1,
    flushInterval: 0,
    requestTimeout: 2000,
    fetchRetryCount: 0,
    enableExceptionAutocapture: true,
  });
}

const serverPostHog: PostHog | null = createServerClient();

/**
 * Queues one `$ai_generation` / `$ai_span` event for AI Observability. Never
 * awaited by callers: the LLM response must not wait on PostHog. Content
 * capture is on (privacy mode off) because `$ai_input` and
 * `$ai_output_choices` are passed through untouched.
 */
export function captureServerAiEvent(args: {
  distinctId?: string | null;
  event: '$ai_generation' | '$ai_span' | '$ai_trace' | '$ai_embedding';
  properties: Record<string, unknown>;
}): void {
  if (!serverPostHog) return;
  try {
    serverPostHog.captureAi({
      distinctId: args.distinctId || crypto.randomUUID(),
      event: args.event,
      properties: args.distinctId
        ? args.properties
        : { ...args.properties, $process_person_profile: false },
    });
    void serverPostHog.flush().catch(() => {});
  } catch {
    // analytics must never break the request
  }
}

/**
 * Captures one event and waits (briefly) for it to be sent. Pass the
 * authenticated user's id as distinctId; omit it for an unauthenticated action
 * to record a personless event.
 */
export async function captureServerEvent(args: {
  distinctId?: string | null;
  event: string;
  properties?: Record<string, unknown>;
}): Promise<void> {
  if (!serverPostHog) return;
  try {
    if (args.distinctId) {
      serverPostHog.capture({
        distinctId: args.distinctId,
        event: args.event,
        properties: args.properties,
      });
    } else {
      serverPostHog.capture({
        distinctId: crypto.randomUUID(),
        event: args.event,
        properties: { ...args.properties, $process_person_profile: false },
      });
    }
    await serverPostHog.flush().catch(() => {});
  } catch {
    // analytics must never break the request
  }
}
