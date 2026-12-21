import { describe, expect, it } from 'vitest';
import {
  isLikelyChatModel,
  publicOfflineAssistantReply,
  sanitizePublicInferenceError,
} from '@/lib/ai/agents/model-pool';

describe('model-pool public safety', () => {
  it('filters non-chat model ids', () => {
    expect(isLikelyChatModel('xai/grok-code-fast')).toBe(true);
    expect(isLikelyChatModel('xai/grok-imagine-video')).toBe(false);
    expect(isLikelyChatModel('text-embedding-3-small')).toBe(false);
    expect(isLikelyChatModel('grok-voice-latest')).toBe(false);
  });

  it('never echoes LiteLLM internals to users', () => {
    const raw =
      'LiteLLM chat error: {"error":{"message":"litellm.BadRequestError: You passed in model=mistral-7b. There are no healthy deployments"}}';
    expect(sanitizePublicInferenceError(raw)).toBe('Inference unavailable.');
    expect(publicOfflineAssistantReply()).not.toMatch(/Capacity|litellm|mistral|circuit/i);
    expect(publicOfflineAssistantReply({ isAdmin: true })).toMatch(/Provisioning/);
  });
});
