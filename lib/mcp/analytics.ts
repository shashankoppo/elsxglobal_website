import { PostHogMCP } from '@posthog/mcp';

/**
 * PostHog MCP analytics client for the VaultHost MCP server
 * (app/api/action-gateway/mcp/route.ts).
 *
 * Created once at module scope. A missing token never stops the server: the
 * client is simply not created and the dispatcher serves tools unmodified.
 */
function createMcpAnalytics(): PostHogMCP | null {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  if (!token) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        'NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured'
      );
    }
    return null;
  }

  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  return new PostHogMCP(token, host ? { host } : {});
}

export const mcpAnalytics: PostHogMCP | null = createMcpAnalytics();

/**
 * Sends queued MCP events. Bounded and never throws, so analytics cannot
 * stall or fail a tool call.
 */
export async function flushMcpAnalytics(): Promise<void> {
  if (!mcpAnalytics) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      mcpAnalytics.flush(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 2000);
      }),
    ]);
  } catch {
    // analytics must never break the request
  } finally {
    if (timer) clearTimeout(timer);
  }
}
