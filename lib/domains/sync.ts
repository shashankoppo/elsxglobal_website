/**
 * Scheduled reconciliation between VaultHost domain services and the registrar.
 * Read-only against the registrar: it never registers, renews, or transfers.
 */

import { withPgClient } from '@/lib/db/pgFallback';
import { checkDomainStatuses, iso, listInventory, sql, type DomainInventoryRow } from '@/lib/domains/consoleStore';
import { activateDomainService, recordOperation, registrarPatch, saveRegistrar, withDomainLock } from '@/lib/domains/domainControl';
import { nameSiloFromSettings, type NameSiloClient, type NameSiloDomainInfo } from '@/lib/domains/namesilo';
import { loadRegistrarSettings, registrarReadiness, type RegistrarRecord } from '@/lib/domains/registrarDesk';

export type DomainSyncSettings = {
  enabled: boolean;
  batchSize: number;
  staleHours: number;
  notifyDrift: boolean;
  refreshWatchlist: boolean;
  syncCosts: boolean;
  lowBalanceUsd: number;
};

export const DEFAULT_SYNC_SETTINGS: DomainSyncSettings = {
  enabled: true, batchSize: 40, staleHours: 12, notifyDrift: true, refreshWatchlist: true, syncCosts: true, lowBalanceUsd: 50,
};

export function normalizeSyncSettings(raw: Partial<DomainSyncSettings> | null | undefined): DomainSyncSettings {
  const r = raw || {};
  const d = DEFAULT_SYNC_SETTINGS;
  const int = (v: unknown, min: number, max: number, f: number) => {
    const n = Math.trunc(Number(v));
    return v == null || !Number.isFinite(n) ? f : Math.min(max, Math.max(min, n));
  };
  const bool = (v: unknown, f: boolean) => (typeof v === 'boolean' ? v : f);
  return {
    enabled: bool(r.enabled, d.enabled),
    batchSize: int(r.batchSize, 1, 200, d.batchSize),
    staleHours: int(r.staleHours, 1, 168, d.staleHours),
    notifyDrift: bool(r.notifyDrift, d.notifyDrift),
    refreshWatchlist: bool(r.refreshWatchlist, d.refreshWatchlist),
    syncCosts: bool(r.syncCosts, d.syncCosts),
    lowBalanceUsd: int(r.lowBalanceUsd, 0, 100000, d.lowBalanceUsd),
  };
}

export async function loadSyncSettings() {
  const rows = await sql('SELECT settings FROM public.domain_sync_settings WHERE id = 1').catch(() => []);
  return normalizeSyncSettings(rows[0]?.settings);
}

export async function saveSyncSettings(raw: Partial<DomainSyncSettings>) {
  const settings = normalizeSyncSettings(raw);
  await sql(
    `INSERT INTO public.domain_sync_settings (id, settings, updated_at) VALUES (1, $1, now())
     ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = now()`,
    [JSON.stringify(settings)],
  );
  return settings;
}

export async function listSyncRuns(limit = 20) {
  const rows = await sql('SELECT * FROM public.domain_sync_runs ORDER BY started_at DESC LIMIT $1', [limit]).catch(() => []);
  return rows.map((r) => ({
    id: String(r.id), trigger: String(r.trigger), status: String(r.status), checked: Number(r.checked), changed: Number(r.changed),
    failed: Number(r.failed), summary: (r.summary || {}) as Record<string, unknown>, startedAt: iso(r.started_at), finishedAt: iso(r.finished_at),
  }));
}

export function detectDrift(before: RegistrarRecord | null, after: NameSiloDomainInfo): string[] {
  if (!before) return ['Status confirmed'];
  const out: string[] = [];
  if (before.status !== 'registered' && before.status !== 'renew_failed') out.push(`Status ${before.status} → registered`);
  if (before.expires && after.expires && before.expires !== after.expires) out.push(`Expiry ${before.expires} → ${after.expires}`);
  if (before.locked != null && before.locked !== after.locked) out.push(after.locked ? 'Transfer lock turned on' : 'Transfer lock turned off');
  if (before.privacy != null && before.privacy !== after.privacy) out.push(after.privacy ? 'Privacy turned on' : 'Privacy turned off');
  const norm = (list: string[] = []) => [...list].map((h) => h.toLowerCase()).sort().join(',');
  if (before.nameservers?.length && norm(before.nameservers) !== norm(after.nameservers)) out.push(`Nameservers changed to ${after.nameservers.join(', ')}`);
  if (before.status === 'renew_failed' && before.expires !== after.expires) out.push('Renewal confirmed');
  return out;
}

export function syncQueue(rows: DomainInventoryRow[], settings: DomainSyncSettings, now = Date.now(), force = false) {
  const age = (r: DomainInventoryRow) => {
    const at = Date.parse(r.registrar?.checked_at || '');
    return Number.isNaN(at) ? Infinity : now - at;
  };
  const priority = (r: DomainInventoryRow) => (r.registrar?.status === 'transfer_pending' || r.registrar?.status === 'pending' ? 1 : 0);
  return rows
    .filter((r) => r.domain && (force || priority(r) || age(r) >= settings.staleHours * 3_600_000))
    .sort((a, b) => priority(b) - priority(a) || age(b) - age(a))
    .slice(0, settings.batchSize);
}

async function notify(userId: string, title: string, message: string, href: string, severity: 'info' | 'warn' | 'success' = 'info') {
  if (!userId) return;
  const { notifyUser } = await import('@/lib/notifications/notify');
  await notifyUser({ userId, type: severity === 'warn' ? 'security' : 'system', title, message, severity, href, relatedType: 'domain' }).catch(() => null);
}

async function syncOne(client: NameSiloClient, row: DomainInventoryRow, settings: DomainSyncSettings): Promise<'same' | 'changed' | string> {
  return withDomainLock(row.domain, async () => {
    const info = await client.getDomainInfo(row.domain);
    if (!info.ok || !info.data) {
      if (row.registrar?.status === 'transfer_pending') {
        const status = await client.checkTransferStatus(row.domain);
        if (status.ok && status.data?.status) {
          await saveRegistrar(row.raw, { message: `Transfer status: ${status.data.status}${status.data.message ? ` — ${status.data.message}` : ''}` });
          return 'same';
        }
      }
      if (row.registrar && row.registrar.status !== 'registered') {
        await saveRegistrar(row.raw, {});
        return 'same';
      }
      return info.detail || 'Registrar did not return this domain.';
    }
    const drift = detectDrift(row.registrar, info.data);
    const keepFailure = row.registrar?.status === 'renew_failed' && row.registrar.expires === info.data.expires;
    const patch = registrarPatch(info.data, client.environment, keepFailure ? row.registrar?.message || 'Renewal failed.' : 'Synced from NameSilo.');
    await saveRegistrar(row.raw, keepFailure ? { ...patch, status: 'renew_failed' } : patch);
    if (row.status === 'pending_provisioning' || row.registrar?.status === 'transfer_pending') await activateDomainService(row.id);
    if (!drift.length) return 'same';
    await recordOperation({
      service_id: row.id, user_id: row.userId || null, domain: row.domain, operation: 'drift',
      idempotency_key: `drift:${row.id}:${Date.now()}`, status: 'completed', request_summary: { changes: drift },
      response_detail: drift.join('; ').slice(0, 500), actor: 'system', completed_at: new Date().toISOString(),
    });
    if (settings.notifyDrift) {
      const security = drift.some((d) => d.startsWith('Nameservers') || d === 'Transfer lock turned off');
      await notify(row.userId, `${row.domain} was updated`, drift.join('. '), `/portal/domains/?id=${row.id}`, security ? 'warn' : 'info');
    }
    return 'changed';
  });
}

async function refreshWatchlists() {
  const rows = await sql(
    `SELECT user_id, domain, last_status FROM public.domain_watchlist
     WHERE checked_at IS NULL OR checked_at < now() - interval '20 hours' ORDER BY checked_at NULLS FIRST LIMIT 100`,
  ).catch(() => []);
  if (!rows.length) return { checked: 0, opened: 0 };
  const statuses = await checkDomainStatuses(Array.from(new Set(rows.map((r) => String(r.domain)))));
  const open = (s: string) => s === 'available' || s === 'unregistered';
  let opened = 0;
  for (const r of rows) {
    const next = statuses.get(String(r.domain)) || 'unknown';
    if (next === 'unknown') continue;
    await sql('UPDATE public.domain_watchlist SET last_status = $3, checked_at = now() WHERE user_id = $1 AND domain = $2', [r.user_id, r.domain, next]);
    if (open(next) && !open(String(r.last_status))) {
      opened += 1;
      await notify(String(r.user_id), `${r.domain} is available`, 'A domain on your watchlist can now be registered.', '/portal/domains/?view=watchlist', 'success');
    }
  }
  return { checked: rows.length, opened };
}

export async function runDomainSync(trigger: 'cron' | 'staff', options: { force?: boolean; userId?: string } = {}) {
  const settings = await loadSyncSettings();
  if (trigger === 'cron' && !settings.enabled) return { ok: true, skipped: true, message: 'Scheduled domain sync is off.' };
  const registrar = await loadRegistrarSettings();
  const ready = registrarReadiness(registrar);
  if (!ready.live) return { ok: false, message: ready.message };

  return withPgClient(async (lock) => {
    const got = (await lock.query(`SELECT pg_try_advisory_lock(hashtext('domain-sync-run')) AS ok`)).rows[0]?.ok;
    if (!got) return { ok: false, message: 'A domain sync is already running.' };
    const runId = String((await lock.query(`INSERT INTO public.domain_sync_runs (trigger) VALUES ($1) RETURNING id`, [trigger])).rows[0].id);
    let checked = 0;
    let changed = 0;
    const failures: Array<{ domain: string; error: string }> = [];
    const summary: Record<string, unknown> = {};
    try {
      const queue = syncQueue(await listInventory(options.userId), settings, Date.now(), options.force);
      const deadline = Date.now() + 50_000;
      if (ready.provider === 'namesilo') {
        const client = nameSiloFromSettings(registrar);
        const balance = await client.getAccountBalance();
        if (balance.ok && balance.data) {
          const usd = Number(balance.data.balance.replace(/,/g, '')) || 0;
          summary.balanceUsd = usd;
          summary.lowBalance = usd < settings.lowBalanceUsd;
        } else if (!balance.ok) {
          throw new Error(balance.detail);
        }
        for (const row of queue) {
          if (Date.now() > deadline) { summary.truncated = true; break; }
          checked += 1;
          const result = await syncOne(client, row, settings).catch((e: unknown) => (e instanceof Error ? 'Could not save sync result.' : 'Sync failed.'));
          if (result === 'changed') changed += 1;
          else if (result !== 'same') failures.push({ domain: row.domain, error: result.slice(0, 200) });
        }
      } else {
        const { syncSelectedDomain } = await import('@/lib/domains/registrarLive');
        for (const row of queue) {
          if (Date.now() > deadline) { summary.truncated = true; break; }
          checked += 1;
          const result = await withDomainLock(row.domain, async () => {
            const info = await syncSelectedDomain(registrar, row.domain);
            if (!info.ok) return info.message || `${ready.provider} did not return this domain.`;
            await saveRegistrar(row.raw, {
              provider: ready.provider,
              status: 'registered',
              expires: info.expires,
              nameservers: info.nameservers,
              message: info.message,
              checked_at: new Date().toISOString(),
              environment: ready.sandbox ? 'sandbox' : 'live',
            });
            if (row.status === 'pending_provisioning' || row.registrar?.status === 'transfer_pending') await activateDomainService(row.id);
            return info.expires && row.registrar?.expires && info.expires !== row.registrar.expires ? 'changed' : 'same';
          }).catch(() => 'Could not save sync result.');
          if (result === 'changed') changed += 1;
          else if (result !== 'same') failures.push({ domain: row.domain, error: String(result).slice(0, 200) });
        }
      }
      summary.failures = failures.slice(0, 20);
      if (settings.refreshWatchlist) summary.watchlist = await refreshWatchlists().catch(() => null);
      if (settings.syncCosts && ready.provider === 'namesilo') {
        const recent = await sql(`SELECT 1 FROM public.domain_price_history WHERE summary LIKE 'Synced NameSilo costs%' AND created_at > now() - interval '20 hours' LIMIT 1`);
        if (!recent[0]) {
          const { handleDomainPricingAdmin } = await import('@/lib/domains/pricingAdmin');
          const res = await handleDomainPricingAdmin('sync-domain-costs', {}, { from: () => { throw new Error('pg'); } }, 'scheduled sync');
          summary.costs = res.body.message || res.body.error;
        }
      }
      await sql(`DELETE FROM public.domain_api_idempotency WHERE created_at < now() - interval '24 hours'`).catch(() => []);
      await sql(`DELETE FROM public.domain_sync_runs WHERE started_at < now() - interval '90 days'`).catch(() => []);
      await lock.query(
        `UPDATE public.domain_sync_runs SET status = $2, checked = $3, changed = $4, failed = $5, summary = $6, finished_at = now() WHERE id = $1`,
        [runId, failures.length ? 'partial' : 'completed', checked, changed, failures.length, JSON.stringify(summary)],
      );
      return { ok: true, runId, checked, changed, failed: failures.length, summary, message: `Checked ${checked} domains, ${changed} changed, ${failures.length} failed.` };
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 200) : 'Sync failed.';
      await lock.query(
        `UPDATE public.domain_sync_runs SET status = 'failed', checked = $2, changed = $3, failed = $4, summary = $5, finished_at = now() WHERE id = $1`,
        [runId, checked, changed, failures.length, JSON.stringify({ ...summary, error: message })],
      ).catch(() => null);
      return { ok: false, message: 'Domain sync failed. Check the registrar connection.' };
    } finally {
      await lock.query(`SELECT pg_advisory_unlock(hashtext('domain-sync-run'))`).catch(() => null);
    }
  });
}

/** Compare the registrar account with local domain services. */
export async function reconcileRegistrar() {
  const settings = await loadRegistrarSettings();
  const ready = registrarReadiness(settings);
  if (!ready.live) return { ok: false as const, message: ready.message };
  let listed: { ok: boolean; data?: Array<{ domain: string; expires?: string }>; detail?: string; message?: string };
  if (ready.provider === 'namesilo') {
    listed = await nameSiloFromSettings(settings).listDomains();
  } else {
    const { listSelectedDomains } = await import('@/lib/domains/registrarLive');
    listed = await listSelectedDomains(settings);
  }
  if (!listed.ok || !listed.data) return { ok: false as const, message: listed.detail || listed.message || 'Registrar inventory could not be loaded.' };
  const local = await listInventory(undefined, 10000);
  const remote = new Map(listed.data.map((d) => [d.domain, d]));
  const localNames = new Set(local.map((d) => d.domain));
  return {
    ok: true as const,
    remoteCount: remote.size,
    localCount: local.length,
    unlinked: listed.data.filter((d) => !localNames.has(d.domain)).slice(0, 200),
    missing: local.filter((d) => d.registrar?.status === 'registered' && !remote.has(d.domain)).map((d) => ({ id: d.id, domain: d.domain })).slice(0, 200),
    expiryMismatch: local.flatMap((d) => {
      const r = remote.get(d.domain);
      return r?.expires && d.registrar?.expires && r.expires !== d.registrar.expires ? [{ id: d.id, domain: d.domain, local: d.registrar.expires, remote: r.expires }] : [];
    }).slice(0, 200),
  };
}
