'use client';

import { useState } from 'react';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import type { ActionExecutionResult } from '@/lib/action-gateway/types';
import { gatewayPending } from '@/lib/portal/desks/compute-http';

type Retry = (tokens: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) => Promise<void>;

export function useLeafGatewayConfirm() {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ActionExecutionResult | null>(null);
  const [retry, setRetry] = useState<Retry | null>(null);
  const [intentId, setIntentId] = useState<string | undefined>();

  function capture(payload: unknown, nextRetry: Retry): boolean {
    const pending = gatewayPending(payload);
    if (!pending) return false;
    setResult(pending as ActionExecutionResult);
    setIntentId(pending.intentId);
    setRetry(() => nextRetry);
    setOpen(true);
    return true;
  }

  const modal = (
    <ActionConfirmationModal
      isOpen={open}
      result={result}
      onClose={() => {
        setOpen(false);
        setRetry(null);
      }}
      onConfirmTier1={async (token) => {
        if (!retry) return;
        await retry({ confirmationToken: token, intentId });
        setOpen(false);
      }}
      onVerifyTier2={async (token) => {
        if (!retry) return;
        await retry({ stepUpAuthToken: token, intentId });
        setOpen(false);
      }}
    />
  );

  return { capture, modal };
}

export function withGatewayOptions(
  body: Record<string, unknown>,
  tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string },
): Record<string, unknown> {
  if (!tokens?.confirmationToken && !tokens?.stepUpAuthToken && !tokens?.intentId) return body;
  return { ...body, options: tokens };
}
