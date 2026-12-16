/**
 * Commission / credit statements for partners (CSV + JSON). Not a bank payout.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { listLedger } from './ledger';
import type { ResellerAccount } from './service';

export type ResellerStatement = {
  generatedAt: string;
  periodStart: string | null;
  periodEnd: string | null;
  reseller: {
    id: string;
    company_name: string;
    margin_percent: number;
    settlement_mode: string;
    gst_number: string | null;
  };
  balances: {
    commission_payable_paise: number;
    credit_used_paise: number;
    credit_limit_paise: number;
  };
  totals: {
    commission_accruals_paise: number;
    commission_payouts_paise: number;
    credit_drawdowns_paise: number;
  };
  lines: Array<{
    created_at: string;
    account_type: string;
    entry_type: string;
    amount_paise: number;
    reference_type: string | null;
    reference_id: string | null;
  }>;
};

export async function buildResellerStatement(
  admin: SupabaseClient,
  reseller: ResellerAccount,
  opts?: { since?: string; until?: string }
): Promise<ResellerStatement> {
  const ledger = await listLedger(admin, reseller.id, 500);
  const since = opts?.since ? new Date(opts.since).getTime() : null;
  const until = opts?.until ? new Date(opts.until).getTime() : null;

  const lines = ledger
    .filter((e) => {
      const t = new Date(e.created_at).getTime();
      if (since != null && t < since) return false;
      if (until != null && t > until) return false;
      return true;
    })
    .map((e) => ({
      created_at: e.created_at,
      account_type: e.account_type,
      entry_type: e.entry_type,
      amount_paise: e.amount_paise,
      reference_type: e.reference_type,
      reference_id: e.reference_id,
    }));

  let accruals = 0;
  let payouts = 0;
  let drawdowns = 0;
  for (const line of lines) {
    if (line.account_type === 'commission' && line.entry_type === 'accrual') {
      accruals += line.amount_paise;
    }
    if (line.account_type === 'commission' && line.entry_type === 'payout') {
      payouts += Math.abs(line.amount_paise);
    }
    if (line.account_type === 'credit' && line.entry_type === 'drawdown') {
      drawdowns += line.amount_paise;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    periodStart: opts?.since || null,
    periodEnd: opts?.until || null,
    reseller: {
      id: reseller.id,
      company_name: reseller.company_name,
      margin_percent: Number(reseller.margin_percent || 0),
      settlement_mode: reseller.settlement_mode,
      gst_number: reseller.gst_number || reseller.tax_id || null,
    },
    balances: {
      commission_payable_paise: Number(reseller.commission_payable_paise || 0),
      credit_used_paise: Number(reseller.credit_used_paise || 0),
      credit_limit_paise: Number(reseller.credit_limit_paise || 0),
    },
    totals: {
      commission_accruals_paise: accruals,
      commission_payouts_paise: payouts,
      credit_drawdowns_paise: drawdowns,
    },
    lines,
  };
}

export function statementToCsv(statement: ResellerStatement): string {
  const header = 'created_at,account_type,entry_type,amount_paise,reference_type,reference_id';
  const rows = statement.lines.map((l) =>
    [l.created_at, l.account_type, l.entry_type, l.amount_paise, l.reference_type || '', l.reference_id || ''].join(',')
  );
  const meta = [
    `# reseller ${statement.reseller.company_name} (${statement.reseller.id})`,
    `# generated ${statement.generatedAt}`,
    `# commission_payable_paise ${statement.balances.commission_payable_paise}`,
    `# accruals ${statement.totals.commission_accruals_paise} payouts ${statement.totals.commission_payouts_paise} drawdowns ${statement.totals.credit_drawdowns_paise}`,
  ];
  return [...meta, header, ...rows].join('\n');
}
