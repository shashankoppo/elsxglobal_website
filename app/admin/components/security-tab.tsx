'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Shield } from 'lucide-react';

interface FirewallRule {
  id: string;
  type: string;
  value: string;
  action: string;
  description: string;
  enabled: boolean;
  hits24h?: number | null;
}

function messageFrom(body: { error?: { message?: string } | string; data?: { message?: string } }, fallback: string) {
  if (typeof body.error === 'string') return body.error;
  return body.error?.message || body.data?.message || fallback;
}

export function SecurityTab({ showToast }: { showToast: (type: 'success' | 'error', msg: string) => void }) {
  const [rules, setRules] = useState<FirewallRule[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [value, setValue] = useState('');
  const [ruleType, setRuleType] = useState('IP_CIDR');
  const [action, setAction] = useState('Block');
  const [description, setDescription] = useState('');

  const load = async () => {
    try {
      const res = await fetch('/api/cloud/security');
      const body = await res.json();
      const payload = body.data || body;
      setRules(Array.isArray(payload.firewallRules) ? payload.firewallRules : []);
    } catch {
      setRules([]);
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addRule = async (event: FormEvent) => {
    event.preventDefault();
    if (!value.trim()) return;
    const res = await fetch('/api/cloud/security', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'add_rule',
        rule: { type: ruleType, value: value.trim(), action, description },
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast('error', messageFrom(body, 'The rule was not saved.'));
      return;
    }
    const saved = body.data?.rule || body.rule;
    if (!saved?.id) {
      showToast('error', 'The rule was not saved.');
      return;
    }
    setRules((current) => [saved, ...current]);
    setValue('');
    setDescription('');
    showToast('success', 'Rule saved for this account. It is not a live edge firewall.');
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-border/50">
        <h1 className="text-xl font-semibold tracking-tight">Security rules</h1>
        <p className="text-[13px] text-muted-foreground mt-1">
          Managed WAF packs, hit counters, and scrubbing clusters are not configured. Saved rules are account records only.
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2 mb-3">
          <Shield className="h-4 w-4" />
          <h2 className="text-sm font-semibold">Firewall records</h2>
        </div>
        {loaded && rules.length === 0 && (
          <p className="text-sm text-muted-foreground">No firewall rules are saved for this account.</p>
        )}
        <ul className="mt-3 space-y-2">
          {rules.map((rule) => (
            <li key={rule.id} className="rounded-lg border border-border px-3 py-2 text-sm">
              <span className="font-mono">{rule.type}</span> {rule.value} · {rule.action}
              <span className="block text-xs text-muted-foreground mt-1">
                {rule.description || 'No description'} · hits are not published
              </span>
            </li>
          ))}
        </ul>
        <form onSubmit={addRule} className="mt-4 grid gap-2 sm:grid-cols-2">
          <select value={ruleType} onChange={(event) => setRuleType(event.target.value)} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
            <option value="IP_CIDR">IP / CIDR</option>
            <option value="COUNTRY">Country</option>
            <option value="ASN">ASN</option>
          </select>
          <select value={action} onChange={(event) => setAction(event.target.value)} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
            <option>Block</option>
            <option>Allow</option>
          </select>
          <input value={value} onChange={(event) => setValue(event.target.value)} placeholder="Value" className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Description" className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          <button type="submit" className="sm:col-span-2 justify-self-start rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background">
            Save rule
          </button>
        </form>
      </section>
    </div>
  );
}
