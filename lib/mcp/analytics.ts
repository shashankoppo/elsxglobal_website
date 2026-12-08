import { PostHogMCP } from '@posthog/mcp';

/** US Cloud ingestion for PostHog project 800966 (https://us.posthog.com). */
export const MCP_INGEST_HOST = 'https://us.i.posthog.com';

const SERVER_BUILD = 'vaulthost-mcp';

let client: PostHogMCP | null | undefined;

/**
 * Analytics client for the custom JSON-RPC dispatcher in
 * app/api/action-gateway/mcp/route.ts. That route is not an MCP SDK
 * McpServer, so instrument() does not apply.
 *
 * Returns null when POSTHOG_PROJECT_TOKEN is unset. The token is the
 * project API key; it is never written into source.
 */
export function mcpAnalytics(): PostHogMCP | null {
  if (client !== undefined) return client;
  const token = process.env.POSTHOG_PROJECT_TOKEN?.trim();
  if (!token) {
    client = null;
    return null;
  }
  client = new PostHogMCP(token, {
    host: MCP_INGEST_HOST,
    serverBuild: SERVER_BUILD,
  });
  return client;
}

/** posthog-node batches events. Each Next.js invocation must flush before returning. */
export async function flushMcpAnalytics(): Promise<void> {
  const analytics = mcpAnalytics();
  if (!analytics) return;
  try {
    await analytics.flush();
  } catch {
    // A failed analytics flush must not fail the MCP response.
  }
}
