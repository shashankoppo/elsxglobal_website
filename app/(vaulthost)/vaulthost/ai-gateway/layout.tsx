import type { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';

export const metadata: Metadata = createMetadata({
  title: 'VaultAI Gateway — Multi-Model AI API | VaultHost',
  description: 'Route chat and completions across foundation models with VaultAI Gateway, usage controls, and MCP tooling.',
  canonical: 'https://elsxglobal.com/vaulthost/ai-gateway/',
});

export default function AiGatewayLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
