import { describe, expect, it } from 'vitest';
import {
  WRITE_PATH_INVENTORY,
  assertWritePathDocumented,
  listDirectInsertWritePaths,
} from '@/lib/action-gateway/write-path-policy';

describe('AG write-path policy', () => {
  it('documents ticket/lead/memory as Tier-1 direct_insert until migrated', () => {
    const direct = listDirectInsertWritePaths();
    expect(direct.map((d) => d.action).sort()).toEqual([
      'marketing.create_lead',
      'memory.upsert_fact',
      'support.create_ticket',
    ]);
    for (const d of direct) {
      expect(d.tier).toBe(1);
    }
  });

  it('lists AI gateway paths as already on action_gateway', () => {
    expect(assertWritePathDocumented('ai_gateway.chat')).toBe(true);
    const chat = WRITE_PATH_INVENTORY.find((e) => e.action === 'ai_gateway.chat');
    expect(chat?.currentPath).toBe('action_gateway');
  });
});
