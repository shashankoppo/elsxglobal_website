/** Staff handlers for managed domain pricing. Called from /api/admin after RBAC. */

import { listDomainTlds } from '@/lib/domains/catalog';
import { nameSiloFromSettings } from '@/lib/domains/namesilo';
import { roundRupee, type DomainAccountPolicy, type DomainPricingPolicy, type DomainRateOverride } from '@/lib/domains/pricing';
import {
  deleteAccountPolicy, listAccountPolicies, listPriceHistory, loadPricingConfig,
  resetRateOverride, saveAccountPolicy, savePricingPolicy, saveRateOverrides,
} from '@/lib/domains/pricingStore';
import { loadRegistrarSettings } from '@/lib/domains/registrarDesk';

type Result = { status: number; body: Record<string, unknown> };
const ok = (body: Record<string, unknown>): Result => ({ status: 200, body: { ok: true, ...body } });
const err = (error: string, status = 400): Result => ({ status, body: { error } });

export async function handleDomainPricingAdmin(action: string, payload: Record<string, unknown>, admin: { from: (table: string) => unknown }, actor = ''): Promise<Result> {
  try {
    if (action === 'get-domain-pricing') {
      let [config, accounts, history] = await Promise.all([loadPricingConfig(true), listAccountPolicies(), listPriceHistory()]);
      const uncosted = (config.overrides || []).every((row) => !row.costRegisterPaise);
      if (uncosted) {
        const synced = await handleDomainPricingAdmin('sync-domain-costs', {}, admin, actor || 'pricing desk');
        if (synced.status === 200) {
          [config, accounts, history] = await Promise.all([loadPricingConfig(true), listAccountPolicies(), listPriceHistory()]);
        }
      }
      return ok({ ...config, catalog: listDomainTlds(), accounts, history });
    }

    if (action === 'save-domain-pricing') {
      if (payload.resetPlanId) {
        await resetRateOverride(String(payload.resetPlanId), actor);
        return ok({ message: 'Extension reset to catalog defaults.' });
      }
      if (payload.policy && typeof payload.policy === 'object') {
        await savePricingPolicy(payload.policy as Partial<DomainPricingPolicy>, actor);
        return ok({ message: 'Pricing rules saved.' });
      }
      const rates = Array.isArray(payload.rates) ? (payload.rates as Array<Partial<DomainRateOverride>>) : [];
      const saved = await saveRateOverrides(rates, rates.length > 1 ? `Updated ${rates.length} domain extensions` : undefined, actor);
      return saved.length ? ok({ message: `${saved.length} extension${saved.length === 1 ? '' : 's'} saved.` }) : err('No valid extensions to save.');
    }

    if (action === 'sync-domain-costs') {
      const settings = await loadRegistrarSettings(admin as never);
      const client = nameSiloFromSettings(settings);
      if (!client.configured()) return err('Save a NameSilo API key before syncing costs.', 409);
      const prices = await client.getPrices();
      if (!prices.ok || !prices.data) return err(prices.detail || 'NameSilo prices could not be loaded.', 409);
      const { inrPerUnitForCharge } = await import('@/lib/billing/fxLive');
      const fx = await inrPerUnitForCharge('USD').catch(() => null);
      if (!fx?.rate) return err('A fresh USD exchange rate is required to sync costs.', 503);
      const toPaise = (usd: number) => roundRupee(usd * fx.rate * 100);
      const config = await loadPricingConfig(true);
      const tlds = new Map(listDomainTlds().map((row) => [row.planId, row.tld]));
      const next = config.overrides.flatMap((row) => {
        const cost = prices.data![tlds.get(row.planId) || ''];
        if (!cost) return [];
        return [{
          ...row,
          costRegisterPaise: toPaise(cost.registration),
          costRenewPaise: toPaise(cost.renew),
          costTransferPaise: toPaise(cost.transfer),
          mode: payload.applyCostPlus === true ? 'cost_plus' as const : row.mode,
        }];
      });
      if (!next.length) return err('NameSilo returned no prices for the listed extensions.', 409);
      await saveRateOverrides(next, `Synced NameSilo costs for ${next.length} extensions at ₹${fx.rate.toFixed(2)}/USD`, actor);
      return ok({ message: `Synced costs for ${next.length} extensions.` });
    }

    if (payload.removeUserId) {
      await deleteAccountPolicy(String(payload.removeUserId), actor);
      return ok({ message: 'Account policy removed.' });
    }
    const email = String(payload.email || '').trim();
    if (!email.includes('@')) return err('Enter the customer email address.');
    const saved = await saveAccountPolicy(email, (payload.policy || {}) as Partial<DomainAccountPolicy>, actor);
    return saved ? ok({ message: `Domain policy saved for ${email}.` }) : err('No customer account uses that email.', 404);
  } catch (error) {
    console.error('[domain-pricing-admin]', error instanceof Error ? error.message : error);
    return err('Domain pricing could not be saved. Check that migrations have run.', 503);
  }
}
