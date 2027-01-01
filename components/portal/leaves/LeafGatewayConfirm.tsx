'use client';

import { useEffect, useRef, useState } from 'react';
import { ConsoleBtn } from '@/components/console/ConsoleKit';
import type { ActionExecutionResult, ApprovalRequest } from '@/lib/action-gateway/types';
import {
  classifyLeafApproval,
  readGatewayResult,
  type LeafApprovalPhase,
} from '@/components/portal/leaves/leafGatewayApproval';

export { classifyLeafApproval, readGatewayResult };
export type { LeafApprovalPhase };

export type GatewayTokens = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

type Retry = (tokens: GatewayTokens) => Promise<void>;

function asApprovals(payload: unknown): ApprovalRequest[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as { approvals?: unknown };
  return Array.isArray(root.approvals) ? (root.approvals as ApprovalRequest[]) : [];
}

export function useLeafGatewayConfirm(opts?: { onSettled?: () => void | Promise<void> }) {
  const [phase, setPhase] = useState<LeafApprovalPhase>('idle');
  const [result, setResult] = useState<ActionExecutionResult | null>(null);
  const [retry, setRetry] = useState<Retry | null>(null);
  const [intentId, setIntentId] = useState<string | undefined>();
  const [stepUpValue, setStepUpValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState('The mutation was approved and saved on this leaf.');
  const heldDuringRetry = useRef(false);
  const onSettledRef = useRef(opts?.onSettled);
  onSettledRef.current = opts?.onSettled;

  function capture(payload: unknown, nextRetry: Retry): boolean {
    const pending = readGatewayResult(payload);
    if (!pending) return false;
    heldDuringRetry.current = true;
    setResult(pending);
    setIntentId(pending.intentId);
    setRetry(() => nextRetry);
    setStepUpValue('');
    setPanelError(null);
    setPhase(classifyLeafApproval(pending));
    return true;
  }

  async function runRetry(tokens: GatewayTokens) {
    if (!retry) return;
    heldDuringRetry.current = false;
    setBusy(true);
    setPhase('confirming');
    setPanelError(null);
    try {
      await retry({ ...tokens, intentId: tokens.intentId || intentId });
      if (!heldDuringRetry.current) {
        setPhase('success');
        setSuccessMessage('The mutation was approved and saved on this leaf.');
        setRetry(null);
        if (onSettledRef.current) await onSettledRef.current();
      }
    } catch (err: unknown) {
      setPhase(classifyLeafApproval(result));
      setPanelError(err instanceof Error ? err.message : 'Confirmation failed. The mutation was not saved.');
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    setPhase('idle');
    setResult(null);
    setRetry(null);
    setIntentId(undefined);
    setStepUpValue('');
    setPanelError(null);
    setBusy(false);
  }

  useEffect(() => {
    if (phase !== 'staff_pending' || !result?.approvalRequestId) return;
    const requestId = result.approvalRequestId;
    let cancelled = false;

    async function poll() {
      try {
        const [pendingRes, historyRes] = await Promise.all([
          fetch('/api/action-gateway/approvals?scope=pending', { credentials: 'include', cache: 'no-store' }),
          fetch('/api/action-gateway/approvals?scope=history', { credentials: 'include', cache: 'no-store' }),
        ]);
        const pendingJson = await pendingRes.json().catch(() => ({}));
        const historyJson = await historyRes.json().catch(() => ({}));
        if (cancelled) return;
        const pendingRows = asApprovals(pendingJson);
        const historyRows = asApprovals(historyJson);
        const live = pendingRows.find((row) => row.requestId === requestId);
        const historic = historyRows.find((row) => row.requestId === requestId);
        const row = live || historic;
        if (!row) return;
        if (row.status === 'rejected') {
          setPhase('denied');
          setPanelError(row.rejectionReason || 'Staff denied this mutation. The resource was not changed.');
          return;
        }
        if (row.status === 'expired') {
          setPhase('expired');
          setPanelError('This staff approval expired. Start the mutation again from this leaf.');
          return;
        }
        if (row.status === 'approved') {
          setPhase('success');
          setSuccessMessage('Staff dual-control approved this mutation. Inventory on this leaf was refreshed.');
          setRetry(null);
          if (onSettledRef.current) await onSettledRef.current();
        }
      } catch {
        if (!cancelled) setPanelError('Approval status could not be refreshed. This leaf will retry.');
      }
    }

    void poll();
    const timer = window.setInterval(() => void poll(), 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [phase, result?.approvalRequestId]);

  const expiresAt = result?.diffPreview?.expiresAt || result?.stepUpChallenge?.expiresAt || null;
  const showPanel = phase !== 'idle';

  const modal = (
    <div className="space-y-3">
      {!showPanel ? (
        <div className="rounded border border-hairline p-3" data-approval-state="idle">
          <p className="text-sm font-medium text-text-primary-v4">No approval pending</p>
          <p className="text-xs text-text-muted-v4">
            Create, deploy, update, and delete stay on this leaf. A 202 hold opens confirmation here. Nothing is saved until that hold is approved.
          </p>
        </div>
      ) : (
        <div
          className="space-y-3 rounded border border-hairline p-4"
          role="dialog"
          aria-labelledby="leaf-approval-title"
          data-approval-state={phase}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted-v4">
                {phase === 'pending' && 'Tier 1 · Confirm on this leaf'}
                {phase === 'step_up' && 'Tier 2 · Step-up required'}
                {phase === 'staff_pending' && 'Tier 3 · Staff dual-control'}
                {phase === 'confirming' && 'Confirming'}
                {phase === 'denied' && 'Denied'}
                {phase === 'expired' && 'Expired'}
                {phase === 'success' && 'Approved'}
              </p>
              <h3 id="leaf-approval-title" className="text-base font-semibold text-text-primary-v4">
                {phase === 'pending' && 'Review and confirm this mutation'}
                {phase === 'step_up' && 'Enter the step-up credential'}
                {phase === 'staff_pending' && 'Waiting for two staff approvers'}
                {phase === 'confirming' && 'Applying the confirmed mutation'}
                {phase === 'denied' && 'This mutation was denied'}
                {phase === 'expired' && 'This approval expired'}
                {phase === 'success' && 'Approval completed'}
              </h3>
            </div>
            {result?.intentId ? (
              <p className="font-mono text-[11px] text-text-muted-v4">Intent {result.intentId}</p>
            ) : null}
          </div>

          {phase === 'confirming' ? (
            <p className="text-sm text-text-secondary-v4" role="status">
              Sending the confirmation retry. The resource is written only after the gateway returns executed.
            </p>
          ) : null}

          {result?.message && phase !== 'success' ? (
            <p className="text-sm text-text-secondary-v4">{result.message}</p>
          ) : null}

          {phase === 'pending' ? (
            result?.diffPreview ? (
              <div className="space-y-2">
                <p className="rounded border border-hairline p-2 font-mono text-xs">{result.diffPreview.deltaSummary}</p>
                <div className="grid gap-2 md:grid-cols-2">
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded border border-hairline p-2 text-[11px]">
                    {JSON.stringify(result.diffPreview.beforeState, null, 2)}
                  </pre>
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded border border-hairline p-2 text-[11px]">
                    {JSON.stringify(result.diffPreview.afterState, null, 2)}
                  </pre>
                </div>
                {expiresAt ? <p className="text-xs text-text-muted-v4">Confirmation expires at {expiresAt}.</p> : null}
              </div>
            ) : (
              <p className="text-sm text-text-muted-v4">
                The gateway held this mutation, but no diff preview was returned. Confirm only if you started this change.
              </p>
            )
          ) : null}

          {phase === 'step_up' ? (
            <div className="space-y-2">
              <p className="text-sm text-text-secondary-v4">
                Deploy and other Tier 2 writes need a step-up credential. This control plane matches the Action Gateway secret. Demo authenticator codes are not accepted.
              </p>
              {result?.stepUpChallenge ? (
                <p className="font-mono text-xs text-text-muted-v4">
                  Challenge {result.stepUpChallenge.challengeId} · expires {result.stepUpChallenge.expiresAt}
                </p>
              ) : (
                <p className="text-sm text-text-muted-v4">No step-up challenge was published. Retry the mutation from this leaf.</p>
              )}
              <label className="block space-y-1 text-xs text-text-muted-v4">
                <span>Step-up credential</span>
                <input
                  type="password"
                  autoComplete="off"
                  className="h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4"
                  value={stepUpValue}
                  onChange={(event) => setStepUpValue(event.target.value)}
                  placeholder="Action Gateway step-up secret"
                />
              </label>
            </div>
          ) : null}

          {phase === 'staff_pending' ? (
            <div className="space-y-2">
              {result?.approvalRequestId ? (
                <p className="text-sm text-text-secondary-v4">
                  Request <span className="font-mono">{result.approvalRequestId}</span> is held for two distinct staff approvers.
                  Stay on this leaf. Status refreshes here until the request is approved, denied, or expired.
                </p>
              ) : (
                <p className="text-sm text-text-muted-v4">
                  The gateway enqueued this delete, but no approval request id was returned. Refresh this leaf and retry.
                </p>
              )}
              {result?.diffPreview ? (
                <p className="rounded border border-hairline p-2 font-mono text-xs">{result.diffPreview.deltaSummary}</p>
              ) : null}
            </div>
          ) : null}

          {phase === 'denied' ? (
            <p className="text-sm text-bad">
              {panelError || result?.message || 'The gateway denied this mutation. The resource was not changed.'}
            </p>
          ) : null}

          {phase === 'expired' ? (
            <p className="text-sm text-bad">
              {panelError || result?.message || 'The confirmation or staff request expired. Start the mutation again on this leaf.'}
            </p>
          ) : null}

          {phase === 'success' ? <p className="text-sm text-text-secondary-v4">{successMessage}</p> : null}

          {panelError && phase !== 'denied' && phase !== 'expired' ? (
            <p className="text-sm text-bad" role="alert">
              {panelError}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {phase === 'pending' ? (
              <ConsoleBtn
                variant="primary"
                disabled={busy || !result?.diffPreview?.confirmationToken}
                onClick={() => {
                  const token = result?.diffPreview?.confirmationToken;
                  if (!token) {
                    setPanelError('No confirmation token was issued. Start the mutation again.');
                    return;
                  }
                  void runRetry({ confirmationToken: token, intentId });
                }}
              >
                {busy ? 'Confirming…' : 'Confirm and save'}
              </ConsoleBtn>
            ) : null}
            {phase === 'step_up' ? (
              <ConsoleBtn
                variant="primary"
                disabled={busy || stepUpValue.trim().length < 6}
                onClick={() => void runRetry({ stepUpAuthToken: stepUpValue.trim(), intentId })}
              >
                {busy ? 'Verifying…' : 'Verify and save'}
              </ConsoleBtn>
            ) : null}
            {phase === 'denied' || phase === 'expired' || phase === 'success' || phase === 'staff_pending' || phase === 'pending' || phase === 'step_up' ? (
              <ConsoleBtn disabled={busy} onClick={dismiss}>
                {phase === 'success' ? 'Dismiss' : 'Cancel'}
              </ConsoleBtn>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );

  return { capture, modal, phase, busy };
}

export function withGatewayOptions(body: Record<string, unknown>, tokens?: GatewayTokens): Record<string, unknown> {
  if (!tokens?.confirmationToken && !tokens?.stepUpAuthToken && !tokens?.intentId) return body;
  return { ...body, options: tokens };
}
