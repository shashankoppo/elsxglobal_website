/**
 * Multi-provider attempt order for the AI gateway.
 * This does not call a model. It only decides which model ids to try, in order.
 * A later id is used only after the previous call fails. Nothing here writes a fake answer.
 */

const FALLBACKS: Record<string, string[]> = {
  openai: ['gpt-4o-mini', 'gemini-2.0-flash', 'claude-3-haiku', 'grok-code-fast'],
  anthropic: ['claude-3-haiku', 'gpt-4o-mini', 'gemini-2.0-flash'],
  google: ['gemini-2.0-flash', 'gpt-4o-mini', 'claude-3-haiku'],
  groq: ['llama-3.3-70b', 'gpt-4o-mini', 'gemini-2.0-flash'],
  xai: ['grok-code-fast', 'grok-4', 'gpt-4o-mini', 'gemini-2.0-flash'],
};

export function modelChain(provider: string, requested: string): string[] {
  const primary = String(requested || '').trim();
  const extras = FALLBACKS[provider] || FALLBACKS.openai;
  const chain = [primary, ...extras].map((m) => m.trim()).filter(Boolean);
  return [...new Set(chain)];
}
