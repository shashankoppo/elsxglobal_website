'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { Loader2, RefreshCw, Play } from 'lucide-react';

type Job = {
  id: string;
  job_type: string;
  state: string;
  attempts: number;
  max_attempts: number;
  next_run_at: string;
  idempotency_key: string;
  last_error: string | null;
  payload?: Record<string, unknown> | null;
  step_checkpoint?: Record<string, unknown> | null;
  updated_at: string;
};

export default function AdminOrchestrationPage() {
  const context = useAdmin();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [stateFilter, setStateFilter] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [openJob, setOpenJob] = useState<Job | null>(null);

  const load = useCallback(async () => {
    setBusy('load');
    setMsg('');
    const res = await adminFetch('list-orchestration-jobs', {
      limit: 1000,
      state: stateFilter || undefined,
    });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Failed to load jobs');
      return;
    }
    setJobs((json as { jobs?: Job[] }).jobs || []);
  }, [stateFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function processBatch() {
    if (!window.confirm('Process the next orchestration batch?')) return;
    setBusy('process');
    setMsg('');
    const res = await adminFetch('process-orchestration-batch', { limit: 10 });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Batch failed');
      return;
    }
    setMsg(`Processed ${(json as { processed?: number }).processed ?? 0} job(s)`);
    await load();
  }

  async function retryJob(job: Job) {
    if (!window.confirm(`Retry job ${job.id.slice(0, 8)}? Failed and dead-letter jobs are requeued, then the batch runs.`)) return;
    setBusy(`retry-${job.id}`);
    setMsg('');
    const res = await adminFetch('process-orchestration-batch', { jobId: job.id, limit: 10 });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Retry failed');
      await load();
      return;
    }
    setMsg(`Retried ${job.id.slice(0, 8)} · processed ${(json as { processed?: number }).processed ?? 0} job(s)`);
    setOpenJob(null);
    await load();
  }

  const deskOrchestration = useAutoDesk(jobs, 'orchestration', { source: jobs });
  if (!context) return null;

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Orchestration outbox</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Postgres jobs (ADR-007). Today the durable type is <code>order.post_claim</code> (reseller commission /
          notifications). Provisioning still runs in-process from fulfillment — this queue does not replace Nodes /
          Hosting power.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="rounded border px-2 py-1.5 text-sm bg-background"
        >
          <option value="">All states</option>
          <option value="pending">pending</option>
          <option value="running">running</option>
          <option value="failed">failed</option>
          <option value="dead_letter">dead_letter</option>
          <option value="completed">completed</option>
        </select>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void load()}
          className="rounded border px-3 py-1.5 text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          {busy === 'load' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </button>
        {(context?.admin?.permissions || []).includes('admin.diagnostics') || context?.admin?.role === 'master' ? (
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void processBatch()}
          className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" />
          {busy === 'process' ? 'Processing…' : 'Process batch'}
        </button>
        ) : null}
      </div>

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <div className="rounded-xl border border-border overflow-x-auto">
        <AutoToolbar desk={deskOrchestration}><a href="/admin/logs/?source=jobs&range=all" className="text-[12px] text-primary hover:underline">Full history in Logs</a></AutoToolbar>
        <table className="w-full text-xs text-left">
          <thead className="bg-muted/30 text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Updated</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">State</th>
              <th className="px-3 py-2">Attempts</th>
              <th className="px-3 py-2">Idempotency</th>
              <th className="px-3 py-2">Error</th>
            </tr>
          </thead>
          <tbody>
            {deskOrchestration.visible.map((j) => (
              <tr key={j.id} className="border-t border-border align-top">
                <td className="px-3 py-2 font-mono whitespace-nowrap">
                  <button type="button" className="underline" onClick={() => setOpenJob(j)}>
                    {new Date(j.updated_at).toLocaleString()}
                  </button>
                </td>
                <td className="px-3 py-2 font-mono">{j.job_type}</td>
                <td className="px-3 py-2">{j.state}</td>
                <td className="px-3 py-2">
                  {j.attempts}/{j.max_attempts}
                </td>
                <td className="px-3 py-2 font-mono max-w-[10rem] truncate" title={j.idempotency_key}>
                  {j.idempotency_key}
                </td>
                <td className="px-3 py-2 text-red-400 max-w-[14rem] truncate" title={j.last_error || ''}>
                  {j.last_error || '—'}
                </td>
              </tr>
            ))}
            {jobs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-muted-foreground">
                  No jobs. Empty queue after a quiet period is normal.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <DeskPager desk={deskOrchestration} />
      </div>
      {openJob ? (
        <div className="rounded-xl border border-border p-4 space-y-2 text-sm">
          <div className="flex justify-between gap-2">
            <h2 className="font-semibold">Job {openJob.id}</h2>
            <button type="button" className="underline" onClick={() => setOpenJob(null)}>Close</button>
          </div>
          <p>{openJob.job_type} · {openJob.state} · attempts {openJob.attempts}/{openJob.max_attempts}</p>
          <p className="text-xs text-muted-foreground">Next run {openJob.next_run_at}</p>
          {openJob.last_error ? <p className="text-red-400">{openJob.last_error}</p> : null}
          <pre className="text-[11px] overflow-auto rounded bg-muted/20 p-2">{JSON.stringify({ payload: openJob.payload || {}, checkpoint: openJob.step_checkpoint || {} }, null, 2)}</pre>
          {(openJob.state === 'failed' || openJob.state === 'dead_letter') ? (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void retryJob(openJob)}
              className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
            >
              Retry this job
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
