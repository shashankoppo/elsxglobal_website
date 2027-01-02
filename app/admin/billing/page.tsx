'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useState, useEffect, useMemo } from 'react';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { PanelCard } from '@/components/ui/panel-card';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { AdminUserPicker } from '../components/AdminUserPicker';
import { summarizeAdminBillingTax } from '@/lib/billing/adminBillingTaxSummary';
import { subscriptionDisplayPaise } from '@/lib/billing/subscriptionAmount';
import { getActivePlans } from '@/lib/platform/plan-registry';
import {
  TrendingUp, Users, CreditCard, RefreshCw, AlertTriangle,
  Download, Plus, Search, Filter, ChevronDown, IndianRupee,
  Building2, FileText, Shield, ArrowUpRight, ArrowDownRight,
  Check, X, CheckCircle2, Clock, AlertCircle, Pause, Play,
  Trash2, Edit3, Send, DollarSign, BarChart3, Layers, Wallet,
  Eye, HelpCircle, Sparkles, ExternalLink
} from 'lucide-react';

// --- TYPES ---
export type BillingTab = 'overview' | 'subscriptions' | 'credits' | 'resellers' | 'tax';

export interface SubscriptionItem {
  id: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  planId: string;
  planName: string;
  status: 'active' | 'trialing' | 'past_due' | 'paused' | 'cancelled' | 'expired';
  billingCycle: 'monthly' | 'annual';
  mrrPaise: number;
  periodStart: string;
  periodEnd: string;
  razorpaySubscriptionId?: string;
  cancelAtPeriodEnd: boolean;
}

export interface CreditLedgerItem {
  id: string;
  userId: string;
  customerEmail: string;
  amountPaise: number;
  balanceAfterPaise: number;
  type: 'topup' | 'refund' | 'promo' | 'usage_deduction' | 'adjustment';
  description: string;
  referenceId?: string;
  createdAt: string;
}

export interface CustomerCreditBalance {
  userId: string;
  customerEmail: string;
  customerName: string;
  balancePaise: number;
  lifetimeCreditedPaise: number;
  updatedAt: string;
}

export interface ResellerItem {
  id: string;
  userId: string;
  companyName: string;
  contactEmail: string;
  marginPercent: number;
  creditLimitPaise: number;
  creditUsedPaise: number;
  commissionPayablePaise: number;
  balancePaise: number;
  customerCount: number;
  earnedCommissionPaise: number;
  status: 'active' | 'suspended' | 'pending';
  settlementMode: string;
  /** Required for active reseller/partner accounts (INR+GST). */
  gstNumber: string;
  createdAt: string;
}

export interface FailedPaymentItem {
  id: string;
  customerEmail: string;
  amountPaise: number;
  reason: string;
  date: string;
  invoiceId: string;
  orderId: string;
  gateway: string;
}

export interface RenewalItem {
  id: string;
  customerEmail: string;
  planName: string;
  renewalDate: string;
  amountPaise: number;
  autoRenew: boolean;
}

// Demo seed arrays removed — billing UI is live-API only.

const BILLING_TABS: BillingTab[] = ['overview', 'subscriptions', 'credits', 'resellers', 'tax'];

export default function AdminBillingPage() {
  const adminCtx = useAdmin();
  const permissions: string[] = adminCtx?.admin?.permissions || [];
  const canInvoice = permissions.includes('admin.invoices.write') || adminCtx?.admin?.role === 'master';
  const canDiagnostics = permissions.includes('admin.diagnostics') || adminCtx?.admin?.role === 'master';
  const [activeTab, setActiveTab] = useState<BillingTab>('overview');
  const [isLoading, setIsLoading] = useState(false);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [subStats, setSubStats] = useState({ totalMrrPaise: 0, activeCount: 0, pastDueCount: 0, trialingCount: 0 });
  const [creditOutstandingPaise, setCreditOutstandingPaise] = useState(0);
  const [creditLedger, setCreditLedger] = useState<CreditLedgerItem[]>([]);
  const [balances, setBalances] = useState<CustomerCreditBalance[]>([]);
  const [resellers, setResellers] = useState<ResellerItem[]>([]);
  const [failedPayments, setFailedPayments] = useState<FailedPaymentItem[]>([]);
  const [upcomingRenewals, setUpcomingRenewals] = useState<RenewalItem[]>([]);
  const [liveInvoices, setLiveInvoices] = useState<any[]>([]);
  const [marginEdit, setMarginEdit] = useState<{ id: string; companyName: string; marginPercent: number } | null>(null);

  // Subscriptions Filter & Search
  const [subStatusFilter, setSubStatusFilter] = useState<string>('all');
  const [subSearchQuery, setSubSearchQuery] = useState('');
  const debouncedSubSearch = useDebouncedValue(subSearchQuery, 280);
  const [subPage, setSubPage] = useState(1);
  const [subTotalPages, setSubTotalPages] = useState(1);
  const [subTotal, setSubTotal] = useState(0);
  const [selectedSubIds, setSelectedSubIds] = useState<string[]>([]);

  // Credits & Refunds Modals
  const [isIssueCreditOpen, setIsIssueCreditOpen] = useState(false);
  const [issueCreditData, setIssueCreditData] = useState({
    userId: '',
    customerEmail: '',
    amountInr: 0,
    type: 'promo' as CreditLedgerItem['type'],
    description: '',
  });

  // Resellers Modals
  const [isCreateResellerOpen, setIsCreateResellerOpen] = useState(false);
  const [newResellerData, setNewResellerData] = useState({
    companyName: '',
    contactEmail: '',
    marginPercent: 20,
    creditLimitInr: 10000,
    gstNumber: '',
    jurisdiction: 'IN',
  });
  const [viewingReseller, setViewingReseller] = useState<ResellerItem | null>(null);
  const [payoutForm, setPayoutForm] = useState({
    grossInr: 1000,
    tdsInr: 100,
    gstInr: 0,
    resellerInvoiceNo: '',
    bankUtr: '',
    note: 'Monthly commission settlement',
  });
  const [repaymentForm, setRepaymentForm] = useState({
    amountInr: 0,
    bankUtr: '',
    note: 'Wholesale credit repayment received',
  });

  // Subscription Action Modal
  const [actionSubscription, setActionSubscription] = useState<SubscriptionItem | null>(null);
  const [pendingAction, setPendingAction] = useState<'upgrade' | 'downgrade' | 'cancel' | 'pause' | 'resume' | null>(null);
  const [actionPlanId, setActionPlanId] = useState('vps-standard');
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerBody, setOfferBody] = useState('');

  // Tax & Compliance State
  const [taxPeriod, setTaxPeriod] = useState(() => {
    const d = new Date();
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
  const [taxStateFilter, setTaxStateFilter] = useState('all');
  const [invoiceSeriesPrefix, setInvoiceSeriesPrefix] = useState('VH');
  const [nextInvoiceNum, setNextInvoiceNum] = useState(1);
  const [invoiceSeriesFy, setInvoiceSeriesFy] = useState('2026-27');

  useEffect(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t && BILLING_TABS.includes(t as BillingTab)) setActiveTab(t as BillingTab);
    } catch {
      /* ignore */
    }
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch Live Data on mount if APIs are responding
  const refreshBillingData = async () => {
    setIsLoading(true);
    setLoadErrors([]);
    try {
      const failed: string[] = [];
      const [subRes, credRes, invRes, txRes, resRes] = await Promise.all([
        fetch(`/api/admin/billing/subscriptions?limit=20&page=${subPage}&status=${encodeURIComponent(subStatusFilter)}&search=${encodeURIComponent(debouncedSubSearch)}`),
        fetch('/api/admin/billing/credits?limit=50'),
        adminFetch('get-invoices'),
        adminFetch('get-transactions'),
        adminFetch('list-resellers'),
      ]);

      // 1. Live Subscriptions
      if (!subRes.ok) failed.push('subscriptions');
      if (subRes.ok) {
        const json = await subRes.json();
        if (Array.isArray(json.subscriptions)) {
          const mapped: SubscriptionItem[] = json.subscriptions.map((s: any) => ({
            id: s.id,
            userId: s.user_id,
            customerEmail: s.user_email || (s.user_id ? `${String(s.user_id).slice(0, 8)}…` : '—'),
            customerName: s.customer_name || s.plan_name || '—',
            planId: s.plan_id,
            planName: s.hosting_plans?.name || s.plan_name || s.plan_id,
            status: s.status,
            billingCycle: s.billing_cycle,
            mrrPaise: (() => {
              const period = subscriptionDisplayPaise(s) || Number(s.next_invoice_amount_paise) || 0;
              return s.billing_cycle === 'annual' ? Math.round(period / 12) : period;
            })(),
            periodStart: s.created_at?.slice(0, 10) || '—',
            periodEnd: s.current_period_end?.slice(0, 10) || '—',
            razorpaySubscriptionId: s.razorpay_subscription_id,
            cancelAtPeriodEnd: s.auto_renew === false,
          }));
          setSubscriptions(mapped);
          setSubTotalPages(Math.max(1, Number(json.pagination?.totalPages || 1)));
          setSubTotal(Number(json.pagination?.total || mapped.length));
          setSubStats({
            totalMrrPaise: Number(json.stats?.totalMrrPaise || 0),
            activeCount: Number(json.stats?.activeCount || 0),
            pastDueCount: Number(json.stats?.pastDueCount || 0),
            trialingCount: Number(json.stats?.trialingCount || 0),
          });

          const now = Date.now();
          const week = now + 7 * 24 * 60 * 60 * 1000;
          setUpcomingRenewals(
            json.subscriptions
              .filter((s: any) => {
                if (s.status !== 'active') return false;
                const raw = s.current_period_end;
                if (!raw) return false;
                const t = new Date(raw).getTime();
                return Number.isFinite(t) && t >= now && t <= week;
              })
              .slice(0, 12)
              .map((s: any) => ({
                id: s.id,
                customerEmail: s.user_email || (s.user_id ? `${String(s.user_id).slice(0, 8)}…` : '—'),
                planName: s.plan_name || s.hosting_plans?.name || '—',
                renewalDate: String(s.current_period_end).slice(0, 10),
                amountPaise: subscriptionDisplayPaise(s) || Number(s.next_invoice_amount_paise) || 0,
                autoRenew: Boolean(s.auto_renew),
              }))
          );
        }
      }

      // 2. Live Credits
      if (!credRes.ok) failed.push('credits');
      if (credRes.ok) {
        const json = await credRes.json();
        if (Array.isArray(json.ledger)) {
          const mappedLedger: CreditLedgerItem[] = json.ledger.map((l: any) => ({
            id: l.id,
            userId: l.user_id,
            customerEmail: l.user_email || (l.user_id ? `${String(l.user_id).slice(0, 8)}…` : '—'),
            amountPaise: l.amount_paise,
            balanceAfterPaise: l.balance_after_paise,
            type: l.type,
            description: l.description,
            referenceId: l.reference_id,
            createdAt: l.created_at,
          }));
          setCreditLedger(mappedLedger);
        }
        if (Array.isArray(json.balances)) {
          const mappedBalances: CustomerCreditBalance[] = json.balances.map((b: any) => ({
            userId: b.user_id,
            customerEmail: b.user_email || (b.user_id ? `${String(b.user_id).slice(0, 8)}…` : '—'),
            customerName: b.customer_name || '—',
            balancePaise: b.balance_paise,
            lifetimeCreditedPaise: b.lifetime_credited_paise,
            updatedAt: b.updated_at,
          }));
          setBalances(mappedBalances);
        }
        if (json.summary?.totalCreditsOutstandingPaise != null) {
          setCreditOutstandingPaise(Number(json.summary.totalCreditsOutstandingPaise) || 0);
        }
      }

      // 3. Live Invoices for GST-R1 Compliance & Unpaid monitoring
      if (!invRes.ok) failed.push('invoices');
      if (invRes.ok) {
        const invJson = await invRes.json();
        const rows = invJson.data || [];
        setLiveInvoices(rows);
        // Sequence preview from highest invoice_number when present — never invent +483
        const nums = rows
          .map((r: { invoice_number?: string | number }) => Number(String(r.invoice_number || '').replace(/\D/g, '')))
          .filter((n: number) => Number.isFinite(n) && n > 0);
        setNextInvoiceNum(nums.length ? Math.max(...nums) + 1 : rows.length + 1);
      }

      // 5. Live Failed / Pending Transactions
      if (!txRes.ok) failed.push('transactions');
      if (txRes.ok) {
        const txJson = await txRes.json();
        const failed = (txJson.data || []).filter((t: any) => ['failed', 'rejected', 'overdue'].includes(String(t.status || '').toLowerCase()));
        setFailedPayments(
          failed.slice(0, 10).map((t: any) => ({
            id: t.id,
            customerEmail: t.customer_email || `user-${String(t.user_id || '').slice(0, 6)}`,
            amountPaise: t.amount_paise != null
              ? Math.round(Number(t.amount_paise) || 0)
              : Math.round(Number(t.amount_inr || t.amount || 0) * 100),
            reason: t.notes || t.gateway_error || `Status: ${t.status}`,
            date: String(t.created_at || '').slice(0, 10),
            invoiceId: t.invoice_id || '—',
            orderId: String(t.order_id || ''),
            gateway: t.gateway || t.payment_method || 'razorpay',
          }))
        );
      }

      // 6. Live resellers (dual-track caches)
      if (!resRes.ok) failed.push('resellers');
      if (resRes.ok) {
        const resJson = await resRes.json();
        const rows = resJson.resellers || [];
        if (Array.isArray(rows)) {
          setResellers(
            rows.map((r: Record<string, unknown>) => {
              const commission = Number(r.commission_payable_paise ?? r.earned_commission_paise ?? 0);
              return {
                id: String(r.id),
                userId: String(r.user_id || ''),
                companyName: String(r.company_name || 'Reseller'),
                contactEmail: String(r.contact_email || ''),
                marginPercent: Number(r.margin_percent || 0),
                creditLimitPaise: Number(r.credit_limit_paise || 0),
                creditUsedPaise: Number(r.credit_used_paise || 0),
                commissionPayablePaise: commission,
                balancePaise: Number(r.balance_paise || 0),
                customerCount: Number(r.customer_count || 0),
                earnedCommissionPaise: commission,
                status: (r.status as ResellerItem['status']) || 'pending',
                settlementMode: String(r.settlement_mode || 'commission_payout'),
                gstNumber: String(r.gst_number || r.tax_id || ''),
                createdAt: String(r.created_at || '').slice(0, 10),
              } satisfies ResellerItem;
            })
          );
        }
      }

      setLoadErrors(failed);
      showToast(failed.length ? `Billing loaded with failed sources: ${failed.join(', ')}` : 'Billing data synced with live control plane');
    } catch (e) {
      console.warn('Using baseline billing state:', e);
      setLoadErrors(['billing']);
      showToast('Billing data could not be loaded');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setSubPage(1);
  }, [debouncedSubSearch, subStatusFilter]);

  useEffect(() => {
    refreshBillingData();
  }, [subPage, debouncedSubSearch, subStatusFilter]);

  useEffect(() => {
    void adminFetch('get-invoice-series', {}).then(async (res) => {
      const json = await res.json().catch(() => ({}));
      const series = (json as { series?: { prefix?: string; fy?: string; next_seq?: number } }).series;
      if (!res.ok || !series) return;
      if (series.prefix) setInvoiceSeriesPrefix(series.prefix);
      if (series.fy) setInvoiceSeriesFy(series.fy);
      if (series.next_seq) setNextInvoiceNum(series.next_seq);
    });
  }, []);

  // --- OVERVIEW AGGREGATES ---
  const overviewMetrics = useMemo(() => {
    const activeSubs = subscriptions.filter(s => s.status === 'active');
    const totalMrrInr = (subStats.totalMrrPaise || 0) / 100;

    const totalArrInr = totalMrrInr * 12;

    const totalCreditsOutstandingInr = creditOutstandingPaise / 100;

    const uniqueCustomers = subStats.activeCount || new Set(subscriptions.map(s => s.userId).filter(Boolean)).size;
    const arpuInr = uniqueCustomers > 0 ? Math.round(totalMrrInr / uniqueCustomers) : 0;

    return {
      totalMrrInr,
      totalArrInr,
      totalCreditsOutstandingInr,
      arpuInr,
      activeSubsCount: subStats.activeCount,
      pastDueCount: subStats.pastDueCount,
      trialingCount: subStats.trialingCount,
    };
  }, [subscriptions, subStats, creditOutstandingPaise]);

  const productRevenueData = useMemo(() => {
    const byPlan = new Map<string, number>();
    for (const s of subscriptions.filter((x) => x.status === 'active')) {
      byPlan.set(s.planName, (byPlan.get(s.planName) || 0) + s.mrrPaise / 100);
    }
    const total = [...byPlan.values()].reduce((a, b) => a + b, 0) || 1;
    const colors = [
      'from-blue-500 to-indigo-600',
      'from-cyan-500 to-blue-500',
      'from-purple-500 to-pink-500',
      'from-emerald-500 to-teal-500',
      'from-amber-500 to-orange-500',
      'from-sky-400 to-cyan-600',
    ];
    return [...byPlan.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, revenueInr], idx) => ({
        name,
        share: Math.round((revenueInr / total) * 100),
        revenueInr: Math.round(revenueInr),
        trend: 'from live subscriptions',
        color: colors[idx % colors.length],
      }));
  }, [subscriptions]);

  const taxSummary = useMemo(
    () => summarizeAdminBillingTax(liveInvoices, { taxPeriod }),
    [liveInvoices, taxPeriod]
  );

  // Filtered Subscriptions
  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter(sub => {
      const matchesStatus = subStatusFilter === 'all' || sub.status === subStatusFilter;
      const q = subSearchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        sub.customerEmail.toLowerCase().includes(q) ||
        sub.customerName.toLowerCase().includes(q) ||
        sub.planName.toLowerCase().includes(q) ||
        sub.id.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [subscriptions, subStatusFilter, subSearchQuery]);

  // Handle Subscription Actions — API only, never optimistic fake success
  const handleExecuteSubscriptionAction = async () => {
    if (!actionSubscription || !pendingAction) return;

    try {
      const res = await fetch('/api/admin/billing/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: pendingAction,
          subscriptionId: actionSubscription.id,
          planId: pendingAction === 'upgrade' || pendingAction === 'downgrade' ? actionPlanId : undefined,
          reason: `Admin manual ${pendingAction} applied via Billing Control Panel`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || `Subscription ${pendingAction} failed`);
        return;
      }
      showToast(json.serviceNote ? `${pendingAction}: ${json.serviceNote}` : `Subscription ${actionSubscription.id} updated: ${pendingAction}`);
      await refreshBillingData();
    } catch {
      showToast('Subscription update failed — network or server error');
    } finally {
      setActionSubscription(null);
      setPendingAction(null);
    }
  };

  const handleIssueCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = Math.round(Number(issueCreditData.amountInr) * 100);
    if (!issueCreditData.userId.trim()) {
      showToast('Customer user id is required');
      return;
    }
    if (!paise || paise <= 0) {
      showToast('Please enter a valid credit amount');
      return;
    }

    try {
      const res = await fetch('/api/admin/billing/credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: issueCreditData.userId.trim(),
          amountPaise: paise,
          type: issueCreditData.type,
          description: issueCreditData.description || `Admin manual credit (${issueCreditData.type})`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'Credit issue failed');
        return;
      }
      showToast(`Issued ₹${issueCreditData.amountInr} credit`);
      setIsIssueCreditOpen(false);
      setIssueCreditData({ userId: '', customerEmail: '', amountInr: 0, type: 'promo', description: '' });
      await refreshBillingData();
    } catch {
      showToast('Credit issue failed — network or server error');
    }
  };

  // Handle Create Reseller Submit — GSTIN required for partner/reseller program
  const handleCreateResellerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResellerData.companyName || !newResellerData.contactEmail) {
      showToast('Company name and contact email are required');
      return;
    }

    const { validatePartnerTax } = await import('@/lib/partners/taxIdentity');
    const gstCheck = validatePartnerTax({
      jurisdiction: newResellerData.jurisdiction || 'IN',
      taxId: newResellerData.gstNumber,
    });
    if (!gstCheck.ok) {
      showToast(gstCheck.error);
      return;
    }

    const res = await adminFetch('create-reseller', {
      company_name: newResellerData.companyName,
      contact_email: newResellerData.contactEmail,
      margin_percent: Number(newResellerData.marginPercent) || 20,
      credit_limit_inr: Number(newResellerData.creditLimitInr) || 10000,
      jurisdiction: gstCheck.jurisdiction,
      tax_id: gstCheck.taxId,
      gst_number: gstCheck.gstNumber || '',
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast((err as { error?: string }).error || 'Failed to create reseller');
      return;
    }

    const data = await res.json().catch(() => ({}));
    const row = (data as { reseller?: Record<string, unknown> }).reseller;
    const created: ResellerItem = {
      id: String(row?.id || ''),
      userId: String(row?.user_id || ''),
      companyName: String(row?.company_name || newResellerData.companyName),
      contactEmail: String(row?.contact_email || newResellerData.contactEmail),
      marginPercent: Number(row?.margin_percent ?? newResellerData.marginPercent) || 20,
      creditLimitPaise: Number(row?.credit_limit_paise) || Math.round(Number(newResellerData.creditLimitInr) * 100),
      creditUsedPaise: Number(row?.credit_used_paise) || 0,
      commissionPayablePaise: Number(row?.commission_payable_paise) || 0,
      balancePaise: Number(row?.balance_paise) || 0,
      customerCount: 0,
      earnedCommissionPaise: Number(row?.commission_payable_paise) || 0,
      status: (row?.status as ResellerItem['status']) || 'active',
      settlementMode: String(row?.settlement_mode || 'commission_payout'),
      gstNumber: gstCheck.taxId,
      createdAt: String(row?.created_at || new Date().toISOString()).slice(0, 10),
    };

    if (!created.id) {
      showToast('Reseller was created but the id was not returned. Refresh the list.');
      await refreshBillingData();
      setIsCreateResellerOpen(false);
      return;
    }
    setResellers(prev => [created, ...prev]);
    setIsCreateResellerOpen(false);
    showToast(`Reseller partner authorized for ${created.companyName}`);
    setNewResellerData({
      companyName: '',
      contactEmail: '',
      marginPercent: 20,
      creditLimitInr: 10000,
      gstNumber: '',
      jurisdiction: 'IN',
    });
  };

  // Handle Export Subscriptions CSV
  const handleExportSubscriptionsCsv = () => {
    const headers = ['Subscription ID', 'Customer Name', 'Email', 'Plan', 'Status', 'Billing Cycle', 'MRR (INR)', 'Period Start', 'Period End'];
    const rows = deskSubscriptions.filtered.map(s => [
      s.id,
      `"${s.customerName.replace(/"/g, '""')}"`,
      s.customerEmail,
      `"${s.planName.replace(/"/g, '""')}"`,
      s.status,
      s.billingCycle,
      (s.mrrPaise / 100).toFixed(2),
      s.periodStart,
      s.periodEnd,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `vaulthost_subscriptions_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Subscriptions CSV downloaded');
  };

  // Handle Export GST-R1 CSV — live hosting_invoices only (S-01). Never fabricate sample rows.
  const handleExportGstCsv = async () => {
    try {
      const res = await adminFetch('export-gstr1', {
        taxPeriod,
        seriesPrefix: invoiceSeriesPrefix,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'GST export failed');
        return;
      }
      const csv = typeof json.csv === 'string' ? json.csv : '';
      const count = Number(json.summary?.count ?? 0);
      if (!csv || count === 0) {
        showToast(json.message || `No paid invoices for ${taxPeriod} — empty export (not demo data)`);
        return;
      }
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `GSTR1_VaultHost_${taxPeriod || 'all'}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`GST-R1 export generated (${count} rows) for ${taxPeriod || 'all periods'}`);
    } catch {
      showToast('GST export failed');
    }
  };

  const getStatusBadge = (status: SubscriptionItem['status']) => {
    switch (status) {
      case 'active':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>Active</span>;
      case 'trialing':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20"><Clock className="w-3 h-3 text-amber-400" />Trialing</span>;
      case 'past_due':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20"><AlertCircle className="w-3 h-3 text-rose-400" />Past Due</span>;
      case 'paused':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-500/10 text-zinc-400 border border-zinc-500/20"><Pause className="w-3 h-3 text-zinc-400" />Paused</span>;
      case 'cancelled':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-800 text-zinc-400 border border-zinc-700"><X className="w-3 h-3 text-zinc-400" />Cancelled</span>;
      default:
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-muted-foreground">{status}</span>;
    }
  };

  const deskSubscriptions = useAutoDesk(filteredSubscriptions, 'subscriptions', { source: subscriptions, skip: ['status'] });
  const deskCreditBalances = useAutoDesk(balances, 'credit-balances', { source: balances, local: true });
  const deskCreditLedger = useAutoDesk(creditLedger, 'credit-ledger', { source: creditLedger, local: true });
  const deskBillingResellers = useAutoDesk(resellers, 'billing-resellers', { source: resellers, local: true });
  return (
    <div className="space-y-6 text-text-primary-v4">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 bg-ink-surface-2 border border-signal/40 text-text-primary-v4 px-4 py-3 rounded-lg shadow-2xl animate-fade-in text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-signal shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-signal bg-signal/10 px-2 py-0.5 rounded border border-signal/20">
              Cloud Control Plane
            </span>
            <span className="text-[11px] text-text-muted-v4 font-mono">WHMCS & CSP Unified Engine</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary-v4 flex items-center gap-2">
            Centralized Billing & Metering Hub
          </h1>
          <p className="text-xs text-text-secondary-v4 mt-0.5">
            Real-time usage metering, recurring subscriptions, prepaid credits, reseller margins, and automated GST compliance.
          </p>
        </div>

        {loadErrors.length ? (
          <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            These billing sources failed to load: {loadErrors.join(', ')}. Empty slices are not a quiet ledger.
            <button type="button" className="ml-2 underline" onClick={() => void refreshBillingData()}>Retry</button>
          </div>
        ) : null}

        <div className="flex items-center gap-2.5">
          <button
            onClick={refreshBillingData}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-ink-surface border border-hairline hover:border-hairline-2 text-xs font-medium text-text-primary-v4 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-signal' : ''}`} />
            Sync Ledger
          </button>
          <button
            onClick={() => setIsIssueCreditOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-signal text-black hover:bg-signal/90 text-xs font-semibold shadow-sm transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Issue Credit
          </button>
        </div>
      </div>

      {/* Top Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-hairline overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'overview', label: 'Revenue Overview', icon: TrendingUp },
          { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard, count: subscriptions.length },
          { id: 'credits', label: 'Credits & Adjustments', icon: Wallet, count: creditLedger.length },
          { id: 'resellers', label: 'Resellers & Partners', icon: Building2, count: resellers.length },
          { id: 'tax', label: 'Tax & Compliance (GST)', icon: FileText },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                const next = tab.id as BillingTab;
                setActiveTab(next);
                try {
                  const url = new URL(window.location.href);
                  url.searchParams.set('tab', next);
                  window.history.replaceState({}, '', url.pathname + url.search);
                } catch {
                  /* ignore */
                }
              }}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-t-md transition-all whitespace-nowrap border-b-2 ${
                isActive
                  ? 'border-signal text-signal bg-signal/5'
                  : 'border-transparent text-text-secondary-v4 hover:text-text-primary-v4 hover:bg-ink-surface/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  isActive ? 'bg-signal/20 text-signal' : 'bg-ink-surface text-text-muted-v4'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: OVERVIEW */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-fade-in">
          {/* Revenue KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <PanelCard className="p-4 bg-ink border border-hairline relative overflow-hidden">
              <div className="flex items-center justify-between text-xs text-text-muted-v4 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px]">Monthly Recurring Revenue</span>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold font-mono text-text-primary-v4">
                ₹{overviewMetrics.totalMrrInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-text-muted-v4">Live from active subscriptions</span>
                <span className="text-text-muted-v4 font-mono">{overviewMetrics.activeSubsCount} active contracts</span>
              </div>
            </PanelCard>

            <PanelCard className="p-4 bg-ink border border-hairline relative overflow-hidden">
              <div className="flex items-center justify-between text-xs text-text-muted-v4 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px]">Annual Run Rate (ARR)</span>
                <IndianRupee className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="text-2xl font-bold font-mono text-text-primary-v4">
                ₹{overviewMetrics.totalArrInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-text-muted-v4">MRR × 12 (not a forecast)</span>
                <span className="text-text-muted-v4 font-mono">Derived</span>
              </div>
            </PanelCard>

            <PanelCard className="p-4 bg-ink border border-hairline relative overflow-hidden">
              <div className="flex items-center justify-between text-xs text-text-muted-v4 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px]">Credits Outstanding</span>
                <Wallet className="w-4 h-4 text-purple-400" />
              </div>
              <div className="text-2xl font-bold font-mono text-text-primary-v4">
                ₹{overviewMetrics.totalCreditsOutstandingInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-text-muted-v4">Prepaid Client Liabilities</span>
                <span className="text-purple-400 font-mono font-medium">{balances.length} funded wallets</span>
              </div>
            </PanelCard>

            <PanelCard className="p-4 bg-ink border border-hairline relative overflow-hidden">
              <div className="flex items-center justify-between text-xs text-text-muted-v4 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px]">Avg Revenue Per User</span>
                <Users className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold font-mono text-text-primary-v4">
                ₹{overviewMetrics.arpuInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-text-muted-v4">MRR ÷ unique customers</span>
                <span className="text-text-muted-v4 font-mono">Computed</span>
              </div>
            </PanelCard>
          </div>

          {/* Revenue by Product Breakdown — Custom CSS Bar Chart */}
          <div className="p-5 rounded-lg bg-ink border border-hairline shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-text-primary-v4 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-signal" />
                  Revenue Breakdown by Infrastructure Vertical
                </h3>
                <p className="text-[11px] text-text-secondary-v4 mt-0.5">
                  From active <span className="font-mono text-signal">hosting_orders</span> / subscription MRR — not usage telemetry
                </p>
              </div>
              <span className="text-xs font-mono text-text-muted-v4">
                Total tracked: ₹{overviewMetrics.totalMrrInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })} / mo
              </span>
            </div>

            <div className="space-y-3 pt-2">
              {!productRevenueData.length && (
                <p className="text-xs text-text-muted-v4">No active subscriptions loaded — revenue mix stays empty.</p>
              )}
              {productRevenueData.map((item, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-text-secondary-v4 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-signal"></span>
                      {item.name}
                    </span>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="text-text-muted-v4 text-[11px]">{item.trend}</span>
                      <span className="font-semibold text-text-primary-v4">
                        ₹{item.revenueInr.toLocaleString('en-IN')}
                      </span>
                      <span className="text-text-muted-v4 text-[11px] w-10 text-right">
                        ({item.share}%)
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-ink-surface-2 rounded-full h-2.5 overflow-hidden border border-hairline">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${item.color} transition-all duration-700`}
                      style={{ width: `${item.share}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Renewal Alerts & Failed Payments Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Upcoming Renewals Panel */}
            <div className="p-4 rounded-lg bg-ink border border-hairline space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary-v4">
                    Upcoming Renewals (Next 7 Days)
                  </h3>
                </div>
                {upcomingRenewals.length > 5 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    High Volume ({upcomingRenewals.length})
                  </span>
                )}
              </div>

              <div className="divide-y divide-hairline">
                {!upcomingRenewals.length && (
                  <p className="py-3 text-xs text-text-muted-v4">No renewals in the next 7 days.</p>
                )}
                {upcomingRenewals.slice(0, 5).map(rn => (
                  <div key={rn.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="space-y-0.5">
                      <p className="font-medium text-text-primary-v4">{rn.customerEmail}</p>
                      <p className="text-[11px] text-text-muted-v4">{rn.planName}</p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="font-semibold text-text-primary-v4">₹{(rn.amountPaise / 100).toLocaleString('en-IN')}</p>
                      <p className="text-[10px] text-cyan-400">{rn.renewalDate}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Failed Payments Requiring Action */}
            <div className="p-4 rounded-lg bg-ink border border-rose-500/20 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                    Failed Payments Requiring Action
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  {failedPayments.length} Pending
                </span>
              </div>

              <div className="divide-y divide-hairline">
                {!failedPayments.length && (
                  <p className="py-3 text-xs text-text-muted-v4">No past_due / failed payment rows right now.</p>
                )}
                {failedPayments.map(fp => (
                  <div key={fp.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="space-y-0.5">
                      <p className="font-medium text-text-primary-v4">{fp.customerEmail}</p>
                      <p className="text-[11px] font-mono text-rose-400/90">{fp.reason} · {fp.gateway}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-rose-400">
                        ₹{(fp.amountPaise / 100).toLocaleString('en-IN')}
                      </span>
                      <button
                        onClick={async () => {
                          const res = await adminFetch('retry-failed-payment', {
                            transactionId: fp.id,
                            orderId: fp.orderId || undefined,
                          });
                          const json = await res.json().catch(() => ({}));
                          if (!res.ok) {
                            showToast((json as { error?: string }).error || 'Could not create a collection link');
                            return;
                          }
                          const url = (json as { shortUrl?: string }).shortUrl;
                          showToast(url ? `Payment link ready: ${url}` : 'Collection link created');
                          if (url) window.open(url, '_blank', 'noopener,noreferrer');
                        }}
                        className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-[11px] border border-rose-500/30 transition-colors"
                        title="Create a Razorpay payment link"
                      >
                        Collect
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: SUBSCRIPTIONS (WHMCS LIFECYCLE MANAGEMENT) */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'subscriptions' && (
        <div className="space-y-4 animate-fade-in">
          {/* Controls bar */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted-v4" />
                <input
                  type="text"
                  placeholder="Search customer email, plan, or subscription ID..."
                  value={subSearchQuery}
                  onChange={e => setSubSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-md bg-ink-surface border border-hairline text-xs focus:outline-none focus:border-signal text-text-primary-v4 placeholder:text-text-muted-v4"
                />
              </div>

              <select
                value={subStatusFilter}
                onChange={e => setSubStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-md bg-ink-surface border border-hairline text-xs focus:outline-none focus:border-signal text-text-primary-v4"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="trialing">Trialing</option>
                <option value="past_due">Past Due</option>
                <option value="paused">Paused</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExportSubscriptionsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-ink-surface border border-hairline hover:border-hairline-2 text-xs font-medium text-text-primary-v4 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              {canDiagnostics ? (
              <button
                onClick={async () => {
                  if (!window.confirm('Send renewal reminders for due subscriptions?')) return;
                  const res = await adminFetch('run-renewal-reminders', {});
                  const json = await res.json().catch(() => ({}));
                  if (res.ok) {
                    showToast(
                      `Renewal collector: scanned ${json.scanned ?? 0}, sent ${json.sent ?? 0}, skipped ${json.skipped ?? 0}`
                    );
                  } else {
                    showToast(json.error || 'Renewal reminder run failed');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-ink-surface border border-hairline hover:border-hairline-2 text-xs font-medium text-text-primary-v4 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                Send Reminders
              </button>
              ) : null}
              {canInvoice ? (
              <button
                onClick={async () => {
                  if (!window.confirm('Expire subscriptions whose term has ended?')) return;
                  const res = await adminFetch('expire-due-subscriptions', {});
                  const json = await res.json().catch(() => ({}));
                  if (res.ok) {
                    showToast(
                      `Expiry collector: scanned ${json.scanned ?? 0}, expired ${json.expired ?? 0}, suspended ${json.suspended ?? 0}`
                    );
                    await refreshBillingData();
                  } else {
                    showToast(json.error || 'Expiry collector failed');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-ink-surface border border-hairline hover:border-hairline-2 text-xs font-medium text-text-primary-v4 transition-colors"
              >
                Expire ended terms
              </button>
              ) : null}
              <button
                onClick={() => setOfferOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-ink-surface border border-hairline hover:border-hairline-2 text-xs font-medium text-text-primary-v4 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Publish offer
              </button>
            </div>
          </div>

          {/* Subscriptions Table */}
          <div className="rounded-lg bg-ink border border-hairline overflow-x-auto shadow-sm">
            <AutoToolbar desk={deskSubscriptions} noSearch />
            <table className="w-full text-left text-xs">
              <thead className="bg-ink-surface border-b border-hairline text-text-muted-v4 font-medium">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Plan / Tier</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">MRR (INR)</th>
                  <th className="px-4 py-3">Billing Cycle</th>
                  <th className="px-4 py-3">Current Period</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {filteredSubscriptions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-text-muted-v4">
                      No subscriptions match the selected criteria.
                    </td>
                  </tr>
                ) : (
                  deskSubscriptions.visible.map(sub => (
                    <tr key={sub.id} className="hover:bg-ink-surface/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-text-primary-v4">{sub.customerName}</div>
                        <div className="text-[11px] text-text-muted-v4 font-mono">{sub.customerEmail}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-text-secondary-v4">
                        {sub.planName}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {getStatusBadge(sub.status)}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-text-primary-v4">
                        ₹{(sub.mrrPaise / 100).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 capitalize text-text-secondary-v4">
                        {sub.billingCycle}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-text-muted-v4">
                        {sub.periodStart} → {sub.periodEnd}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            title="Upgrade / Scale Up"
                            onClick={() => {
                              setActionSubscription(sub);
                              setActionPlanId(sub.planId || 'vps-standard');
                              setPendingAction('upgrade');
                            }}
                            className="p-1 rounded hover:bg-ink-surface text-cyan-400 hover:text-cyan-300"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                          {sub.status === 'paused' ? (
                            <button
                              title="Resume Subscription"
                              onClick={() => {
                                setActionSubscription(sub);
                                setPendingAction('resume');
                              }}
                              className="p-1 rounded hover:bg-ink-surface text-emerald-400 hover:text-emerald-300"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              title="Pause Subscription"
                              onClick={() => {
                                setActionSubscription(sub);
                                setPendingAction('pause');
                              }}
                              className="p-1 rounded hover:bg-ink-surface text-amber-400 hover:text-amber-300"
                            >
                              <Pause className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            title="Change plan"
                            onClick={() => {
                              setActionSubscription(sub);
                              setActionPlanId(sub.planId || 'vps-standard');
                              setPendingAction('downgrade');
                            }}
                            className="p-1 rounded hover:bg-ink-surface text-text-secondary-v4 hover:text-text-primary-v4"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Cancel Subscription"
                            onClick={() => {
                              setActionSubscription(sub);
                              setPendingAction('cancel');
                            }}
                            className="p-1 rounded hover:bg-ink-surface text-rose-400 hover:text-rose-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <DeskPager desk={deskSubscriptions} />
          </div>
          <div className="flex items-center justify-between text-xs text-text-muted-v4">
            <span>{subTotal} subscription{subTotal === 1 ? '' : 's'} · page {subPage} of {subTotalPages}</span>
            <div className="flex gap-2">
              <button type="button" disabled={subPage <= 1} onClick={() => setSubPage((p) => Math.max(1, p - 1))} className="px-3 py-1.5 rounded-md border border-hairline disabled:opacity-40">Previous</button>
              <button type="button" disabled={subPage >= subTotalPages} onClick={() => setSubPage((p) => p + 1)} className="px-3 py-1.5 rounded-md border border-hairline disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: CREDITS & REFUNDS */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'credits' && (
        <div className="space-y-6 animate-fade-in">
          {/* Top Actions & Wallet Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <PanelCard className="p-4 bg-ink border border-hairline">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4">
                Total Prepaid Client Balance
              </span>
              <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
                ₹{(balances.reduce((acc, b) => acc + b.balancePaise, 0) / 100).toLocaleString('en-IN')}
              </div>
              <p className="text-[11px] text-text-muted-v4 mt-1">Available for automatic metered deductions</p>
            </PanelCard>

            <PanelCard className="p-4 bg-ink border border-hairline">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4">
                Promotional Grants Issued
              </span>
              <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
                ₹{(creditLedger.filter(c => c.type === 'promo').reduce((acc, c) => acc + c.amountPaise, 0) / 100).toLocaleString('en-IN')}
              </div>
              <p className="text-[11px] text-text-muted-v4 mt-1">Non-cash promotional credits</p>
            </PanelCard>

            <PanelCard className="p-4 bg-ink border border-hairline flex flex-col justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4">
                Prepaid Wallet Engine
              </span>
              <div className="flex items-center gap-2 mt-2">
                <button
                  onClick={() => setIsIssueCreditOpen(true)}
                  className="flex-1 py-1.5 px-3 rounded bg-signal text-black text-xs font-semibold hover:bg-signal/90 transition-all text-center"
                >
                  Issue Credit
                </button>
                <button
                  onClick={() => {
                    setIssueCreditData({
                      userId: '',
                      customerEmail: '',
                      amountInr: 0,
                      type: 'topup',
                      description: 'Prepaid Wallet Manual Top-up',
                    });
                    setIsIssueCreditOpen(true);
                  }}
                  className="flex-1 py-1.5 px-3 rounded bg-ink-surface border border-hairline hover:border-hairline-2 text-xs font-medium text-text-primary-v4 text-center"
                >
                  Add Balance
                </button>
              </div>
            </PanelCard>
          </div>

          {/* Credit Balances per Customer */}
          <div className="p-4 rounded-lg bg-ink border border-hairline space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary-v4 flex items-center gap-2">
              <Users className="w-4 h-4 text-signal" />
              Customer Credit Balances
            </h3>
            <div className="overflow-x-auto">
              <AutoToolbar desk={deskCreditBalances} />
              <table className="w-full text-left text-xs">
                <thead className="bg-ink-surface border-b border-hairline text-text-muted-v4">
                  <tr>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Prepaid Balance</th>
                    <th className="px-4 py-2.5">Lifetime Credited</th>
                    <th className="px-4 py-2.5">Last Updated</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {deskCreditBalances.visible.map(b => (
                    <tr key={b.userId} className="hover:bg-ink-surface/40">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-text-primary-v4">{b.customerName}</div>
                        <div className="text-[11px] font-mono text-text-muted-v4">{b.customerEmail}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono font-bold text-emerald-400">
                        ₹{(b.balancePaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-text-secondary-v4">
                        ₹{(b.lifetimeCreditedPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-2.5 text-text-muted-v4 text-[11px]">
                        {new Date(b.updatedAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={() => {
                            setIssueCreditData({
                              userId: b.userId,
                              customerEmail: b.customerEmail,
                              amountInr: 1000,
                              type: 'topup',
                              description: 'Top-up customer wallet',
                            });
                            setIsIssueCreditOpen(true);
                          }}
                          className="px-2 py-1 rounded bg-ink-surface hover:bg-ink-surface-2 border border-hairline text-[11px] font-medium text-signal"
                        >
                          + Top Up
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <DeskPager desk={deskCreditBalances} />
            </div>
          </div>

          {/* Full Credit Ledger History */}
          <div className="p-4 rounded-lg bg-ink border border-hairline space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary-v4 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-purple-400" />
              Full Credit Ledger Audit Trail
            </h3>
            <div className="overflow-x-auto">
              <AutoToolbar desk={deskCreditLedger} />
              <table className="w-full text-left text-xs">
                <thead className="bg-ink-surface border-b border-hairline text-text-muted-v4">
                  <tr>
                    <th className="px-4 py-2.5">Date & Time</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5">Ref ID</th>
                    <th className="px-4 py-2.5 font-mono">Amount (INR)</th>
                    <th className="px-4 py-2.5 font-mono text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {deskCreditLedger.visible.map(c => {
                    const isPositive = c.amountPaise > 0;
                    return (
                      <tr key={c.id} className="hover:bg-ink-surface/40">
                        <td className="px-4 py-2.5 text-[11px] text-text-muted-v4 whitespace-nowrap">
                          {new Date(c.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text-primary-v4">
                          {c.customerEmail}
                        </td>
                        <td className="px-4 py-2.5 capitalize">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            c.type === 'topup' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                            c.type === 'promo' ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' :
                            c.type === 'refund' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' :
                            'bg-zinc-800 text-zinc-300'
                          }`}>
                            {c.type}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-text-secondary-v4 max-w-xs truncate">
                          {c.description}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-text-muted-v4">
                          {c.referenceId || '—'}
                        </td>
                        <td className={`px-4 py-2.5 font-mono font-semibold ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {isPositive ? '+' : ''}₹{(c.amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-medium text-text-primary-v4 text-right">
                          ₹{(c.balanceAfterPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <DeskPager desk={deskCreditLedger} />
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: RESELLERS & PARTNERS */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'resellers' && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center justify-between pb-2">
            <div>
              <h2 className="text-sm font-semibold text-text-primary-v4 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-signal" />
                Reseller & White-Label Partner Network
              </h2>
              <p className="text-xs text-text-secondary-v4 mt-0.5">
                Manage reseller margins, sub-accounts, credit lines, and commission payouts. Review applications and authorize the office on the partner desk.
              </p>
            </div>
            <button
              onClick={() => setIsCreateResellerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-signal text-black hover:bg-signal/90 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Onboard Reseller
            </button>
          </div>

          <div className="rounded-lg bg-ink border border-hairline overflow-x-auto shadow-sm">
            <AutoToolbar desk={deskBillingResellers} />
            <table className="w-full text-left text-xs">
              <thead className="bg-ink-surface border-b border-hairline text-text-muted-v4">
                <tr>
                  <th className="px-4 py-3">Company Name</th>
                  <th className="px-4 py-3">Margin %</th>
                  <th className="px-4 py-3">Credit used / limit</th>
                  <th className="px-4 py-3">Commission payable</th>
                  <th className="px-4 py-3">Sub-Customers</th>
                  <th className="px-4 py-3">Settlement</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {deskBillingResellers.visible.map(res => (
                  <tr key={res.id} className="hover:bg-ink-surface/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-text-primary-v4">{res.companyName}</div>
                      <div className="text-[11px] text-text-muted-v4 font-mono">{res.contactEmail} · GSTIN {res.gstNumber || 'MISSING'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-cyan-400">
                      {res.marginPercent.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary-v4">
                      ₹{(res.creditUsedPaise / 100).toLocaleString('en-IN')} / ₹{(res.creditLimitPaise / 100).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-400">
                      ₹{(res.commissionPayablePaise / 100).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-primary-v4">
                      {res.customerCount} accounts
                    </td>
                    <td className="px-4 py-3 font-mono text-signal text-[11px]">
                      {res.settlementMode || 'commission_payout'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        res.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                        'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                      }`}>
                        {res.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => setViewingReseller(res)}
                          className="px-2 py-1 rounded bg-ink-surface hover:bg-ink-surface-2 border border-hairline text-[11px] text-text-primary-v4"
                        >
                          View Sub-Accounts
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMarginEdit({
                              id: res.id,
                              companyName: res.companyName,
                              marginPercent: res.marginPercent,
                            })
                          }
                          className="p-1 rounded hover:bg-ink-surface text-text-muted-v4 hover:text-text-primary-v4"
                          title="Edit margin"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={deskBillingResellers} />
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 5: TAX & COMPLIANCE (INDIAN GST & INTERNATIONAL) */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'tax' && (
        <div className="space-y-6 animate-fade-in">
          {/* GST Header & Month Selector */}
          <div className="p-4 rounded-lg bg-ink border border-hairline flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-text-primary-v4">
                  GST Compliance Engine (SAC 998315 - Hosting & Cloud Infrastructure)
                </h3>
              </div>
              <p className="text-xs text-text-secondary-v4 mt-0.5">
                Totals use stored invoice tax and buyer-country tax profiles. India GST and export 0% GST are listed separately. Missing tax stays not stored. Settlement stays INR.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={taxPeriod}
                onChange={e => setTaxPeriod(e.target.value)}
                className="px-3 py-1.5 rounded-md bg-ink-surface border border-hairline text-xs font-mono focus:border-signal text-text-primary-v4"
              >
                {Array.from({ length: 12 }, (_, i) => {
                  const d = new Date();
                  d.setUTCDate(1);
                  d.setUTCMonth(d.getUTCMonth() - i);
                  const value = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
                  const label = d.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
                  return (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  );
                })}
              </select>

              <button
                onClick={handleExportGstCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Export GST-R1 CSV
              </button>
            </div>
          </div>

          {/* Tax Summary Cards — stored invoice tax / buyer-country profiles only */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <PanelCard className="p-4 bg-ink border border-hairline">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4">India taxable value</span>
              <div className="text-xl font-bold font-mono text-text-primary-v4 mt-1">
                ₹{taxSummary.indiaTaxableInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-text-muted-v4">
                {taxSummary.indiaCount} stored India GST invoice(s) · period {taxPeriod} · settlement {taxSummary.settlementCurrency}
              </span>
            </PanelCard>

            <PanelCard className="p-4 bg-ink border border-hairline">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4">India GST stored</span>
              <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
                ₹{taxSummary.indiaGstInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-text-muted-v4">{taxSummary.indiaProfileLabel} · from stored tax_amount</span>
            </PanelCard>

            <PanelCard className="p-4 bg-ink border border-hairline">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4">Export of services (0% GST)</span>
              <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
                ₹{taxSummary.exportGstInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-text-muted-v4">
                {taxSummary.exportCount} invoice(s) · taxable ₹{taxSummary.exportTaxableInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })} · {taxSummary.exportProfileLabel}
              </span>
            </PanelCard>

            <PanelCard className="p-4 bg-ink border border-hairline">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4">{taxSummary.unknownLabel}</span>
              <div className="text-xl font-bold font-mono text-amber-400 mt-1">
                {taxSummary.unknownCount}
              </div>
              <span className="text-[11px] text-text-muted-v4">
                Invoice tax was not stored. Totals are not filled with a default GST rate.
              </span>
            </PanelCard>
          </div>
          {!taxSummary.count && (
            <p className="text-xs text-text-muted-v4">No live invoices yet — tax cards stay at zero until get-invoices returns rows.</p>
          )}
          {taxSummary.unknownCount > 0 && (
            <p className="text-xs text-amber-400/90">
              {taxSummary.unknownCount} invoice(s) in this period have tax not stored / unknown. Those rows are excluded from India GST and export totals.
            </p>
          )}

          {/* Invoice Numbering Series Settings */}
          <div className="p-5 rounded-lg bg-ink border border-hairline space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary-v4">
                  Invoice Numbering Series Management
                </h3>
                <p className="text-[11px] text-text-secondary-v4 mt-0.5">
                  Legal statutory sequence numbers mandatory under GST Section 31
                </p>
              </div>
              <span className="text-xs font-mono text-signal bg-signal/10 px-2.5 py-1 rounded border border-signal/20">
                Preview: {invoiceSeriesPrefix}/{invoiceSeriesFy}/{String(nextInvoiceNum).padStart(4, '0')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-[11px] text-text-muted-v4 mb-1">Prefix</label>
                <input
                  type="text"
                  value={invoiceSeriesPrefix}
                  onChange={e => setInvoiceSeriesPrefix(e.target.value.toUpperCase())}
                  className="w-full px-3 py-1.5 rounded bg-ink-surface border border-hairline text-xs font-mono text-text-primary-v4"
                />
              </div>
              <div>
                <label className="block text-[11px] text-text-muted-v4 mb-1">Next Sequence</label>
                <input
                  type="number"
                  value={nextInvoiceNum}
                  onChange={e => setNextInvoiceNum(parseInt(e.target.value, 10) || 1)}
                  className="w-full px-3 py-1.5 rounded bg-ink-surface border border-hairline text-xs font-mono text-text-primary-v4"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    void adminFetch('save-invoice-series', {
                      prefix: invoiceSeriesPrefix,
                      nextSeq: nextInvoiceNum,
                    }).then(async (res) => {
                      const json = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        showToast((json as { error?: string }).error || 'Invoice series could not be saved');
                        return;
                      }
                      const series = (json as { series?: { prefix?: string; fy?: string; next_seq?: number } }).series;
                      if (series?.prefix) setInvoiceSeriesPrefix(series.prefix);
                      if (series?.fy) setInvoiceSeriesFy(series.fy);
                      if (series?.next_seq) setNextInvoiceNum(series.next_seq);
                      showToast('Invoice series saved. New invoices use this prefix and sequence.');
                    });
                  }}
                  className="w-full py-1.5 px-3 rounded bg-ink-surface border border-hairline text-xs font-medium text-text-primary-v4"
                >
                  Save series
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: ISSUE CREDIT */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {isIssueCreditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-lg bg-ink border border-hairline shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <h3 className="text-sm font-semibold text-text-primary-v4 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-signal" />
                Issue Account Credit
              </h3>
              <button
                onClick={() => setIsIssueCreditOpen(false)}
                className="text-text-muted-v4 hover:text-text-primary-v4 p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleIssueCreditSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-text-muted-v4 mb-1 font-medium">Recipient Account</label>
                <AdminUserPicker
                  value={issueCreditData.userId}
                  onChange={(id, email) => {
                    const found = balances.find(b => b.userId === id) || subscriptions.find(s => s.userId === id);
                    setIssueCreditData(prev => ({
                      ...prev,
                      userId: id,
                      customerEmail: email || found?.customerEmail || id,
                    }));
                  }}
                  placeholder="Find customer by email or UUID"
                />
                <select
                  value={issueCreditData.userId}
                  onChange={e => {
                    const id = e.target.value;
                    const found = balances.find(b => b.userId === id) || subscriptions.find(s => s.userId === id);
                    setIssueCreditData(prev => ({
                      ...prev,
                      userId: id,
                      customerEmail: found?.customerEmail || id,
                    }));
                  }}
                  className="mt-2 w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs text-text-primary-v4 focus:border-signal"
                >
                  <option value="">Select a wallet or subscription account</option>
                  {Array.from(
                    new Map(
                      [...balances, ...subscriptions]
                        .filter((row) => row.userId)
                        .map((row) => [row.userId, row])
                    ).values()
                  ).map(b => (
                    <option key={b.userId} value={b.userId}>
                      {b.customerName} ({b.customerEmail})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-text-muted-v4 mb-1 font-medium">Credit Type</label>
                <select
                  value={issueCreditData.type}
                  onChange={e => setIssueCreditData(prev => ({ ...prev, type: e.target.value as any }))}
                  className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs text-text-primary-v4 focus:border-signal"
                >
                  <option value="promo">Promotional Grant (Non-refundable)</option>
                  <option value="topup">Prepaid Top-up (Wallet Addition)</option>
                  <option value="refund">Refund (Credit Balance Adjustment)</option>
                  <option value="adjustment">SLA Downtime Compensation</option>
                </select>
              </div>

              <div>
                <label className="block text-text-muted-v4 mb-1 font-medium">Amount in INR (₹)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={issueCreditData.amountInr}
                  onChange={e => setIssueCreditData(prev => ({ ...prev, amountInr: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs font-mono text-text-primary-v4 focus:border-signal"
                  required
                />
              </div>

              <div>
                <label className="block text-text-muted-v4 mb-1 font-medium">Reason / Description</label>
                <input
                  type="text"
                  placeholder="e.g. Q4 Cloud AI Startup Grant or SLA credit"
                  value={issueCreditData.description}
                  onChange={e => setIssueCreditData(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs text-text-primary-v4 focus:border-signal"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setIsIssueCreditOpen(false)}
                  className="px-3.5 py-2 rounded bg-ink-surface hover:bg-ink-surface-2 border border-hairline text-xs font-medium text-text-secondary-v4"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-signal text-black font-semibold hover:bg-signal/90 text-xs shadow-sm"
                >
                  Apply Credit Now
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: CREATE RESELLER */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {isCreateResellerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-lg bg-ink border border-hairline shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <h3 className="text-sm font-semibold text-text-primary-v4 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-signal" />
                Register New Reseller Partner
              </h3>
              <button
                onClick={() => setIsCreateResellerOpen(false)}
                className="text-text-muted-v4 hover:text-text-primary-v4 p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateResellerSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-text-muted-v4 mb-1 font-medium">Company Name</label>
                <input
                  type="text"
                  placeholder="e.g. Skyline Cloud Solutions Pvt Ltd"
                  value={newResellerData.companyName}
                  onChange={e => setNewResellerData(prev => ({ ...prev, companyName: e.target.value }))}
                  className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs text-text-primary-v4 focus:border-signal"
                  required
                />
              </div>

              <div>
                <label className="block text-text-muted-v4 mb-1 font-medium">Contact Email</label>
                <input
                  type="email"
                  placeholder="billing@skylinecloud.in"
                  value={newResellerData.contactEmail}
                  onChange={e => setNewResellerData(prev => ({ ...prev, contactEmail: e.target.value }))}
                  className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs text-text-primary-v4 focus:border-signal"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted-v4 mb-1 font-medium">Margin (% discount)</label>
                  <input
                    type="number"
                    min="5"
                    max="50"
                    step="0.5"
                    value={newResellerData.marginPercent}
                    onChange={e => setNewResellerData(prev => ({ ...prev, marginPercent: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs font-mono text-text-primary-v4 focus:border-signal"
                    required
                  />
                </div>
                <div>
                  <label className="block text-text-muted-v4 mb-1 font-medium">Credit Limit (₹)</label>
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    value={newResellerData.creditLimitInr}
                    onChange={e => setNewResellerData(prev => ({ ...prev, creditLimitInr: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs font-mono text-text-primary-v4 focus:border-signal"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-text-muted-v4 mb-1 font-medium">Jurisdiction</label>
                <select
                  value={newResellerData.jurisdiction || 'IN'}
                  onChange={e => setNewResellerData(prev => ({ ...prev, jurisdiction: e.target.value }))}
                  className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs text-text-primary-v4"
                >
                  <option value="IN">India (GSTIN)</option>
                  <option value="AE">UAE (TRN)</option>
                  <option value="SG">Singapore</option>
                  <option value="US">United States (EIN)</option>
                  <option value="GB">United Kingdom (VAT)</option>
                  <option value="EU">European Union (VAT)</option>
                  <option value="AU">Australia (ABN)</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-text-muted-v4 mb-1 font-medium">
                  {(newResellerData.jurisdiction || 'IN') === 'IN' ? 'GSTIN' : 'Local tax identity'} <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  placeholder={(newResellerData.jurisdiction || 'IN') === 'IN' ? '27AAACG0182E1Z8' : 'Tax registration'}
                  value={newResellerData.gstNumber}
                  onChange={e => setNewResellerData(prev => ({ ...prev, gstNumber: e.target.value.toUpperCase() }))}
                  className="w-full px-3 py-2 rounded bg-ink-surface border border-hairline text-xs font-mono text-text-primary-v4 focus:border-signal"
                  required
                  minLength={(newResellerData.jurisdiction || 'IN') === 'IN' ? 15 : 5}
                  maxLength={32}
                />
                <p className="mt-1 text-[10px] text-text-muted-v4">
                  India requires a GSTIN. Other jurisdictions require that country’s tax identity. Program terms still apply.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setIsCreateResellerOpen(false)}
                  className="px-3.5 py-2 rounded bg-ink-surface hover:bg-ink-surface-2 border border-hairline text-xs font-medium text-text-secondary-v4"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-signal text-black font-semibold hover:bg-signal/90 text-xs shadow-sm"
                >
                  Authorize Reseller
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: RESELLER SUB-CUSTOMERS DRAWER */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {viewingReseller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="w-full max-w-lg rounded-lg bg-ink border border-hairline shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <div>
                <h3 className="text-sm font-semibold text-text-primary-v4 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-signal" />
                  {viewingReseller.companyName}
                </h3>
                <p className="text-[11px] text-text-muted-v4">
                  Sub-account roster and active wholesale quota allocations
                </p>
              </div>
              <button
                onClick={() => setViewingReseller(null)}
                className="text-text-muted-v4 hover:text-text-primary-v4 p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-ink-surface rounded border border-hairline grid grid-cols-2 gap-3 font-mono">
                <div>
                  <span className="text-text-muted-v4 text-[11px]">Margin</span>
                  <p className="font-bold text-cyan-400">{viewingReseller.marginPercent}%</p>
                </div>
                <div>
                  <span className="text-text-muted-v4 text-[11px]">Commission payable</span>
                  <p className="font-bold text-emerald-400">₹{(viewingReseller.commissionPayablePaise / 100).toLocaleString('en-IN')}</p>
                </div>
                <div>
                  <span className="text-text-muted-v4 text-[11px]">Credit used / limit</span>
                  <p className="font-bold text-text-primary-v4">
                    ₹{(viewingReseller.creditUsedPaise / 100).toLocaleString('en-IN')} / ₹{(viewingReseller.creditLimitPaise / 100).toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <span className="text-text-muted-v4 text-[11px]">Settlement</span>
                  <p className="font-bold text-signal">{viewingReseller.settlementMode}</p>
                </div>
              </div>

              <form
                className="space-y-2 border border-hairline rounded p-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const grossPaise = Math.round(Number(payoutForm.grossInr) * 100);
                  const tdsPaise = Math.round(Number(payoutForm.tdsInr) * 100);
                  const gstPaise = Math.round(Number(payoutForm.gstInr) * 100);
                  const res = await fetch('/api/reseller/console/', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'Idempotency-Key': crypto.randomUUID(),
                    },
                    body: JSON.stringify({
                      action: 'record_payout',
                      resellerId: viewingReseller.id,
                      grossPaise,
                      tdsPaise,
                      gstPaise,
                      resellerInvoiceNo: payoutForm.resellerInvoiceNo,
                      bankUtr: payoutForm.bankUtr,
                      note: payoutForm.note,
                    }),
                  });
                  const json = await res.json().catch(() => ({}));
                  if (res.ok) {
                    showToast('Payout recorded (GST/TDS). No bank transfer sent.');
                    refreshBillingData();
                  } else {
                    showToast(json.detail || json.error || 'Payout failed');
                  }
                }}
              >
                <p className="font-semibold text-text-primary-v4">Record payout (GST / TDS)</p>
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1">
                    <span className="text-text-muted-v4">Gross ₹</span>
                    <input
                      type="number"
                      className="w-full rounded border border-hairline bg-ink px-2 py-1"
                      value={payoutForm.grossInr}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, grossInr: Number(e.target.value) }))}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-text-muted-v4">TDS ₹</span>
                    <input
                      type="number"
                      className="w-full rounded border border-hairline bg-ink px-2 py-1"
                      value={payoutForm.tdsInr}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, tdsInr: Number(e.target.value) }))}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-text-muted-v4">GST ₹</span>
                    <input
                      type="number"
                      className="w-full rounded border border-hairline bg-ink px-2 py-1"
                      value={payoutForm.gstInr}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, gstInr: Number(e.target.value) }))}
                    />
                  </label>
                </div>
                <input
                  placeholder="Reseller invoice no"
                  className="w-full rounded border border-hairline bg-ink px-2 py-1"
                  value={payoutForm.resellerInvoiceNo}
                  onChange={(e) => setPayoutForm((p) => ({ ...p, resellerInvoiceNo: e.target.value }))}
                />
                <input
                  placeholder="Bank UTR (optional until transfer)"
                  className="w-full rounded border border-hairline bg-ink px-2 py-1"
                  value={payoutForm.bankUtr}
                  onChange={(e) => setPayoutForm((p) => ({ ...p, bankUtr: e.target.value }))}
                />
                <input
                  required
                  minLength={8}
                  placeholder="Note (min 8 chars)"
                  className="w-full rounded border border-hairline bg-ink px-2 py-1"
                  value={payoutForm.note}
                  onChange={(e) => setPayoutForm((p) => ({ ...p, note: e.target.value }))}
                />
                <button type="submit" className="rounded bg-signal px-3 py-1.5 text-xs font-semibold text-black">
                  Record payout
                </button>
              </form>

              <form
                className="space-y-2 border border-hairline rounded p-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await adminFetch('record-reseller-repayment', {
                    resellerId: viewingReseller.id,
                    amountPaise: Math.round(Number(repaymentForm.amountInr) * 100),
                    bankUtr: repaymentForm.bankUtr,
                    note: repaymentForm.note,
                  });
                  const json = await res.json().catch(() => ({}));
                  if (res.ok) {
                    showToast('Wholesale repayment recorded. No bank transfer sent.');
                    refreshBillingData();
                  } else {
                    showToast(json.error || 'Repayment failed');
                  }
                }}
              >
                <p className="font-semibold text-text-primary-v4">Record wholesale repayment</p>
                <p className="text-text-muted-v4">Reduces credit used. Staff records the INR receipt. No bank debit is sent.</p>
                <input
                  type="number"
                  min={1}
                  placeholder="Amount ₹"
                  className="w-full rounded border border-hairline bg-ink px-2 py-1"
                  value={repaymentForm.amountInr || ''}
                  onChange={(e) => setRepaymentForm((p) => ({ ...p, amountInr: Number(e.target.value) }))}
                />
                <input
                  placeholder="Bank UTR (optional until transfer)"
                  className="w-full rounded border border-hairline bg-ink px-2 py-1"
                  value={repaymentForm.bankUtr}
                  onChange={(e) => setRepaymentForm((p) => ({ ...p, bankUtr: e.target.value }))}
                />
                <input
                  required
                  minLength={8}
                  placeholder="Note (min 8 chars)"
                  className="w-full rounded border border-hairline bg-ink px-2 py-1"
                  value={repaymentForm.note}
                  onChange={(e) => setRepaymentForm((p) => ({ ...p, note: e.target.value }))}
                />
                <button type="submit" className="rounded bg-signal px-3 py-1.5 text-xs font-semibold text-black">
                  Record repayment
                </button>
              </form>
            </div>

            <div className="flex justify-end pt-3 border-t border-hairline">
              <button
                onClick={() => setViewingReseller(null)}
                className="px-4 py-2 rounded bg-ink-surface hover:bg-ink-surface-2 border border-hairline text-xs font-medium text-text-primary-v4"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: SUBSCRIPTION CONFIRM ACTION */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {actionSubscription && pendingAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="w-full max-w-sm rounded-lg bg-ink border border-hairline shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <h3 className="text-sm font-semibold capitalize text-text-primary-v4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400" />
                Confirm {pendingAction} Subscription
              </h3>
              <button
                onClick={() => {
                  setActionSubscription(null);
                  setPendingAction(null);
                }}
                className="text-text-muted-v4 hover:text-text-primary-v4 p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-text-secondary-v4 leading-relaxed">
              Are you sure you want to execute <strong className="text-text-primary-v4 uppercase">{pendingAction}</strong> on subscription{' '}
              <code className="text-signal bg-ink-surface px-1 py-0.5 rounded">{actionSubscription.id}</code> for{' '}
              <strong>{actionSubscription.customerEmail}</strong>?
            </p>

            <div className="p-3 bg-ink-surface rounded border border-hairline text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-text-muted-v4">Current Plan:</span>
                <span className="font-semibold text-text-primary-v4">{actionSubscription.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted-v4">Current MRR:</span>
                <span className="font-mono text-text-primary-v4">₹{(actionSubscription.mrrPaise / 100).toLocaleString('en-IN')}</span>
              </div>
            </div>

            {(pendingAction === 'upgrade' || pendingAction === 'downgrade') && (
              <label className="block text-xs text-text-muted-v4">
                Catalog plan
                <select
                  value={actionPlanId}
                  onChange={(e) => setActionPlanId(e.target.value)}
                  className="mt-1 w-full rounded border border-hairline bg-ink-surface px-3 py-1.5 text-sm"
                >
                  {getActivePlans().map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} ({plan.id})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setActionSubscription(null);
                  setPendingAction(null);
                }}
                className="px-3.5 py-2 rounded bg-ink-surface hover:bg-ink-surface-2 border border-hairline text-xs font-medium text-text-secondary-v4"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteSubscriptionAction}
                className="px-4 py-2 rounded bg-signal text-black font-semibold hover:bg-signal/90 text-xs shadow-sm"
              >
                Confirm & Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {offerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form
            className="w-full max-w-md rounded-lg bg-ink border border-hairline p-5 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!offerTitle.trim() || !offerBody.trim()) return;
              const res = await adminFetch('publish-offer', {
                title: offerTitle.trim(),
                body: offerBody.trim(),
                href: '/vaulthost/pricing',
              });
              const json = await res.json().catch(() => ({}));
              if (res.ok) {
                showToast(`Offer published — delivered ${json.delivered ?? 0}, skipped ${json.skipped ?? 0}`);
                setOfferOpen(false);
                setOfferTitle('');
                setOfferBody('');
              } else {
                showToast(json.error || 'Offer publish failed');
              }
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Publish offer</h3>
            <input
              required
              value={offerTitle}
              onChange={(e) => setOfferTitle(e.target.value)}
              placeholder="Offer title"
              className="w-full rounded border border-hairline bg-ink-surface px-3 py-1.5 text-sm"
            />
            <textarea
              required
              value={offerBody}
              onChange={(e) => setOfferBody(e.target.value)}
              placeholder="Offer body (shown in email and portal)"
              className="w-full min-h-[96px] rounded border border-hairline bg-ink-surface px-3 py-1.5 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOfferOpen(false)} className="px-3 py-1.5 text-xs border border-hairline rounded">
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 text-xs rounded bg-signal text-black font-semibold">
                Publish
              </button>
            </div>
          </form>
        </div>
      )}

      {marginEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form
            className="w-full max-w-sm rounded-lg bg-ink border border-hairline p-5 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await adminFetch('update-reseller', {
                id: marginEdit.id,
                margin_percent: marginEdit.marginPercent,
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                showToast((err as { error?: string }).error || 'Margin update failed');
                return;
              }
              showToast(`Margin updated for ${marginEdit.companyName}`);
              setMarginEdit(null);
              await refreshBillingData();
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Edit margin — {marginEdit.companyName}</h3>
            <label className="block text-xs text-text-muted-v4">
              Margin %
              <input
                type="number"
                min={0}
                max={80}
                step={0.1}
                required
                value={marginEdit.marginPercent}
                onChange={(e) =>
                  setMarginEdit((m) => (m ? { ...m, marginPercent: Number(e.target.value) } : m))
                }
                className="mt-1 w-full rounded border border-hairline bg-ink-surface px-3 py-1.5 text-sm font-mono"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMarginEdit(null)} className="px-3 py-1.5 text-xs border border-hairline rounded">
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 text-xs rounded bg-signal text-black font-semibold">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
