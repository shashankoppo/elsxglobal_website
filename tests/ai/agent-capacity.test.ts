import { describe, expect, it } from 'vitest';
import {
  getCapacitySnapshot,
  resolveModelPool,
  circuitAllows,
  recordCircuitFailure,
  recordCircuitSuccess,
} from '@/lib/ai/agents/capacity';
import { mcpToOpenAiTools, mcpToolsForAgentLoop } from '@/lib/ai/agents/mcp-bridge';

describe('agent capacity + mcp bridge', () => {
  it('exposes an honest capacity snapshot', () => {
    const snap = getCapacitySnapshot();
    expect(snap.maxConcurrent).toBeGreaterThan(0);
    expect(snap.modelPool.length).toBeGreaterThan(2);
    expect(snap.note).toMatch(/Process-local/i);
  });

  it('builds a model pool with preferred first', () => {
    const pool = resolveModelPool('gemini-2.0-flash');
    expect(pool[0]).toBe('gemini-2.0-flash');
  });

  it('opens a circuit after repeated failures', () => {
    const key = `model:test-${Date.now()}`;
    expect(circuitAllows(key)).toBe(true);
    for (let i = 0; i < 8; i++) recordCircuitFailure(key);
    expect(circuitAllows(key)).toBe(false);
    recordCircuitSuccess(key);
    expect(circuitAllows(key)).toBe(true);
  });

  it('maps MCP tools to OpenAI function schemas without agent_run nesting', () => {
    const tools = mcpToolsForAgentLoop();
    expect(tools.every((t) => t.name !== 'vaulthost_agent_run')).toBe(true);
    const openai = mcpToOpenAiTools(tools);
    expect(openai.every((t) => t.type === 'function')).toBe(true);
  });
});
