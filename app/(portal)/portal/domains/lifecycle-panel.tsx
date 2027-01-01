'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CONTACT } from '@/lib/contact';
import { domainCheckoutHref } from '@/lib/domains/catalog';
import { formatPaise } from '@/lib/i18n/format';
import type { RegistrarCapabilities } from '@/lib/domains/registrarCapabilities';
import {
  authCodeActionLabel,
  authCodeNeedsUnlock,
  canMutateRegistrar,
  capabilityOf,
  expiryHint,
  formatRecordedDate,
  lockLabel,
  mutationBlockReason,
  parseNameserverInput,
  privacyLabel,
  recordedExpiry,
  renewCheckoutReady,
} from '@/lib/domains/lifecycleDesk';

const INPUT = 'w-full rounded-btn bg-ink border border-hairline px-3 py-2 text-sm text-text-primary-v4';

export type LifecycleDomain = {
  id: string;
  domain: string | null;
  plan_id?: string | null;
  manageable?: boolean;
  frozen?: string | null;
  lifecycle?: string;
  lifecycleLabel?: string;
  issued_at?: string | null;
  renewal_date?: string | null;
  auto_renew?: boolean | null;
  privacy_supported?: boolean;
  renewal_options?: Array<{ years: number; paise: number }>;
  registrar?: {
    status?: string;
    expires?: string | null;
    locked?: boolean | null;
    privacy?: boolean | null;
    nameservers?: string[];
    checked_at?: string | null;
    message?: string | null;
    verification_required?: boolean;
  } | null;
};

export function DomainLifecyclePanel({
  row,
  connected,
  capabilities,
  connectedMessage,
  provider,
  defaultYears = 1,
  showRenew = true,
  showDnsHint = true,
  focus = 'all',
  onAction,
  onDone,
}: {
  row: LifecycleDomain;
  connected: boolean;
  capabilities: RegistrarCapabilities | null;
  connectedMessage?: string | null;
  provider?: string | null;
  defaultYears?: number;
  showRenew?: boolean;
  showDnsHint?: boolean;
  focus?: 'all' | 'lock' | 'nameservers' | 'settings';
  onAction: (action: string, extra?: Record<string, unknown>) => Promise<{ ok: boolean; message: string }>;
  onDone: () => void;
}) {
  const showLock = focus === 'all' || focus === 'lock' || focus === 'settings';
  const showNameservers = focus === 'all' || focus === 'nameservers' || focus === 'settings';
  const showTransferOut = focus === 'all' || focus === 'settings';
  const renewVisible = showRenew && (focus === 'all' || focus === 'settings');
  const dnsHintVisible = showDnsHint && (focus === 'all' || focus === 'settings');
  const domain = (row.domain || '').toLowerCase();
  const registered = row.registrar?.status === 'registered';
  const locked = row.registrar?.locked ?? null;
  const privacy = row.registrar?.privacy ?? null;
  const nameservers = row.registrar?.nameservers || [];
  const nameserverKey = nameservers.join('\n');
  const expires = recordedExpiry(row.registrar?.expires, row.renewal_date);
  const mutationsOn = canMutateRegistrar({
    connected,
    registered,
    manageable: row.manageable,
    frozen: row.frozen,
  });
  const block = mutationBlockReason({
    connected,
    registered,
    manageable: row.manageable,
    frozen: row.frozen,
    connectedMessage,
  });

  const lockCap = capabilityOf(capabilities, 'lock');
  const privacyCap = capabilityOf(capabilities, 'privacy');
  const nsCap = capabilityOf(capabilities, 'nameservers');
  const codeCap = capabilityOf(capabilities, 'email-auth-code');
  const syncCap = capabilityOf(capabilities, 'sync');

  const [ns, setNs] = useState(nameservers.join('\n'));
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState<'lock' | 'unlock' | 'privacy-on' | 'privacy-off' | 'email-auth-code' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [years, setYears] = useState(defaultYears);
  const [nsError, setNsError] = useState('');

  useEffect(() => {
    setNs(nameserverKey);
    setMessage(null);
    setConfirm(null);
    setNsError('');
  }, [row.id, nameserverKey]);

  const options = useMemo(() => row.renewal_options || [], [row.renewal_options]);
  const chosen = useMemo(() => {
    return options.find((item) => item.years === years) || options[0] || null;
  }, [options, years]);

  const run = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    setMessage(null);
    const result = await onAction(action, extra);
    setBusy('');
    setConfirm(null);
    setMessage({ ok: result.ok, text: result.message });
    if (result.ok) onDone();
  };

  const privacyOffered = row.privacy_supported !== false;

  return (
    <div className="space-y-5">
      {message ? (
        <p role="status" className={`rounded-xl border border-hairline px-3 py-2 text-sm ${message.ok ? 'text-emerald-500' : 'text-red-500'}`}>
          {message.text}
        </p>
      ) : null}
      {block ? <p className="rounded-xl border border-hairline bg-ink-surface p-3 text-sm text-text-secondary-v4">{block}</p> : null}
      {row.registrar?.verification_required ? (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-500">
          The registrant email for this domain still needs verification.
        </p>
      ) : null}

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
        <div className="rounded-xl border border-hairline p-3">
          <dt className="text-xs text-text-muted-v4">Lock</dt>
          <dd className="mt-1 font-medium">{lockLabel(locked)}</dd>
        </div>
        <div className="rounded-xl border border-hairline p-3">
          <dt className="text-xs text-text-muted-v4">Privacy</dt>
          <dd className="mt-1 font-medium">{privacyLabel(privacy)}</dd>
        </div>
        <div className="rounded-xl border border-hairline p-3">
          <dt className="text-xs text-text-muted-v4">Expires</dt>
          <dd className="mt-1 font-medium">{formatRecordedDate(expires)}</dd>
          {expiryHint(expires) ? <p className="text-xs text-text-muted-v4">{expiryHint(expires)}</p> : null}
        </div>
        <div className="rounded-xl border border-hairline p-3">
          <dt className="text-xs text-text-muted-v4">Last synced</dt>
          <dd className="mt-1 font-medium">{formatRecordedDate(row.registrar?.checked_at)}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={Boolean(busy) || !connected || !syncCap.supported}
          onClick={() => void run('sync')}
          className="v4-btn-secondary px-3 py-2 text-sm disabled:opacity-40"
        >
          {busy === 'sync' ? 'Syncing' : 'Sync registrar'}
        </button>
        {showLock ? (
          <>
            <button
              type="button"
              disabled={Boolean(busy) || !mutationsOn || !lockCap.supported || locked == null}
              title={!lockCap.supported ? lockCap.reason : locked == null ? 'Sync the domain to read the current lock.' : undefined}
              onClick={() => setConfirm(locked ? 'unlock' : 'lock')}
              className="v4-btn-secondary px-3 py-2 text-sm disabled:opacity-40"
            >
              {locked ? 'Unlock domain' : 'Lock domain'}
            </button>
            <button
              type="button"
              disabled={Boolean(busy) || !mutationsOn || !privacyCap.supported || (!privacyOffered && !privacy) || privacy == null}
              title={!privacyCap.supported ? privacyCap.reason : !privacyOffered ? 'WHOIS privacy is not offered for this extension.' : undefined}
              onClick={() => setConfirm(privacy ? 'privacy-off' : 'privacy-on')}
              className="v4-btn-secondary px-3 py-2 text-sm disabled:opacity-40"
            >
              {privacy ? 'Turn privacy off' : 'Turn privacy on'}
            </button>
          </>
        ) : null}
      </div>
      {showLock && !lockCap.supported ? <p className="text-xs text-text-muted-v4">Lock: {lockCap.reason}</p> : null}

      {confirm ? (
        <div role="dialog" aria-modal="true" className="rounded-xl border border-signal/40 bg-signal/5 p-4 space-y-3">
          <p className="text-sm font-medium">
            {confirm === 'unlock'
              ? `Unlock ${domain || 'this domain'}? Transfers away become possible until you lock it again.`
              : confirm === 'lock'
                ? `Lock ${domain || 'this domain'}? Registrar lock blocks transfer-out until you unlock it.`
                : confirm === 'email-auth-code'
                  ? `Request the transfer code for ${domain || 'this domain'}?`
                  : confirm === 'privacy-off'
                    ? 'Turn WHOIS privacy off? Contact details may become visible where the registry allows it.'
                    : 'Turn WHOIS privacy on?'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={Boolean(busy)} onClick={() => void run(confirm)} className="v4-btn-primary px-3 py-2 text-sm disabled:opacity-40">
              {busy ? 'Working' : 'Confirm'}
            </button>
            <button type="button" disabled={Boolean(busy)} onClick={() => setConfirm(null)} className="v4-btn-secondary px-3 py-2 text-sm">
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {showNameservers ? (
      <form
        className="space-y-2 rounded-xl border border-hairline p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = parseNameserverInput(ns);
          if (!parsed.ok) {
            setNsError(parsed.message);
            return;
          }
          setNsError('');
          void run('nameservers', { nameservers: parsed.hosts });
        }}
      >
        <h3 className="text-sm font-semibold">Nameservers</h3>
        <p className="text-xs text-text-muted-v4">Changing nameservers moves DNS for this domain. Public answers follow the new delegation after it spreads.</p>
        <textarea
          aria-label="Nameservers"
          className={`${INPUT} min-h-[96px] font-mono`}
          value={ns}
          onChange={(event) => setNs(event.target.value)}
          placeholder={'ns1.example.net\nns2.example.net'}
        />
        {nsError ? <p className="text-xs text-red-500">{nsError}</p> : null}
        {!nsCap.supported ? <p className="text-xs text-text-muted-v4">{nsCap.reason}</p> : null}
        <button type="submit" disabled={Boolean(busy) || !mutationsOn || !nsCap.supported} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-40">
          {busy === 'nameservers' ? 'Saving' : 'Save nameservers'}
        </button>
      </form>
      ) : null}

      {showTransferOut ? (
      <div className="space-y-2 rounded-xl border border-hairline p-4">
        <h3 className="text-sm font-semibold">Transfer out</h3>
        <p className="text-sm text-text-secondary-v4">
          To move this domain to another provider, unlock it if it is locked, then request the transfer code.
          {codeCap.supported ? ` ${codeCap.reason}` : ` ${codeCap.reason}`}
        </p>
        {authCodeNeedsUnlock(provider, locked) ? (
          <p className="text-xs text-amber-500">Unlock the domain before NameSilo emails the transfer code.</p>
        ) : null}
        <button
          type="button"
          disabled={Boolean(busy) || !mutationsOn || !codeCap.supported || authCodeNeedsUnlock(provider, locked)}
          title={codeCap.supported ? undefined : codeCap.reason}
          onClick={() => setConfirm('email-auth-code')}
          className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-40"
        >
          {busy === 'email-auth-code' ? 'Requesting' : authCodeActionLabel(capabilities)}
        </button>
      </div>
      ) : null}

      {renewVisible ? (
        <div className="space-y-3 rounded-xl border border-hairline p-4">
          <h3 className="text-sm font-semibold">Renew</h3>
          <p className="text-sm text-text-secondary-v4">
            Renewal payment is collected at checkout. This desk then asks the selected registrar to extend the recorded term.
            Expiry stays blank until the registrar date is stored.
          </p>
          {row.lifecycle === 'renew_failed' && row.manageable !== false ? (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void run('retry-renewal', { years: chosen?.years || 1 })}
              className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-40"
            >
              {busy === 'retry-renewal' ? 'Retrying' : 'Retry failed renewal'}
            </button>
          ) : null}
          {renewCheckoutReady(row.plan_id, options) && chosen ? (
            <>
              <label className="block text-xs text-text-muted-v4">
                Extend by
                <select
                  value={chosen.years}
                  onChange={(event) => setYears(Number(event.target.value))}
                  className={`${INPUT} mt-1`}
                >
                  {options.map((item) => (
                    <option key={item.years} value={item.years}>
                      {item.years} {item.years === 1 ? 'year' : 'years'} · {formatPaise(item.paise)}
                    </option>
                  ))}
                </select>
              </label>
              <Link href={domainCheckoutHref(String(row.plan_id), domain || undefined, chosen.years, row.id)} className="v4-btn-primary inline-flex px-4 py-2 text-sm">
                Continue to renewal checkout
              </Link>
            </>
          ) : (
            <p className="text-xs text-text-muted-v4">
              {row.plan_id ? 'This domain is at its maximum recorded term, or renewal pricing is not loaded.' : 'Renewal checkout needs a domain plan on this service.'}
            </p>
          )}
        </div>
      ) : null}

      {dnsHintVisible ? (
        <p className="text-xs text-text-muted-v4">
          DNS records for this zone stay on the DNS leaf. SSL handshake belongs on the SSL desk.
          Help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
        </p>
      ) : null}
    </div>
  );
}

export async function postDomainAction(action: string, payload: Record<string, unknown>): Promise<{ ok: boolean; message: string; json: Record<string, unknown> }> {
  const res = await fetch('/api/portal/domains/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, message: typeof json.error === 'string' ? json.error : 'That domain action did not complete.', json };
  }
  return { ok: true, message: typeof json.message === 'string' ? json.message : 'Saved.', json };
}
