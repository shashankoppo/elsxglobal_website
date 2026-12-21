import { describe, expect, it } from 'vitest';
import { modelChain } from '@/lib/ai/router';

describe('multi-model chain', () => {
  it('tries the requested model first, then other providers, without duplicates', () => {
    expect(modelChain('openai', 'gpt-4o')).toEqual([
      'gpt-4o',
      'gpt-4o-mini',
      'gemini-2.0-flash',
      'claude-3-haiku',
      'grok-code-fast',
    ]);
  });

  it('does not repeat the requested model when it is already a fallback', () => {
    expect(modelChain('google', 'gemini-2.0-flash')[0]).toBe('gemini-2.0-flash');
    expect(new Set(modelChain('google', 'gemini-2.0-flash')).size).toBe(
      modelChain('google', 'gemini-2.0-flash').length
    );
  });
});
