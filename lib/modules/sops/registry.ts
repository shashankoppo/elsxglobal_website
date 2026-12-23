import type { SopDefinition } from './types';

/**
 * SSOT seed for platform SOPs — synced into platform_sops via syncRegistryToDb.
 * Keep honest: no fake SLAs; human gates marked explicitly.
 */
export const SOP_REGISTRY: readonly SopDefinition[] = [
  {
    slug: 'sop-fulfillment-claim-order',
    title: 'Order claim and fulfillment',
    category: 'fulfillment',
    audience: 'staff',
    riskTier: 2,
    status: 'published',
    summary: 'Atomic claim_order_for_fulfillment then provision; never double-apply.',
    kbSlug: undefined,
    targetService: 'billing',
    sortOrder: 10,
    steps: [
      { order: 1, title: 'Verify payment', body: 'Confirm Razorpay verify or webhook HMAC succeeded before claiming.' },
      {
        order: 2,
        title: 'Atomic claim',
        body: 'Call claim_order_for_fulfillment(order_id). If null, return already fulfilled.',
        actionHint: 'rpc:claim_order_for_fulfillment',
      },
      {
        order: 3,
        title: 'Enqueue outbox',
        body: 'Enqueue order.post_claim job; commission accrues only after claim for attributed resellers.',
        actionHint: 'job:order.post_claim',
      },
      {
        order: 4,
        title: 'Provision or manual',
        body: 'Auto path uses ProvisioningEngine when nodes exist; else pending_provisioning until credentials delivered.',
        isHumanGate: true,
      },
    ],
    formats: [
      {
        key: 'checklist_csv',
        label: 'Fulfillment checklist CSV',
        mime: 'text/csv',
        templateBody: 'order_id,claimed,outbox,service_id,mode,operator,timestamp\n',
      },
    ],
  },
  {
    slug: 'sop-reseller-authorize',
    title: 'Authorize a reseller',
    category: 'reseller',
    audience: 'staff',
    riskTier: 2,
    status: 'published',
    summary: 'GSTIN required; mirror app_metadata.reseller_id; set margin and credit limit.',
    kbSlug: 'reseller-console-guide',
    targetService: 'reseller',
    sortOrder: 20,
    steps: [
      { order: 1, title: 'Portal user exists', body: 'Contact email must already be a registered portal user.' },
      { order: 2, title: 'Validate tax identity', body: 'India requires GSTIN via validatePartnerTax.' },
      {
        order: 3,
        title: 'Create reseller row',
        body: 'Admin create-reseller upserts resellers with dual-track caches at zero and settlement_mode.',
        actionHint: 'admin:create-reseller',
      },
      {
        order: 4,
        title: 'Mirror JWT claim',
        body: 'Set app_metadata.reseller_id via GoTrue admin API for RLS.',
        isHumanGate: false,
      },
      {
        order: 5,
        title: 'Hand off console',
        body: 'Reseller opens /portal/reseller. White-label domain still needs MoR addendum.',
        isHumanGate: true,
      },
    ],
    formats: [
      {
        key: 'onboarding_csv',
        label: 'Reseller onboarding CSV',
        mime: 'text/csv',
        templateBody: 'company_name,contact_email,gstin,margin_percent,credit_limit_inr,settlement_mode,authorized_by,date\n',
      },
    ],
  },
  {
    slug: 'sop-reseller-brand-portal-chrome',
    title: 'Apply reseller brand kit to portal chrome',
    category: 'reseller',
    audience: 'reseller',
    riskTier: 1,
    status: 'published',
    summary:
      'Save your brand kit, link the customer, and they see your logo and colors in the portal. Custom domain checkout is a separate agreement.',
    kbSlug: 'reseller-brand-portal-chrome',
    targetService: 'reseller',
    sortOrder: 22,
    steps: [
      {
        order: 1,
        title: 'Edit brand kit',
        body: 'Reseller console → Brand kit (or Partner settings). https logo, #RRGGBB color, support email, tagline.',
        actionHint: 'reseller:save_brand',
      },
      {
        order: 2,
        title: 'Link customer',
        body: 'Customers tab: invite or link so reseller_customers binds customer_user_id.',
      },
      {
        order: 3,
        title: 'Verify chrome',
        body: 'Customer signs in → sidebar/header show logo/name/accent from GET /api/portal/brand.',
      },
      {
        order: 4,
        title: 'Honesty gate',
        body: 'Do not claim custom domain MoR until legal addendum exists. Chrome alone is co-branding.',
        isHumanGate: true,
      },
    ],
    formats: [],
  },
  {
    slug: 'sop-marketplace-enable-module',
    title: 'Enable an App Store module (entitlement)',
    category: 'fulfillment',
    audience: 'customer',
    riskTier: 1,
    status: 'published',
    summary:
      'Open Portal → Modules and enable the listing on your account. Paid modules need the matching plan first.',
    kbSlug: 'marketplace-enable-modules',
    targetService: 'marketplace',
    sortOrder: 35,
    steps: [
      {
        order: 1,
        title: 'Open Modules',
        body: 'Portal → Modules. Read maturity badge; Roadmap cannot enable.',
      },
      {
        order: 2,
        title: 'Enable module',
        body: 'POST /api/marketplace/installs with slug. Paid plans require prior entitlement (402).',
        actionHint: 'marketplace:install',
      },
      {
        order: 3,
        title: 'Do not confuse paths',
        body: 'One-click install queues an SSH command on a bought VPS. Modules grant account entitlements only.',
      },
    ],
    formats: [],
  },
  {
    slug: 'sop-reseller-payout-gst-tds',
    title: 'Record reseller payout with GST/TDS',
    category: 'billing',
    audience: 'staff',
    riskTier: 3,
    status: 'published',
    summary: 'Append-only ledger payout; bank UTR optional until transfer completes.',
    kbSlug: 'reseller-ledger-gst-tds',
    targetService: 'reseller',
    sortOrder: 30,
    steps: [
      { order: 1, title: 'Reconcile ledger', body: 'SUM(commission entries) must equal commission_payable_paise cache.' },
      {
        order: 2,
        title: 'Collect invoice',
        body: 'Under commission_payout, take reseller GST invoice number before recording.',
        isHumanGate: true,
      },
      {
        order: 3,
        title: 'Compute TDS/GST',
        body: 'Enter gross, TDS (e.g. 194H), GST, net = gross − TDS. Record via Admin → Billing reseller drawer.',
        actionHint: 'reseller:record_payout',
        isHumanGate: true,
      },
      { order: 4, title: 'Bank transfer', body: 'Transfer is [HUMAN]. Paste UTR when done; system does not initiate bank rails.' },
    ],
    formats: [
      {
        key: 'payout_csv',
        label: 'Payout export CSV',
        mime: 'text/csv',
        templateBody: 'reseller_id,gross_paise,tds_paise,gst_paise,net_paid_paise,reseller_invoice_no,bank_utr,note,recorded_at\n',
      },
    ],
  },
  {
    slug: 'sop-action-gateway-tier3',
    title: 'Tier 3 dual-control approval',
    category: 'ai',
    audience: 'staff',
    riskTier: 3,
    status: 'published',
    summary: 'Destructive intents stay in /admin/approval-queue until two distinct staff signers approve. Staff step-up is ADMIN_SECRET / ACTION_GATEWAY_SECRET match (not TOTP).',
    kbSlug: undefined,
    targetService: 'platform',
    sortOrder: 40,
    steps: [
      { order: 1, title: 'Inspect intent', body: 'Open /admin/approval-queue. Read actor, resource, live diff (or honest empty before-state), risk reason.' },
      {
        order: 2,
        title: 'First staff approval',
        body: 'Staff A signs with gateway staff secret. Request stays pending until a second distinct staff member signs.',
        isHumanGate: true,
      },
      {
        order: 3,
        title: 'Second staff approval',
        body: 'Staff B (different id) signs. Quorum executes via registered handler only — unknown verbs fail closed.',
        isHumanGate: true,
      },
      { order: 4, title: 'Deny path', body: 'Any single staff member may reject; writes audit outcome rejected.' },
      { order: 5, title: 'Audit export', body: 'Verify action_gateway audit row and approver1/approver2 columns.' },
    ],
  },
  {
    slug: 'sop-connector-health',
    title: 'Connector health review',
    category: 'connector',
    audience: 'staff',
    riskTier: 1,
    status: 'published',
    summary: 'Review Universal Connector Registry STATUS before routing capacity.',
    connectorId: 'proxmox',
    targetService: 'platform',
    sortOrder: 50,
    steps: [
      { order: 1, title: 'Open matrix', body: 'Admin → Connector registry or GET /api/platform/connectors?health=1.' },
      { order: 2, title: 'Filter later/partner', body: 'VaultAnalytics is first-party. Mixpanel is excluded (competitor). Do not market RHEL/ISP until STATUS is real.' },
      { order: 3, title: 'Check capabilities', body: 'UI/MCP must call capabilities — never if (provider === proxmox).' },
      { order: 4, title: 'Node credentials', body: 'Proxmox/Hestia health depends on infrastructure_nodes credentials.', isHumanGate: true },
    ],
  },
  {
    slug: 'sop-incident-cold-boot',
    title: 'Cold boot and health chain',
    category: 'incident',
    audience: 'staff',
    riskTier: 2,
    status: 'published',
    summary: 'db → auth+rest → api-gw → app. Expect 2–5 minutes on cold start.',
    sortOrder: 60,
    steps: [
      { order: 1, title: 'Check compose health', body: 'Confirm supabase-db healthy before auth/rest.' },
      { order: 2, title: 'Gateway then app', body: 'App must not start until api-gw healthy. Migrations run on every app boot.' },
      { order: 3, title: 'Smoke', body: 'npm run smoke-test -- https://www.elsxglobal.com after deploy.' },
      { order: 4, title: 'Escalate', body: 'If /api/health fails after 10 minutes, open incident and follow RUNBOOK-001.', isHumanGate: true },
    ],
  },
  {
    slug: 'sop-customer-vps-access',
    title: 'Customer VPS access',
    category: 'ops',
    audience: 'customer',
    riskTier: 0,
    status: 'published',
    summary: 'Open paid service credentials and the browser console.',
    kbSlug: 'access-your-vps',
    sortOrder: 70,
    steps: [
      { order: 1, title: 'Sign in', body: 'Use the same email that paid at /portal.' },
      { order: 2, title: 'Open service', body: 'Portal → Services. Wait until staff saved IP/user/console if manual mode.' },
      { order: 3, title: 'Console', body: 'Open the browser console from the service page.' },
    ],
  },
  {
    slug: 'sop-revenue-lifecycle',
    title: 'End-to-end revenue lifecycle',
    category: 'billing',
    audience: 'staff',
    riskTier: 2,
    status: 'published',
    summary:
      'Lead/partner → checkout or wholesale credit → atomic claim → fulfill → invoice/GST → usage invoice → renewal reminders → reseller payout.',
    targetService: 'billing',
    sortOrder: 15,
    steps: [
      {
        order: 1,
        title: 'Qualify inbound',
        body: 'Triage leads and partner_applications. Enterprise deals need a human quote until the quote object ships.',
        isHumanGate: true,
      },
      {
        order: 2,
        title: 'Confirm SKU is registry-backed',
        body: 'Only sell IDs from lib/platform/plan-registry.ts. Reject retired drift IDs (vps-1, wp-managed, cloud-compute). dedicated-metal and wordpress-managed are registry-backed after sync.',
        actionHint: 'plan-registry:validatePlanForOrder',
      },
      {
        order: 3,
        title: 'Checkout or wholesale order',
        body: 'Retail: Razorpay checkout create. Reseller wholesale_invoice: order_create with use_credit when credit allows.',
      },
      {
        order: 4,
        title: 'Atomic claim',
        body: 'Payment verify or webhook HMAC → claim_order_for_fulfillment. Coupons/wallet/credits commit only after claim.',
        actionHint: 'rpc:claim_order_for_fulfillment',
      },
      {
        order: 5,
        title: 'Fulfill and invoice',
        body: 'Winner provisions (auto or manual credentials). hosting_invoices + tax_records written; loser returns already fulfilled.',
        isHumanGate: true,
      },
      {
        order: 6,
        title: 'GST period close',
        body: 'export-gstr1 from hosting_invoices + tax_records. Empty period = empty CSV, never sample rows.',
        actionHint: 'admin:export-gstr1',
      },
      {
        order: 7,
        title: 'Renewals',
        body: 'notification-collect sends reminders; customer re-checkouts with renewal_service_id. No saved-card auto-charge yet.',
        actionHint: 'job:notification-collect',
      },
      {
        order: 8,
        title: 'Reseller settlement',
        body: 'Reconcile commission ledger; record payout with GST/TDS; bank UTR is human.',
        actionHint: 'sop:sop-reseller-payout-gst-tds',
        isHumanGate: true,
      },
      {
        order: 9,
        title: 'Invoice unbilled usage',
        body: 'Admin action invoice-unbilled-usage with dryRun first, then commit. Creates pending hosting_invoices from usage_records and flips invoiced=true. Collect manually — not auto Razorpay. Do not treat uninvoiced meters as revenue.',
        actionHint: 'admin:invoice-unbilled-usage',
        isHumanGate: true,
      },
    ],
    formats: [
      {
        key: 'revenue_lifecycle_csv',
        label: 'Revenue lifecycle checklist CSV',
        mime: 'text/csv',
        templateBody:
          'phase,order_or_lead_id,sku,claimed,invoice_id,gst_exported,renewal_notified,payout_utr,meter_reviewed,operator,timestamp\n',
      },
    ],
  },
  {
    slug: 'sop-reseller-api-spend-caps',
    title: 'Reseller API keys and spend caps',
    category: 'reseller',
    audience: 'reseller',
    riskTier: 1,
    status: 'published',
    summary: 'Create scoped reseller API keys and set spend caps before automating orders.',
    kbSlug: 'reseller-api-keys',
    targetService: 'reseller',
    sortOrder: 80,
    steps: [
      { order: 1, title: 'Mint key', body: 'Reseller console → API keys. Choose read | provision | billing.' },
      { order: 2, title: 'Set caps', body: 'Optional max order ₹ and daily spend cap ₹.' },
      { order: 3, title: 'Call API', body: 'GET/POST /api/v1/reseller with Bearer key; POST requires Idempotency-Key.' },
      { order: 4, title: 'Rotate', body: 'Revoke compromised keys immediately from the same tab.', isHumanGate: true },
    ],
    formats: [
      {
        key: 'key_inventory_csv',
        label: 'API key inventory CSV',
        mime: 'text/csv',
        templateBody: 'name,prefix,kind,scopes,max_order_paise,daily_cap_paise,active,created_at\n',
      },
    ],
  },
] as const;

export function getSopDefinition(slug: string): SopDefinition | undefined {
  return SOP_REGISTRY.find((s) => s.slug === slug);
}

export function listSopDefinitions(filter?: {
  category?: string;
  audience?: string;
  status?: string;
}): SopDefinition[] {
  return SOP_REGISTRY.filter((s) => {
    if (filter?.category && s.category !== filter.category) return false;
    if (filter?.audience && s.audience !== filter.audience) return false;
    if (filter?.status && s.status !== filter.status) return false;
    return true;
  });
}
