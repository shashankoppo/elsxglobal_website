'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAdmin } from '../layout-client';
import { adminFetch } from '../components/admin-fetch';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { Loader2 } from 'lucide-react';

export default function AdminOnboardingPage() {
  const context = useAdmin();
  const [busy, setBusy] = useState(false);
  const [createForm, setCreateForm] = useState({
    email: '',
    fullName: '',
    phone: '',
    confirmEmail: true,
    sendReset: true,
  });
  const [correctForm, setCorrectForm] = useState({
    userId: '',
    email: '',
    fullName: '',
    phone: '',
    confirmEmail: false,
  });
  const [createdId, setCreatedId] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const userId = String(params.get('user') || params.get('userId') || '').trim();
    const email = String(params.get('email') || '').trim();
    if (userId || email) {
      setCorrectForm((prev) => ({ ...prev, userId: userId || prev.userId, email: email || prev.email }));
    }
  }, []);

  if (!context) return null;
  const isMaster = context.admin?.role === 'master';
  const toast = context.showToast as (t: 'success' | 'error', m: string) => void;

  async function onboard(e: FormEvent) {
    e.preventDefault();
    if (!isMaster) return;
    setBusy(true);
    const res = await adminFetch('onboard-customer-user', createForm);
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      toast('error', (body as { error?: string }).error || 'Onboarding failed');
      return;
    }
    setCreatedId(String((body as { userId?: string }).userId || ''));
    toast('success', (body as { message?: string }).message || 'Customer onboarded');
    setCreateForm({ email: '', fullName: '', phone: '', confirmEmail: true, sendReset: true });
    void context.fetchUsers?.();
  }

  async function correct(e: FormEvent) {
    e.preventDefault();
    if (!isMaster) return;
    if (!window.confirm('Correct this account identity? The customer will sign in with the new email if it changes.')) return;
    setBusy(true);
    const res = await adminFetch('correct-customer-identity', correctForm);
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      toast('error', (body as { error?: string }).error || 'Identity correction failed');
      return;
    }
    toast('success', 'Identity updated and written to the activity log');
    void context.fetchUsers?.();
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <ConsolePageHeader
        title="Manual onboarding"
        description="Master-only desk to create a customer and correct identity fields the customer cannot change themselves. Every write is audit-logged."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { href: '/admin/users/', label: 'Users' }, { label: 'Onboarding' }]}
      />

      {!isMaster ? (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-sm text-amber-200">
          This desk is limited to master admins. Other staff seats can inspect users but cannot create accounts or rewrite identity.
        </div>
      ) : null}

      <form onSubmit={(e) => void onboard(e)} className="rounded-lg border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Create account</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs space-y-1">
            <span className="text-muted-foreground">Email</span>
            <input required type="email" disabled={!isMaster || busy} value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="text-xs space-y-1">
            <span className="text-muted-foreground">Full name</span>
            <input disabled={!isMaster || busy} value={createForm.fullName} onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="text-xs space-y-1">
            <span className="text-muted-foreground">Phone</span>
            <input disabled={!isMaster || busy} value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" disabled={!isMaster} checked={createForm.confirmEmail} onChange={(e) => setCreateForm({ ...createForm, confirmEmail: e.target.checked })} />
          Mark email confirmed
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" disabled={!isMaster} checked={createForm.sendReset} onChange={(e) => setCreateForm({ ...createForm, sendReset: e.target.checked })} />
          Send password reset after create
        </label>
        <button type="submit" disabled={!isMaster || busy} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-[12px] font-medium text-primary-foreground disabled:opacity-50">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Onboard customer
        </button>
        {createdId ? (
          <p className="text-xs text-muted-foreground">
            Created <Link className="underline" href={`/admin/users/?user=${createdId}`}>{createdId}</Link>
          </p>
        ) : null}
      </form>

      <form onSubmit={(e) => void correct(e)} className="rounded-lg border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Correct identity</h2>
        <p className="text-xs text-muted-foreground">Use the user UUID from the Users desk. Leave a field blank to keep the current value.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs space-y-1 sm:col-span-2">
            <span className="text-muted-foreground">User ID</span>
            <input required disabled={!isMaster || busy} value={correctForm.userId} onChange={(e) => setCorrectForm({ ...correctForm, userId: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm font-mono" />
          </label>
          <label className="text-xs space-y-1">
            <span className="text-muted-foreground">New email</span>
            <input type="email" disabled={!isMaster || busy} value={correctForm.email} onChange={(e) => setCorrectForm({ ...correctForm, email: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="text-xs space-y-1">
            <span className="text-muted-foreground">Full name</span>
            <input disabled={!isMaster || busy} value={correctForm.fullName} onChange={(e) => setCorrectForm({ ...correctForm, fullName: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="text-xs space-y-1">
            <span className="text-muted-foreground">Phone</span>
            <input disabled={!isMaster || busy} value={correctForm.phone} onChange={(e) => setCorrectForm({ ...correctForm, phone: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" disabled={!isMaster} checked={correctForm.confirmEmail} onChange={(e) => setCorrectForm({ ...correctForm, confirmEmail: e.target.checked })} />
          Mark email confirmed after correction
        </label>
        <button type="submit" disabled={!isMaster || busy} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-[12px] disabled:opacity-50">
          Save identity correction
        </button>
      </form>
    </div>
  );
}
