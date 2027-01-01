/** Request handling for /api/v1/domains. Authentication happens in the route. */

import { runAdvancedDomain, type AdvancedAction } from '@/lib/domains/advanced';
import { expandPreset, parseZoneFile, toZoneFile } from '@/lib/domains/analytics';
import type { DomainApiEndpoint } from '@/lib/domains/apiCatalog';
import { cleanDomainInput, domainCheckoutHref, listDomainTlds, tldForDomain } from '@/lib/domains/catalog';
import {
  checkDomainStatuses, customerAnalytics, deleteTemplate, findInventory, listTemplates, loadCustomerDomains,
  saveTemplate, UUID_RE,
} from '@/lib/domains/consoleStore';
import {
  cancelDomainTransfer, customerChangeBlock, listCustomerDomainActivity, listCustomerTransferRequests,
  requestDomainTransfer, runDomainControl, runRegistrarDns, type DomainControlAction,
} from '@/lib/domains/domainControl';
import { checkDomainHealth } from '@/lib/domains/health';
import { publishedAbsoluteUrl } from '@/lib/platform/publicSite';
import { isHostname } from '@/lib/domains/portfolio';
import { blockedDomainTerm, purchaseBlockReason, type DomainOperationKind } from '@/lib/domains/pricing';
import {
  addWatch, listLabels, listWatchlist, loadPreferences, loadPriceBook, removeWatch, saveLabel, savePreferences,
  serverQuote, setDomainAutoRenew,
} from '@/lib/domains/pricingStore';

export type ApiOutcome = { status: number; data?: unknown; code?: string; message?: string };
const good = (data: unknown, status = 200): ApiOutcome => ({ status, data });
const bad = (status: number, code: string, message: string): ApiOutcome => ({ status, code, message });
const conflict = (message: string) => bad(message === 'Service not found.' ? 404 : 409, message === 'Service not found.' ? 'NOT_FOUND' : 'CONFLICT', message);

function absolute(path: string) {
  return publishedAbsoluteUrl(path);
}

export async function applyTemplate(
  userId: string,
  serviceId: string,
  templateId: string,
  actor: string,
  ownerId?: string,
  ownerIds?: string[]
) {
  const template = (await listTemplates(userId)).find((t) => t.id === templateId);
  if (!template) return { ok: false, message: 'Template not found.' };
  const row = await findInventory(serviceId, ownerId || userId);
  if (!row) return { ok: false, message: 'Service not found.' };
  if (template.kind === 'nameservers') {
    return runDomainControl({ serviceId: row.id, action: 'nameservers', nameservers: template.nameservers, actor, userId, ownerIds });
  }
  return runAdvancedDomain({ serviceId: row.id, userId, action: 'dns-import', actor, payload: { records: expandPreset(row.domain, template.records) }, ownerIds });
}

const BULK = new Set(['sync', 'lock', 'unlock', 'privacy-on', 'privacy-off', 'nameservers', 'auto-renew-on', 'auto-renew-off']);

export async function handleDomainApi(input: {
  userId: string;
  scopes: string[];
  endpoint: DomainApiEndpoint;
  segments: string[];
  query: URLSearchParams;
  body: Record<string, unknown>;
}): Promise<ApiOutcome> {
  const { userId, segments: seg, query, body } = input;
  const route = `${input.endpoint.method} ${input.endpoint.path}`;
  const actor = 'api';
  const canTransfer = input.scopes.includes('domains:transfer') || input.scopes.includes('domains:*');

  switch (route) {
    case 'GET ': {
      const { domains } = await loadCustomerDomains(userId);
      const q = (query.get('q') || '').toLowerCase();
      const status = query.get('status');
      const tag = query.get('tag');
      const limit = Math.min(100, Math.max(1, Number(query.get('limit')) || 50));
      const offset = Math.max(0, Number(query.get('offset')) || 0);
      const rows = domains.filter((d) => (!q || d.domain.includes(q)) && (!status || d.lifecycle === status) && (!tag || d.tags.includes(tag)));
      return good({ domains: rows.slice(offset, offset + limit), total: rows.length, limit, offset });
    }
    case 'GET pricing': {
      const { book } = await loadPriceBook(userId);
      return good({ currency: 'INR', unit: 'paise', ...book, rates: book.rates.filter((r) => r.enabled) });
    }
    case 'GET quote': {
      const domain = cleanDomainInput(query.get('domain') || '');
      const tld = tldForDomain(domain);
      if (!tld || !isHostname(domain)) return bad(400, 'BAD_REQUEST', 'Provide a full domain with a supported extension.');
      const kind = (query.get('kind') || 'register') as DomainOperationKind;
      if (!['register', 'renew', 'transfer'].includes(kind)) return bad(400, 'BAD_REQUEST', 'kind must be register, renew, or transfer.');
      const ctx = await loadPriceBook(userId);
      const rate = ctx.book.rates.find((r) => r.planId === tld.planId)!;
      const owned = kind === 'renew' ? await findInventory(domain, userId) : null;
      if (kind === 'renew' && !owned) return bad(404, 'NOT_FOUND', 'You do not own this domain.');
      const blocked = purchaseBlockReason(ctx.book, rate, kind) || (kind !== 'renew' && blockedDomainTerm(domain, ctx.config.policy) ? 'This domain name cannot be purchased here.' : null);
      const quote = serverQuote(ctx, tld.planId, kind, Number(query.get('years')) || 1, owned?.expires);
      if (!quote) return conflict('This domain is already at its maximum term.');
      return good({
        domain, quote, purchasable: !blocked, reason: blocked,
        checkout_url: blocked || kind === 'transfer' ? null : absolute(domainCheckoutHref(tld.planId, domain, quote.years, owned?.id)),
      });
    }
    case 'GET availability': {
      const catalog = listDomainTlds();
      const names = Array.from(new Set((query.get('domains') || '').split(',').map(cleanDomainInput).filter((d) => isHostname(d) && tldForDomain(d, catalog))));
      if (!names.length || names.length > 20) return bad(400, 'BAD_REQUEST', 'Provide between 1 and 20 supported domains.');
      const [{ book }, statuses] = await Promise.all([loadPriceBook(userId), checkDomainStatuses(names)]);
      return good({
        results: names.map((domain) => {
          const rate = book.rates.find((r) => r.planId === tldForDomain(domain, catalog)!.planId)!;
          const status = statuses.get(domain) || 'unknown';
          const open = (status === 'available' || status === 'unregistered') && !purchaseBlockReason(book, rate, 'register');
          return { domain, status, registerPaise: rate.registerPaise, renewPaise: rate.renewPaise, checkout_url: open ? absolute(domainCheckoutHref(rate.planId, domain, rate.minYears)) : null };
        }),
      });
    }
    case 'GET analytics':
      return good(await customerAnalytics(userId));
    case 'GET activity':
      return good({ activity: await listCustomerDomainActivity(userId) });
    case 'GET transfers':
      return good({ transfers: await listCustomerTransferRequests(userId) });
    case 'POST transfers': {
      const res = await requestDomainTransfer({ userId, domain: String(body.domain || ''), authCode: String(body.auth_code || '') });
      if (!res.ok) return conflict(res.message);
      const domain = cleanDomainInput(String(body.domain));
      return good({ ...res, checkout_url: res.paymentRequired && res.planId ? absolute(domainCheckoutHref(res.planId, domain, 1, undefined, res.transferId)) : null }, 201);
    }
    case 'DELETE transfers/{transferId}':
      return UUID_RE.test(seg[1]) && (await cancelDomainTransfer(userId, seg[1])) ? good({ cancelled: true }) : conflict('This transfer can no longer be cancelled.');
    case 'GET watchlist':
      return good({ watchlist: await listWatchlist(userId) });
    case 'POST watchlist': {
      const domain = cleanDomainInput(String(body.domain || ''));
      if (!isHostname(domain) || !tldForDomain(domain)) return bad(400, 'BAD_REQUEST', 'Provide a full domain with a supported extension.');
      const status = (await checkDomainStatuses([domain])).get(domain) || 'unknown';
      return (await addWatch(userId, domain, status)) ? good({ domain, status }, 201) : conflict('Your watchlist holds up to 50 domains.');
    }
    case 'DELETE watchlist/{domain}':
      await removeWatch(userId, cleanDomainInput(seg[1]));
      return good({ removed: true });
    case 'GET preferences':
      return good(await loadPreferences(userId));
    case 'PUT preferences':
      return good(await savePreferences(userId, { ...(await loadPreferences(userId)), ...body }));
    case 'GET templates':
      return good({ templates: await listTemplates(userId) });
    case 'POST templates': {
      const res = await saveTemplate(userId, body);
      return res.ok ? good({ templates: await listTemplates(userId) }, 201) : bad(400, 'BAD_REQUEST', res.error);
    }
    case 'DELETE templates/{templateId}':
      return (await deleteTemplate(userId, seg[1])) ? good({ deleted: true }) : bad(404, 'NOT_FOUND', 'Template not found.');
    case 'POST bulk': {
      const op = String(body.operation || '');
      const names = Array.isArray(body.domains) ? Array.from(new Set(body.domains.map(String))) : [];
      if (!BULK.has(op)) return bad(400, 'BAD_REQUEST', `operation must be one of ${Array.from(BULK).join(', ')}.`);
      if (!names.length || names.length > 20) return bad(400, 'BAD_REQUEST', 'Provide between 1 and 20 domains.');
      if (op === 'unlock' && !canTransfer) return bad(403, 'FORBIDDEN', 'Unlocking requires the domains:transfer scope.');
      const nameservers = Array.isArray(body.nameservers) ? body.nameservers.map(String) : [];
      const results = [];
      for (const name of names) {
        const row = await findInventory(name, userId);
        if (!row) { results.push({ domain: name, ok: false, message: 'Not found.' }); continue; }
        if (op.startsWith('auto-renew')) {
          const ok = await setDomainAutoRenew(userId, row.id, op === 'auto-renew-on');
          results.push({ domain: row.domain, ok, message: ok ? 'Updated.' : 'Renewal billing is not set up.' });
        } else {
          const res = await runDomainControl({ serviceId: row.id, action: op as DomainControlAction, nameservers, actor, userId });
          results.push({ domain: row.domain, ok: res.ok, message: res.message });
        }
      }
      return good({ results });
    }
  }

  const row = await findInventory(seg[0], userId);
  if (!row) return bad(404, 'NOT_FOUND', 'Domain not found.');
  const serviceId = row.id;
  const view = async () => (await loadCustomerDomains(userId)).domains.find((d) => d.id === serviceId);
  const control = async (action: DomainControlAction, nameservers?: string[]) => {
    const res = await runDomainControl({ serviceId, action, nameservers, actor, userId });
    return res.ok ? good({ message: res.message, domain: await view() }) : conflict(res.message);
  };
  const adv = async (action: AdvancedAction, payload: Record<string, unknown> = body, status = 200) => {
    const res = await runAdvancedDomain({ serviceId, userId, action, payload, actor });
    return res.ok ? good(input.endpoint.method === 'GET' ? res.data : { message: res.message, result: res.data ?? null }, status) : conflict(res.message);
  };
  const dns = async (action: 'dns-list' | 'dns-add' | 'dns-update' | 'dns-delete') => {
    const res = await runRegistrarDns({ serviceId, userId, action, recordId: seg[2], record: body, actor });
    if (!res.ok) return conflict(res.message);
    if (action === 'dns-list' && query.get('format') === 'zone') return good({ zone: toZoneFile(row.domain, res.records || []) });
    return good({ message: res.message, records: res.records ?? null }, action === 'dns-add' ? 201 : 200);
  };

  switch (route) {
    case 'GET {domain}': return good(await view());
    case 'PATCH {domain}': {
      const steps: Array<() => Promise<{ ok: boolean; message: string }>> = [];
      const ctl = (action: DomainControlAction, nameservers?: string[]) => steps.push(() => runDomainControl({ serviceId, action, nameservers, actor, userId }));
      if (typeof body.locked === 'boolean') {
        if (!body.locked && !canTransfer) return bad(403, 'FORBIDDEN', 'Unlocking requires the domains:transfer scope.');
        ctl(body.locked ? 'lock' : 'unlock');
      }
      if (typeof body.privacy === 'boolean') ctl(body.privacy ? 'privacy-on' : 'privacy-off');
      if (Array.isArray(body.nameservers)) ctl('nameservers', body.nameservers.map(String));
      if (typeof body.auto_renew === 'boolean') {
        const enabled = body.auto_renew;
        steps.push(async () => ({ ok: await setDomainAutoRenew(userId, serviceId, enabled), message: 'Renewal billing is not set up for this domain.' }));
      }
      if (body.tags !== undefined || body.note !== undefined) {
        steps.push(async () => {
          const blocked = await customerChangeBlock(row.raw, userId);
          if (blocked) return { ok: false, message: blocked };
          const prev = (await listLabels(userId)).get(serviceId);
          return { ok: await saveLabel(userId, serviceId, body.tags ?? prev?.tags ?? [], body.note ?? prev?.note ?? ''), message: 'Service not found.' };
        });
      }
      if (!steps.length) return bad(400, 'BAD_REQUEST', 'Provide locked, privacy, nameservers, auto_renew, tags, or note.');
      for (const step of steps) {
        const res = await step();
        if (!res.ok) return conflict(res.message);
      }
      return good(await view());
    }
    case 'POST {domain}/sync': return control('sync');
    case 'GET {domain}/health': return good(await checkDomainHealth(row.domain, row.registrar?.nameservers));
    case 'GET {domain}/renewal': {
      const quote = serverQuote(await loadPriceBook(userId), row.planId, 'renew', Number(query.get('years')) || 1, row.expires);
      if (!quote) return conflict('No renewal is available for this domain.');
      return good({ quote, checkout_url: absolute(domainCheckoutHref(row.planId, row.domain, quote.years, serviceId)) });
    }
    case 'POST {domain}/auth-code': return control('email-auth-code');
    case 'GET {domain}/dns': return dns('dns-list');
    case 'POST {domain}/dns': return dns('dns-add');
    case 'PUT {domain}/dns/{recordId}': return dns('dns-update');
    case 'DELETE {domain}/dns/{recordId}': return dns('dns-delete');
    case 'POST {domain}/dns/import': {
      const records = typeof body.zone === 'string' ? parseZoneFile(row.domain, body.zone).records : body.records;
      return adv('dns-import', { records });
    }
    case 'POST {domain}/templates/{templateId}': {
      const res = await applyTemplate(userId, serviceId, seg[2], actor);
      return res.ok ? good({ message: res.message }) : conflict(res.message);
    }
    case 'GET {domain}/dnssec': return adv('dnssec-list');
    case 'POST {domain}/dnssec': return adv('dnssec-add', body, 201);
    case 'DELETE {domain}/dnssec': return adv('dnssec-delete');
    case 'GET {domain}/hosts': return adv('glue-list');
    case 'POST {domain}/hosts': return adv('glue-save', { host: body.host, ips: body.ips }, 201);
    case 'PUT {domain}/hosts/{host}': return adv('glue-save', { host: body.host || seg[2], ips: body.ips, currentHost: seg[2] });
    case 'DELETE {domain}/hosts/{host}': return adv('glue-delete', { host: seg[2] });
    case 'PUT {domain}/forwarding': return adv('forward-set');
    case 'DELETE {domain}/forwarding/{subdomain}': return adv('forward-delete', { subdomain: seg[2] });
    case 'GET {domain}/email-forwards': return adv('email-forward-list');
    case 'PUT {domain}/email-forwards/{mailbox}': return adv('email-forward-save', { email: seg[2], forwardsTo: body.forwardsTo });
    case 'DELETE {domain}/email-forwards/{mailbox}': return adv('email-forward-delete', { email: seg[2] });
    case 'GET {domain}/transfer-status': return adv('transfer-status');
    default: return bad(404, 'NOT_FOUND', 'Unknown endpoint.');
  }
}
