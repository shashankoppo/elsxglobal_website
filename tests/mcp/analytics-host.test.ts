import { describe, expect, it } from 'vitest';
import { MCP_INGEST_HOST } from '@/lib/mcp/analytics';

describe('MCP analytics ingest', () => {
  it('targets US Cloud for PostHog project 800966', () => {
    expect(MCP_INGEST_HOST).toBe('https://us.i.posthog.com');
  });
});
