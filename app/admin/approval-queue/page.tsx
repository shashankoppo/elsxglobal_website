'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useState, useEffect } from 'react';
import { 
  ShieldAlert, ShieldCheck, CheckCircle2, XCircle, AlertTriangle, 
  RefreshCw, Cpu, Database, Server, Terminal, Lock, ChevronDown, 
  ChevronUp, UserCheck, Eye, ArrowRight, Sparkles 
} from 'lucide-react';
import { ApprovalRequest, ActionExecutionResult } from '@/lib/action-gateway/types';

export default function AdminApprovalQueuePage() {
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReq, setSelectedReq] = useState<ApprovalRequest | null>(null);
  const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending');
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [staff2FaToken, setStaff2FaToken] = useState('');
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Fetch pending requests
  const fetchApprovals = async (scope: 'pending' | 'history' = activeTab) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/action-gateway/approvals?scope=${scope}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRequests([]);
        setStatusMessage({ type: 'error', text: data.error || 'Approval queue could not be loaded' });
        return;
      }
      setRequests(Array.isArray(data.approvals) ? data.approvals : []);
    } catch {
      setRequests([]);
      setStatusMessage({ type: 'error', text: 'Approval queue could not be loaded' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedReq(null);
    void fetchApprovals(activeTab);
    // Reload when the pending/history tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Handle staff approval
  const handleApprove = async (requestId: string) => {
    setApprovingId(requestId);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/action-gateway/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          requestId,
          staff2FaToken,
        }),
      });

      const data = await res.json();
      if (res.ok && (data.success || data.result)) {
        const result = data.result || data;
        const msg =
          result.status === 'executed'
            ? `Executed after dual-control. Audit: ${String(result.auditLogId || '').slice(0, 8)}…`
            : result.message ||
              'First approval recorded — a second distinct staff member must approve before execute.';
        setStatusMessage({ type: 'success', text: msg });
        setSelectedReq(null);
        await fetchApprovals();
      } else {
        setStatusMessage({
          type: 'error',
          text: data.error || 'Failed to authorize action execution',
        });
      }
    } catch {
      setStatusMessage({ type: 'error', text: 'Network failure during authorization' });
    } finally {
      setApprovingId(null);
    }
  };

  // Handle staff rejection
  const handleReject = async () => {
    if (!selectedReq) return;
    setStatusMessage(null);
    try {
      const res = await fetch('/api/action-gateway/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          requestId: selectedReq.requestId,
          rejectionReason: rejectionReason || 'Rejected by staff operator policy override.',
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setStatusMessage({
          type: 'success',
          text: 'Request rejected. Constructive feedback returned to reasoning agent.',
        });
        setRejectionModalOpen(false);
        setSelectedReq(null);
        setRejectionReason('');
        await fetchApprovals();
      } else {
        setStatusMessage({ type: 'error', text: data.error || 'Failed to reject request' });
      }
    } catch {
      setStatusMessage({ type: 'error', text: 'Network failure during rejection' });
    }
  };

  const deskApprovals = useAutoDesk(requests, 'approvals', { source: requests });
  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-ink-surface border border-hairline relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-red-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono bg-red-500/10 border border-red-500/20 text-red-400 mb-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            TIER 3 DUAL-AUTHORIZATION GATEWAY
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary-v4 flex items-center gap-3">
            Staff Approval Queue
            <span className="text-xs px-2.5 py-0.5 rounded-full font-mono bg-red-500/20 text-red-300 border border-red-500/30">
              {requests.length} Pending
            </span>
          </h1>
          <p className="text-sm text-text-muted-v4 max-w-2xl">
            Tier 3 requires two distinct staff approvals before execute. Staff step-up is ADMIN_SECRET /
            ACTION_GATEWAY_SECRET match (not TOTP) — see RUNBOOK-003. Unknown verbs fail closed.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => void fetchApprovals()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-ink-surface-2 hover:bg-ink-surface-2/80 text-text-secondary-v4 border border-hairline transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Notifications */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center gap-3 ${
            statusMessage.type === 'success'
              ? 'bg-green-500/10 border-green-500/30 text-green-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-green-400" />
          ) : (
            <XCircle className="w-5 h-5 shrink-0 text-red-400" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={() => setActiveTab('pending')} className={`rounded-md px-3 py-1.5 text-sm ${activeTab === 'pending' ? 'bg-signal text-black font-semibold' : 'border border-hairline'}`}>Pending</button>
        <button type="button" onClick={() => setActiveTab('history')} className={`rounded-md px-3 py-1.5 text-sm ${activeTab === 'history' ? 'bg-signal text-black font-semibold' : 'border border-hairline'}`}>History</button>
      </div>

      {/* Main Content Area */}
      {requests.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ink-surface border border-hairline space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-text-primary-v4">
              {statusMessage?.type === 'error' ? 'Approval queue unavailable' : activeTab === 'history' ? 'No decided requests' : 'Approval Queue is Empty'}
            </h3>
            <p className="text-sm text-text-muted-v4 max-w-md mx-auto">
              {statusMessage?.type === 'error'
                ? 'The queue failed to load. Retry instead of treating this as a quiet day.'
                : activeTab === 'history'
                  ? 'Approved, rejected, and timed-out requests appear here after staff act.'
                  : 'All AI agents and execution pipelines are currently within safe baseline parameters. No pending Tier 3 destructive mutations.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Request List */}
          <div className="lg:col-span-1 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-text-muted-v4 px-1">
              {activeTab === 'history' ? 'Decided requests' : 'Active pending requests'} ({requests.length})
            </div>
            <AutoToolbar desk={deskApprovals} />
            {deskApprovals.visible.map((req) => {
              const isSelected = selectedReq?.requestId === req.requestId;
              return (
                <div
                  key={req.requestId}
                  onClick={() => setSelectedReq(req)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-ink-surface-2 border-red-500/50 ring-1 ring-red-500/30 shadow-lg shadow-red-500/5'
                      : 'bg-ink-surface border-hairline hover:border-text-muted-v4/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-red-500/10 border border-red-500/20 text-red-400 uppercase font-semibold">
                      {activeTab === 'history' ? req.status : 'Tier 3 Destructive'}
                    </span>
                    <span className="text-xs text-text-muted-v4 font-mono">
                      {new Date(req.requestedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <h4 className="text-sm font-medium text-text-primary-v4 flex items-center gap-1.5 font-mono mb-1">
                    <Terminal className="w-3.5 h-3.5 text-signal" />
                    {req.intent.actionVerb}
                  </h4>

                  <p className="text-xs text-text-muted-v4 truncate mb-3">
                    {req.intent.resourceUri}
                  </p>

                  <div className="flex items-center justify-between text-xs text-text-secondary-v4 border-t border-hairline/50 pt-2 font-mono">
                    <span className="flex items-center gap-1">
                      <Cpu className="w-3 h-3 text-cyan-400" />
                      {req.intent.actor.type === 'ai_agent' ? 'AI Agent' : 'Human'}
                    </span>
                    <span className="text-text-muted-v4">
                      {req.intent.actor.tenantId}
                    </span>
                  </div>
                </div>
              );
            })}
            <DeskPager desk={deskApprovals} />
          </div>

          {/* Right Column: Detailed Diff & Authorization Panel */}
          <div className="lg:col-span-2">
            {selectedReq ? (
              <div className="rounded-2xl bg-ink-surface border border-hairline p-6 space-y-6">
                {/* Header */}
                <div className="flex items-start justify-between border-b border-hairline pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono px-2.5 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-400 font-semibold uppercase">
                        Requires Staff Dual-Authorization
                      </span>
                      <span className="text-xs font-mono text-text-muted-v4">
                        ID: {selectedReq.requestId}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-text-primary-v4 font-mono">
                      {selectedReq.intent.actionVerb}
                    </h3>
                    <p className="text-xs text-text-muted-v4 font-mono">
                      Target: {selectedReq.intent.resourceUri}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-mono text-text-muted-v4 block">Confidence</span>
                    <span className="text-sm font-mono font-bold text-green-400">
                      {((selectedReq.intent.confidenceScore || 0.95) * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>

                {/* AI Reasoning Trace */}
                {selectedReq.intent.reasoningTrace && (
                  <div className="p-4 rounded-xl bg-ink-surface-2 border border-signal/20 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-signal uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI Model Reasoning Trace
                    </div>
                    <p className="text-xs text-text-secondary-v4 leading-relaxed font-mono">
                      {selectedReq.intent.reasoningTrace}
                    </p>
                  </div>
                )}

                {/* Target Parameters */}
                <div className="space-y-2">
                  <span className="text-xs font-mono uppercase text-text-muted-v4">Action Parameters</span>
                  <pre className="p-3 rounded-xl bg-ink-surface-2 border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto">
                    {JSON.stringify(selectedReq.intent.parameters, null, 2)}
                  </pre>
                </div>

                {/* Visual State Diff Preview */}
                <div className="space-y-2">
                  <span className="text-xs font-mono uppercase text-text-muted-v4">State Diff Preview (Before vs Proposed After)</span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-red-950/20 border border-red-500/20 space-y-1">
                      <span className="text-xs font-mono text-red-400 block font-semibold">BEFORE STATE</span>
                      <pre className="text-xs font-mono text-red-200/80 overflow-x-auto max-h-48">
                        {JSON.stringify(selectedReq.diff.beforeState, null, 2)}
                      </pre>
                    </div>
                    <div className="p-3 rounded-xl bg-green-950/20 border border-green-500/20 space-y-1">
                      <span className="text-xs font-mono text-green-400 block font-semibold">PROPOSED AFTER STATE</span>
                      <pre className="text-xs font-mono text-green-200/80 overflow-x-auto max-h-48">
                        {JSON.stringify(selectedReq.diff.afterState, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>

                {activeTab === 'history' ? (
                  <div className="p-4 rounded-xl bg-ink-surface-2 border border-hairline space-y-2 text-sm">
                    <p>Status: <span className="font-mono">{selectedReq.status}</span></p>
                    {selectedReq.rejectionReason ? <p>Reason: {selectedReq.rejectionReason}</p> : null}
                    {selectedReq.approver1Id ? <p className="font-mono text-xs">First approver {selectedReq.approver1Id}</p> : null}
                    {selectedReq.approver2Id ? <p className="font-mono text-xs">Second approver {selectedReq.approver2Id}</p> : null}
                  </div>
                ) : (
                <div className="p-4 rounded-xl bg-ink-surface-2 border border-hairline space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-text-primary-v4">
                      <Lock className="w-4 h-4 text-signal" />
                      Staff 2FA Dual-Authorization Challenge
                    </div>
                    <span className="text-xs text-text-muted-v4 font-mono">Passcode authorization active</span>
                  </div>

                  <input
                    type="password"
                    value={staff2FaToken}
                    onChange={(e) => setStaff2FaToken(e.target.value)}
                    placeholder="Enter Staff 2FA / Password Passcode..."
                    className="w-full px-3 py-2 rounded-lg bg-ink border border-hairline text-sm text-text-primary-v4 focus:border-signal outline-none font-mono"
                  />

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      onClick={() => handleApprove(selectedReq.requestId)}
                      disabled={approvingId === selectedReq.requestId || !staff2FaToken}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-green-600 hover:bg-green-500 text-white transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {approvingId === selectedReq.requestId ? 'Executing...' : 'Approve & Execute Mutation'}
                    </button>

                    <button
                      onClick={() => setRejectionModalOpen(true)}
                      className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-500/30 transition-colors"
                    >
                      Reject with Feedback
                    </button>
                  </div>
                </div>
                )}
              </div>
            ) : (
              <div className="h-full min-h-[300px] flex items-center justify-center rounded-2xl bg-ink-surface border border-hairline text-sm text-text-muted-v4">
                Select a pending request from the left column to inspect its diff and authorize execution.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectionModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-ink-surface border border-hairline p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-text-primary-v4">Reject Action Intent</h3>
            <p className="text-xs text-text-muted-v4">
              Provide constructive feedback to the reasoning agent. The agent will read this explanation and synthesize an alternative plan.
            </p>
            <textarea
              rows={4}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Do not drop raw analytics table until Q1 audit is finalized. Retain until 2026-10-01..."
              className="w-full p-3 rounded-xl bg-ink border border-hairline text-xs font-mono text-text-primary-v4 focus:border-signal outline-none"
            />
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setRejectionModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-text-muted-v4 hover:text-text-primary-v4"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
