import { describe, expect, it } from 'vitest';
import {
  WRITE_PATH_INVENTORY,
  assertWritePathDocumented,
  listDirectInsertWritePaths,
} from '@/lib/action-gateway/write-path-policy';

describe('AG write-path policy', () => {
  it('documents ticket/lead/memory as Tier-1 Action Gateway writes', () => {
    expect(listDirectInsertWritePaths()).toEqual([]);
    for (const action of ['marketing.create_lead', 'memory.upsert_fact', 'support.create_ticket']) {
      const row = WRITE_PATH_INVENTORY.find((e) => e.action === action);
      expect(row?.tier).toBe(1);
      expect(row?.currentPath).toBe('action_gateway');
    }
  });

  it('lists AI gateway paths as already on action_gateway', () => {
    expect(assertWritePathDocumented('ai_gateway.chat')).toBe(true);
    const chat = WRITE_PATH_INVENTORY.find((e) => e.action === 'ai_gateway.chat');
    expect(chat?.currentPath).toBe('action_gateway');
  });
});
