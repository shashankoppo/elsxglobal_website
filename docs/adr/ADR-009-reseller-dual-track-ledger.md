# ADR-009: Reseller Dual-Track Ledger + GST/TDS Settlement

**Status:** Accepted  
**Date:** 2026-12-16  
**Deciders:** ELSxGlobal Engineering, VaultHost Platform Team

## Context

A single `balance_paise` column conflates commission payable (liability to reseller) with credit drawdown (receivable from reseller). Mutable balances hide refund/clawback history and break CA reconciliation. India payouts need GST/TDS fields even when bank transfer is manual.

## Decision

1. Split caches: `commission_payable_paise`, `credit_used_paise`, `credit_limit_paise`.
2. SSOT is append-only `reseller_ledger_entries` (`account_type` commission|credit; signed `amount_paise`; unique `idempotency_key`).
3. DB trigger maintains caches; application code only inserts ledger rows.
4. `settlement_mode`: `commission_payout` | `wholesale_invoice`.
5. `reseller_payouts` gains `gross_paise`, `tds_paise`, `gst_paise`, `net_paid_paise`, `reseller_invoice_no`, `bank_utr`.
6. Optional `allow_commission_offset` posts an audited `offset` ledger pair — never silent netting.
7. Stamp `reseller_id` on orders/services/orgs/audit for index-backed RLS.

## Consequences

- Refunds = clawback ledger rows, never UPDATE of accrual amounts.
- Exit criteria: `SUM(ledger) WHERE account_type=X` equals cache column X.
- Bank automation remains `[HUMAN]`/`[PARTNER]`; recorded UTR is enough for CSV/CA.
