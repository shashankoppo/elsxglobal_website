'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';

type Rule = {
  id: string;
  name: string;
  enabled: boolean;
  trigger_event: string;
  action_type: string;
  condition?: Record<string, unknown>;
};

export default function AutomationPage() {
  const context = useAdmin();
  const isMaster = context?.admin?.role === 'master';
  const [rules, setRules] = useState<Rule[]>([]);
  const [runs, setRuns] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    trigger_event: 'billing.payment_failed',
    action_type: 'notify_and_collect',
    conditionKey: '',
    conditionValue: '',
  });

  const load = useCallback(async () => {
    const res = await adminFetch('list-automation-rules');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((json as { error?: string }).error || 'Automation rules could not be loaded');
      return;
    }
    setError('');
    setRules(((json as { rules?: Rule[] }).rules || []) as Rule[]);
    setRuns(((json as { runs?: Array<Record<string, unknown>> }).runs || []) as Array<Record<string, unknown>>);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!isMaster) return;
    const condition = form.conditionKey ? { [form.conditionKey]: form.conditionValue } : {};
    const res = await adminFetch('save-automation-rule', { ...form, condition, enabled: true });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((json as { error?: string }).error || 'Rule could not be saved');
      return;
    }
    setForm({ ...form, name: '' });
    await load();
  }

  async function toggle(rule: Rule) {
    if (!isMaster) return;
    await adminFetch('save-automation-rule', { id: rule.id, name: rule.name, trigger_event: rule.trigger_event, action_type: rule.action_type, enabled: !rule.enabled, condition: rule.condition || {} });
    await load();
  }

  const deskAutomationRules = useAutoDesk(rules, 'automation-rules', { source: rules });
  const deskAutomationRuns = useAutoDesk(runs, 'automation-runs', { source: runs, local: true });
  return (
    <div className="space-y-4 admin-page-enter">
      <ConsolePageHeader
        title="Automation"
        description="Event, condition, and action rules. Payment failure, SLA breach, signup, and quota exhaustion ship as defaults. Master can enable, disable, or add rules."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Automation' }]}
      />
      {error ? <p className="text-sm text-red-400">{error} <button type="button" className="underline" onClick={() => void load()}>Retry</button></p> : null}
      {isMaster ? (
        <form onSubmit={(e) => void save(e)} className="rounded-lg border border-border p-4 grid sm:grid-cols-2 gap-3">
          <input required placeholder="Rule name" className="rounded border border-border bg-background px-3 py-2 text-sm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className="rounded border border-border bg-background px-3 py-2 text-sm" value={form.trigger_event} onChange={(e) => setForm({ ...form, trigger_event: e.target.value })}>
            <option value="billing.payment_failed">billing.payment_failed</option>
            <option value="ops.sla_breach">ops.sla_breach</option>
            <option value="user.signup">user.signup</option>
            <option value="quota.exhausted">quota.exhausted</option>
            <option value="quote.sent">quote.sent</option>
            <option value="allocation.granted">allocation.granted</option>
          </select>
          <select className="rounded border border-border bg-background px-3 py-2 text-sm" value={form.action_type} onChange={(e) => setForm({ ...form, action_type: e.target.value })}>
            <option value="notify_and_collect">notify_and_collect</option>
            <option value="escalate_ticket">escalate_ticket</option>
            <option value="welcome_mail">welcome_mail</option>
            <option value="warn_and_throttle">warn_and_throttle</option>
            <option value="notify_staff">notify_staff</option>
          </select>
          <input placeholder="Condition field (optional)" className="rounded border border-border bg-background px-3 py-2 text-sm" value={form.conditionKey} onChange={(e) => setForm({ ...form, conditionKey: e.target.value })} />
          <input placeholder="Condition value" className="rounded border border-border bg-background px-3 py-2 text-sm" value={form.conditionValue} onChange={(e) => setForm({ ...form, conditionValue: e.target.value })} />
          <button type="submit" className="rounded-md bg-primary text-primary-foreground px-3 py-2 text-sm">Save rule</button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">Staff can inspect rules. Only master can change them.</p>
      )}
      <AutoToolbar desk={deskAutomationRules} />
      <ul className="space-y-2">
        {deskAutomationRules.visible.map((rule) => (
          <li key={rule.id} className="rounded-lg border border-border p-3 flex flex-wrap items-center justify-between gap-2 admin-row-enter">
            <div>
              <p className="text-sm font-medium">{rule.name}</p>
              <p className="text-xs text-muted-foreground">{rule.trigger_event} → {rule.action_type}</p>
            </div>
            <div className="flex gap-3">
              <button type="button" className="text-xs underline" disabled={!isMaster} onClick={() => void toggle(rule)}>
                {rule.enabled ? 'Disable' : 'Enable'}
              </button>
              {isMaster ? (
                <button
                  type="button"
                  className="text-xs underline text-red-400"
                  onClick={() => {
                    if (!window.confirm(`Delete rule ${rule.name}?`)) return;
                    void adminFetch('delete-automation-rule', { id: rule.id }).then(() => load());
                  }}
                >
                  Delete
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <DeskPager desk={deskAutomationRules} />
      <section>
        <h2 className="text-sm font-semibold mb-2">Recent runs</h2>
        <AutoToolbar desk={deskAutomationRuns}><a href="/admin/logs/?source=automation&range=all" className="text-[12px] text-primary hover:underline">Full history in Logs</a></AutoToolbar>
        <ul className="text-xs text-muted-foreground space-y-1">
          {deskAutomationRuns.visible.map((run) => (
            <li key={String(run.id)}>{String(run.created_at || '').slice(0, 19)} · {String(run.trigger_event)} · {String(run.status)} · {String(run.detail || '')}</li>
          ))}
        </ul>
        <DeskPager desk={deskAutomationRuns} />
      </section>
    </div>
  );
}
