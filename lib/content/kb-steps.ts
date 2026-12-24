export interface KbStepGuide {
  slug: string;
  problem: string;
  steps: string[];
}

const NOT_SELF_SERVE = (what: string): KbStepGuide['steps'] => [
  `${what} is not a self-serve product on this account.`,
  'Do not follow a procedure that names a point of presence, a cold-start time, or a scrubbing capacity. Those figures are not published.',
  'Open Portal → Support and describe what you need, or use the contact address from the site footer.',
  'If a paid server is already on the account, staff can work from that service. A ticket does not create infrastructure that was never ordered.',
];

export const KB_STEP_GUIDES: KbStepGuide[] = [
  {
    slug: 'create-vaulthost-account',
    problem: 'Visitors need the live signup and checkout path, not a sales-only form.',
    steps: [
      'Open /portal/signup and create the account with email and password.',
      'Sign in at /portal/login.',
      'Open /vaulthost/pricing and choose a published plan. Checkout starts at /vaulthost/checkout?plan=<plan-id>.',
      'Pay with Razorpay. Staff deliver the server after payment is recorded. Then open /portal/services.',
    ],
  },
  {
    slug: 'vaultanalytics-first-party',
    problem: 'A public Analytics page used to promise cookieless web analytics, Core Web Vitals, funnels, and invented SKUs. The shipped path is analytics-starter, a site write key, ingest, and stored counts.',
    steps: [
      'Confirm analytics-starter is the published analytics plan id. Do not check out an id that is not in the registry. Checkout is INR plus GST.',
      'After the order is paid, open /portal/analytics and create a site with a name and optional domain label. Staff can also create from Admin → VaultAnalytics.',
      'Copy the write key shown once. Later lists show a prefix only. Store the raw key in your application secrets.',
      'POST JSON to /api/v1/analytics/ingest with header X-VaultAnalytics-Key. Body: { "events": [ { "event_name": "pageview", "path": "/", "visitor_id": "…" } ] }. A batch may hold up to 50 events. This product does not ship a browser script.',
      'GET /api/v1/analytics/query?site_id=<uuid>&since_hours=24 while signed in. The summary returns eventCount, pageviews, uniqueVisitors, and topPaths. Empty means no events yet. Visitor counts need a caller-supplied visitor_id.',
      'Use /vaulthost/status for this website’s probes, the service desk for hypervisor samples, and /portal/usage for billing meters. Those surfaces are not VaultAnalytics. Real-user LCP, FID, CLS, FCP, and TTFB are not collected.',
    ],
  },
  {
    slug: 'typescript-sdk-quickstart',
    problem: 'Developers need a typed client without vapor Go/Python/Terraform claims.',
    steps: [
      'Read packages/sdk/README.md and GET /api/openapi for the live path list.',
      'In this monorepo import { VaultHost } from "@/lib/sdk" (or @vaulthost/sdk after npm publish).',
      'Construct with apiKey + baseUrl pointing at https://www.elsxglobal.com.',
      'Call domain modules (dns, compute, analytics). Use Idempotency-Key on reseller mutations.',
      'Run node tools/openapi-sdk-check.mjs in CI so SDK endpoints cannot drift from OpenAPI.',
    ],
  },
  {
    slug: 'admin-service-power-ops',
    problem: 'Staff need micro-manage controls that hit real adapters, not DB status theater.',
    steps: [
      'Register infrastructure_nodes with correct provider_type (proxmox, hestiacp, pterodactyl, cyberpanel) and test connection.',
      'Open Admin → Service power ops (or Services for credential delivery).',
      'Use Start / Restart / Suspend / Snap / Terminate — these call admin-service-power → ProvisioningEngine.',
      'If Snap fails on Hestia/Ptero/Cyber, that is expected (capability false). Use Proxmox for snapshots/metrics.',
      'AI-driven terminate still goes through Tier 3 dual-control (/admin/approval-queue).',
    ],
  },
  {
    slug: 'adapter-proxmox-hestia-ptero-cyber',
    problem: 'Operators confuse connector STATUS with every verb being available.',
    steps: [
      'Proxmox: create, suspend, terminate, restart, snapshot, metrics (when node online).',
      'HestiaCP / CyberPanel / Pterodactyl: create, suspend, unsuspend/start, terminate; restart aliases start; no snapshots/metrics in adapter.',
      'Check Admin → Connector registry health — green only when infrastructure_nodes status=online for that provider.',
      'VMware and RHEL are Wave D — absent until the four adapters above are fully operated in production.',
    ],
  },
  {
    slug: 'reseller-order-create-api',
    problem: 'Reseller keys must create real orders, not intent stamps.',
    steps: [
      'Link the customer first (link_customer or invite acceptance → reseller_customers).',
      'POST /api/v1/reseller with Idempotency-Key, action order_create, plan_id, billing_cycle, customer_user_id or customer_email.',
      'Response includes order_id and amount_paise; order is pending_payment with reseller_id stamped.',
      'Spend caps update only after successful insert. Customer pays via Razorpay; fulfillment uses claim_order_for_fulfillment.',
    ],
  },
  {
    slug: 'platform-sops-operating-book',
    problem: 'Ops knowledge was scattered across markdown, tickets, and tribal memory — agents and staff need one manageable book.',
    steps: [
      'Staff open Admin → SOPs & runbooks. Click Sync registry → DB to load the SSOT seed (fulfillment, reseller, gateway, connectors, incidents).',
      'Browse the table by category and audience. Select a row to see ordered steps, [HUMAN] gates, action hints, and format templates (CSV checklists).',
      'Create or update SOPs with slug, tier, KB slug link, and steps as "Title | Body" lines. Published non-staff SOPs appear on Portal → Operating guides.',
      'API: GET /api/platform/sops and POST sync_registry|upsert. OpenAPI documents the contract. MCP tool vaulthost_sop_runbook is read-only for agents.',
      'Keep STATUS honest: SOPs describe real procedures. They do not invent ISO certificates. Mixpanel is excluded (competitor); RHEL/ISP stay later until real.',
    ],
  },
  {
    slug: 'marketplace-enable-modules',
    problem:
      'Customers confuse module kits, account entitlements, and One-click panel stacks on a bought VPS.',
    steps: [
      'Sign in at /portal and open Modules.',
      'Read the maturity badge on each listing. Roadmap shows Coming soon and cannot be enabled.',
      'Buy the matching plan if the listing is paid, then enable the module on the account.',
      'Enabled modules list on the same page. Disable removes the entitlement.',
      'If you need software installed on a VPS you already own, use Queue panel stack. Enabling a module does not install WordPress or automation tools onto a server.',
    ],
  },
  {
    slug: 'reseller-brand-portal-chrome',
    problem:
      'Resellers saved a brand kit that never appeared in the customer portal — chrome stayed ELSxGlobal-only.',
    steps: [
      'As an authorized reseller, open Portal → Reseller console → Brand kit (or Partner settings → brand fields).',
      'Use the live chrome preview while editing. Set https logo URL, support email, #RRGGBB primary color, optional tagline and https website. Save. Partner settings mirror onto the reseller row when linked.',
      'Link the end customer under Customers (invite or link_customer) so reseller_customers maps customer_user_id → your reseller_id.',
      'When that customer signs in, portal chrome calls GET /api/portal/brand. resolvePortalBrand loads your kit through the signed-in client and a brand-only view (commercial reseller columns stay closed).',
      'Chrome applies logo, display name, accent on active nav, tagline, and mailto support email. Reseller owners preview their own kit when no customer link applies.',
      'Custom domain, SSL on partner hostname, and merchant-of-record checkout remain a separate legal / MoR track — brand chrome alone is not white-label MoR.',
    ],
  },
  {
    slug: 'reseller-console-guide',
    problem: 'An authorized reseller needs one place for customers, money, and services without mixing commission and credit.',
    steps: [
      'Sign in at /portal with the reseller login that a master admin authorized under Admin → Billing → Resellers.',
      'Open Portal → Reseller console. Overview shows commission payable (what ELSxGlobal owes you) and credit used / limit (what you owe for credit-funded orders) as two separate numbers.',
      'Under Customers, link an existing portal email or create an invite. Invites return a one-time token to share securely.',
      'Orders and Services list the subtree stamped with your reseller_id after paid claims. Catalog prices come from the plan registry — do not undercut hyperscalers in marketing.',
      'Brand kit tab: save logo / color / support email so linked customers see your chrome in the portal (see reseller-brand-portal-chrome). Custom domain / MoR is still separate.',
      'Ledger exports CSV. Payouts show gross, TDS, GST, net, and UTR when staff recorded them. Bank transfer is not automatic.',
      'Docs tab links to API keys, GST/TDS, OpenAPI, and the connector catalog. White-label custom domains still need a written MoR addendum.',
    ],
  },
  {
    slug: 'reseller-api-keys',
    problem: 'Agents and partner scripts need scoped keys that cannot drain a credit line in a retry loop.',
    steps: [
      'In Reseller console → API keys, mint a key as read, provision, or billing. Optionally set max order ₹ and daily spend cap ₹.',
      'Copy the vh_rs_… secret once. Only the hash is stored. Revoke from the same screen when rotating.',
      'Call GET /api/v1/reseller with Authorization: Bearer <key> or x-api-key for a snapshot.',
      'POST /api/v1/reseller with JSON action invite | link_customer | order_create and a unique Idempotency-Key header (8–128 chars). Missing key returns 400; reused key with different body returns 409.',
      'Spend over the key cap returns spend_cap_exceeded. Destructive or high amount_paise intents escalate Action Gateway tiers for human approval.',
      'MCP tool vaulthost_reseller_console routes the same verbs through the gateway; prefer HTTP with Idempotency-Key for money mutations.',
    ],
  },
  {
    slug: 'reseller-ledger-gst-tds',
    problem: 'Refunds and payouts must stay auditable for Indian GST and TDS without rewriting a mutable balance.',
    steps: [
      'After claim_order_for_fulfillment wins for an attributed order, the outbox posts commission:accrual:{orderId} once. Concurrent claims cannot double-accrue.',
      'Credit-funded order-on-behalf posts credit/drawdown and refuses when credit_used + amount would exceed credit_limit.',
      'Refunds/voids post clawback rows. Prior accrual amounts are never UPDATEd.',
      'Staff open the reseller drawer in Admin → Billing, enter gross, TDS (e.g. 194H), GST, reseller invoice number, optional bank UTR, and a note ≥ 8 characters.',
      'Recording a payout inserts reseller_payouts and a commission/payout ledger row for net_paid. Export ledger CSV for your CA.',
      'settlement_mode commission_payout vs wholesale_invoice is on the reseller record. Commission offset into credit is only allowed when allow_commission_offset is true and posts audited offset entries.',
    ],
  },
  {
    slug: 'access-your-vps',
    problem: 'A paid server is useless until you can see the address, the login user, and the key.',
    steps: [
      'Sign in at /portal with the same email that paid.',
      'Open Services. Razorpay payments show as paid. UPI or bank proof stays pending verification until staff accept it.',
      'Wait until staff save the hostname, IP, login, and browser console on the order.',
      'Open the service. The page lists hostname, IP, SSH user, port, and the console button when those were saved.',
      'Use the browser console from the portal service page.',
      'From your computer you may also run ssh user@host -p port when an address was issued.',
    ],
  },
  {
    slug: 'install-wordpress-after-credentials',
    problem: 'A paid WordPress SKU is a hosting service. WordPress files are installed after credentials exist.',
    steps: [
      'Buy plan id wordpress-managed at /vaulthost/checkout/?plan=wordpress-managed. Checkout is INR plus GST.',
      'Wait until staff or an adapter save hostname, address, and login on the service desk.',
      'Open Portal → Deploy. Choose that server and WordPress.',
      'The install runs over SSH only when credentials and an address are recorded. Otherwise the command is saved for you to run.',
      'The install does not finish the WordPress setup wizard, add a certificate, or add a WAF. Request a certificate on the paid service after DNS points at the saved address.',
      'If the install fails, open Portal → Support with the service id. Staff can install the stack when they deliver the host.',
    ],
  },
  {
    slug: 'create-mailbox-after-credentials',
    problem: 'A paid email SKU is a hosting service. Mailboxes are created after credentials exist.',
    steps: [
      'Buy plan id email-starter or email-business at /vaulthost/checkout/. Checkout is INR plus GST. The listed price is the plan price, not a per-mailbox tariff.',
      'Enter the domain that will carry the mailboxes. Wait until staff or an adapter save hostname, address, login, and panel username on the service desk.',
      'Mailbox create waits for credential delivery because it uses the stored panel username. A service with no domain cannot host a mailbox.',
      'The current service desk does not show a mailbox form. Ask staff to create the mailbox when they deliver the host, or use the signed-in mailbox action after credentials exist.',
      'Catalog mailbox counts and storage figures are labels on the registry row. They are not applied as a live pack at payment.',
      'An optional forward address can be stored on the mailbox after credentials exist. There is no email-routing SKU, no unlimited alias pack, and no inbound worker on /vaulthost/email-routing.',
      'Publish MX and related DNS on the domain. Those records stay with the domain owner. This guide does not auto-write them.',
      'If mailbox create fails, open Portal → Support with the service id. Platform order notices depend on SMTP being configured and are a separate mail path.',
    ],
  },
  {
    slug: 'open-shared-hosting-after-credentials',
    problem: 'A paid shared SKU is a hosting service. The website, certificate, and mail wait for fulfillment.',
    steps: [
      'Buy plan id shared-starter, shared-business, or shared-pro at /vaulthost/checkout/. Checkout is INR plus GST.',
      'Enter the domain that will sit on the service. Wait until staff or an adapter save hostname, address, and login on the service desk.',
      'Open /portal/service/ and the service id. An empty credential state means delivery is still pending.',
      'Catalog website, disk, and bandwidth figures are labels on the registry row. They are not a live quota applied at payment.',
      'Request a certificate on that paid service after DNS points at the saved address. There is no catalog SSL SKU.',
      'Mailboxes need a paid email SKU. create_email_account waits for delivered credentials and a domain. Daily backups are backup-daily.',
      'If the host is not reachable, open Portal → Support with the service id. A ticket does not invent a published site.',
    ],
  },
  {
    slug: 'store-pages-git-inventory',
    problem: 'A public CI/CD page used to promise a live pipeline. The shipped path is Pages inventory, a queued deploy request, and staff or SSH deploy.',
    steps: [
      'Confirm there is no CI/CD plan id in the registry. Do not check out a pipeline SKU that is not published.',
      'If you need git-backed project records, buy plan id pages-starter at /vaulthost/checkout/?plan=pages-starter. Checkout is INR plus GST.',
      'Open /portal/cloud/pages and save a project name, HTTPS git remote, branch, build command, and optional hostname.',
      'Read builder status on the desk. A probe is not a live builder fleet. Empty hostname stays empty. Preview URLs are not invented.',
      'A deploy request writes a queued row. No builder attached means no build ran and no preview URL was issued.',
      'If the app must run today, use a paid server after staff credentials. SSH from the service desk, or Portal Deploy for a catalog stack.',
      'Staff pipeline ownership is retainer-devops or a sales quote. It is not a self-serve CI/CD desk.',
    ],
  },
  {
    slug: 'vaultgit-pages-inventory',
    problem: 'A public VaultGit page used to promise self-hosted Git, review, and Actions. The shipped path is Pages inventory for an HTTPS git remote, the CI/CD landing, and quoted staff retainers.',
    steps: [
      'Confirm there is no VaultGit plan id in the registry. Do not check out a git SKU that is not published.',
      'If you need git-backed project records, buy plan id pages-starter at /vaulthost/checkout/?plan=pages-starter. Checkout is INR plus GST.',
      'Open /portal/cloud/pages and save a project name, HTTPS git remote, branch, build command, and optional hostname. That record does not host the repository.',
      'Keep the repository on the remote you already use. VaultHost does not publish a clone URL or an SSH git endpoint from /vaulthost/vaultgit.',
      'Read /vaulthost/ci-cd before you expect a push to start a pipeline. There is no Actions runner and no live builder fleet.',
      'If the app must run today, use a paid server after staff credentials. SSH from the service desk, or Portal Deploy for a catalog stack.',
      'Staff hours are retainer-support-starter, retainer-support-pro, retainer-devops, or a sales quote. A retainer does not open a VaultGit desk.',
    ],
  },
  {
    slug: 'vaultautomation-dual-control-and-retainers',
    problem: 'A public VaultAutomation page used to promise a visual canvas, a counted integration catalog, and execution pricing. The shipped path is Action Gateway dual-control, adjacent inventory desks, and quoted staff retainers.',
    steps: [
      'Confirm there is no VaultAutomation plan id in the registry. Do not check out an automation SKU that is not published.',
      'Sign in and open /portal/cloud. That hub lists the shipped inventory desks. There is no VaultAutomation canvas on the hub.',
      'If you need queue records, buy plan id queues-starter at checkout. Checkout is INR plus GST. Broker status is reported on the queues desk. A live broker is not claimed.',
      'If you need git-backed project records, buy plan id pages-starter and read /vaulthost/ci-cd before you expect a pipeline.',
      'Treat irreversible mutations as Action Gateway work. Medium-risk steps need an admin approval. Critical steps need two distinct staff approvals.',
      'Read /vaulthost/ai-pipelines and /vaulthost/ai-ops before you treat this page as an AI workflow or an unsupervised fleet.',
      'Staff hours are retainer-support-starter, retainer-support-pro, retainer-devops, or a sales quote. A retainer does not open a VaultAutomation desk.',
    ],
  },
  {
    slug: 'vaultchat-tickets-and-assistants',
    problem: 'A public VaultChat page used to promise team messaging, video huddles, and seat pricing. The shipped path is portal support tickets, the website assistant, and the signed-in portal assistant.',
    steps: [
      'Confirm there is no VaultChat plan id in the registry. Do not check out a chat SKU that is not published.',
      'Create an account and sign in. Ticket APIs at /api/portal/support require a session.',
      'Open /portal/support. Create a ticket with a title of at least 3 characters and a message of at least 8 characters. Include a service id when the question is about a paid service.',
      'Follow staff replies on /portal/support and the ticket id. A closed ticket rejects new replies. After resolve, a rating can be saved.',
      'On public pages, use the website assistant for plans, signup, and checkout. It can save a consultation lead. It cannot open a ticket for an anonymous visitor.',
      'After sign-in, the portal assistant can list services, orders, and invoices, then open a support ticket. That write is Action Gateway Tier 1. Read /docs/ai-agent before you treat site chat as the AI Gateway.',
      'Staff hours are retainer-support-starter, retainer-support-pro, retainer-devops, or a sales quote. A retainer does not open a VaultChat desk.',
    ],
  },
  {
    slug: 'stream-storage-and-cdn-inventory',
    problem: 'A public Stream page used to promise transcoding, live ingest, a hosted player, and invented video pricing. The shipped path is account storage, CDN policy inventory, and quoted staff retainers.',
    steps: [
      'Confirm there is no Stream plan id in the registry. Do not check out a video SKU that is not published.',
      'If you need to store files, buy plan id storage-starter, storage-pro, or storage-business at checkout. Checkout is INR plus GST.',
      'Sign in and open /portal/cloud/storage. Create a bucket. Portal uploads stop at 10 MB. Downloads stay authenticated attachments for this account.',
      'Bytes sit on this deployment’s platform file store unless the operator configured an object-store adapter. Adapter status is reported on the storage desk.',
      'If you need cache policy records, buy plan id cdn-starter or cdn-pro and open /portal/cloud/cdn. Stored TTL is not a live global CDN.',
      'There is no /portal/cloud/stream desk, no encode worker, and no public playback hostname.',
      'Staff hours are retainer-support-starter, retainer-support-pro, retainer-devops, or a sales quote. A retainer does not open a Stream desk.',
    ],
  },
  {
    slug: 'open-ai-gateway-desk',
    problem: 'A public AI Pipelines page used to promise a visual builder. The shipped path is the AI Gateway desk: keys, a live probe, and a playground that stays closed until that probe succeeds.',
    steps: [
      'Confirm there is no AI pipeline plan id in the registry. Do not check out a pipeline SKU that is not published.',
      'If you need completions, buy plan id ai-gateway-starter or ai-gateway-pro at checkout. Checkout is INR plus GST. Both SKUs are beta.',
      'Open /portal/cloud/ai and mint a key. Store the secret immediately. Later lists show a prefix only.',
      'Read the live probe. Unconfigured, unreachable, and rejected states keep completions closed. LiteLLM is optional and is not in the default stack.',
      'Use the session playground or POST /api/v1/ai/chat/completions on this deployment only after the probe is operational and a model id is listed.',
      'If you need a custom workflow, ask sales about retainer-support-starter, retainer-support-pro, or a quoted setup. A retainer does not open a pipeline desk.',
    ],
  },
  {
    slug: 'read-control-plane-status-and-telemetry',
    problem: 'A public Monitoring page used to promise logs, traces, and alert routing. The shipped path is the status page, portal metrics when a hypervisor reports, and the usage explorer for stored billing meters.',
    steps: [
      'Confirm there is no monitoring plan id in the registry. Do not check out a SKU that is not published.',
      'Open /vaulthost/status. That page probes this website’s control plane. It does not sample customer attack traffic and it does not publish a 90-day uptime chart.',
      'If you own a hosting service, open /portal/service/ and the service id. Refresh telemetry. CPU, memory, disk, and network appear only when a hypervisor adapter reports a live sample.',
      'If the desk says live telemetry is unavailable, treat the samples as unpublished. Null is not a healthy zero.',
      'Open /portal/usage for stored usage_records. Metered writers today are object storage, tunnels, and AI tokens. Unmetered products stay labeled.',
      'If you need incident follow-up, open Portal Support with the service id, or ask sales about retainer-support-starter, retainer-support-pro, or retainer-devops. A retainer does not open a log desk or an alert router.',
    ],
  },
  {
    slug: 'ai-ops-is-gateway-and-dual-control',
    problem: 'A public AI Ops page used to promise predictive scaling and a native ops fleet. The shipped path is the AI Gateway desk, Action Gateway dual-control, and quoted staff retainers.',
    steps: [
      'Confirm there is no AI ops plan id in the registry. Do not check out an ops SKU that is not published.',
      'If you need completions, buy plan id ai-gateway-starter or ai-gateway-pro at checkout. Checkout is INR plus GST. Both SKUs are beta.',
      'Open /portal/cloud/ai and mint a key. Store the secret immediately. Later lists show a prefix only.',
      'Read the live probe. Unconfigured, unreachable, and rejected states keep completions closed. The optional gateway URL may be unset.',
      'Treat irreversible mutations as Action Gateway work. Medium-risk steps need an admin approval. Critical steps need two distinct staff approvals.',
      'If you need capacity review, incident follow-up, or a change window, ask sales about retainer-support-starter, retainer-support-pro, or retainer-devops. A retainer does not open an AI ops desk or an auto-scale loop.',
    ],
  },
  {
    slug: 'open-website-builder-after-credentials',
    problem: 'A paid website-builder SKU is a hosting service. The published site waits for staff provision until the builder plane is GA.',
    steps: [
      'Buy plan id website-builder-starter at /vaulthost/checkout/?plan=website-builder-starter. Checkout is INR plus GST.',
      'Enter the origin domain on checkout. The city picker is hidden on this category. The order still defaults location to pune.',
      'Wait until staff save hostname, address, and login on the service desk. There is no signed-in builder editor on the portal.',
      'Open /portal/service/ and the service id. An empty credential state means delivery is still pending.',
      'Catalog bullets are one published site, a template library, custom domain, SSL, and India support. They are labels on the registry row.',
      'Request a certificate on that paid service after DNS points at the saved address. There is no catalog SSL SKU.',
      'If the custom domain still needs attaching, open Portal → Support with the service id. A ticket does not invent a live editor.',
    ],
  },
  {
    slug: 'manual-server-and-console',
    problem: 'A paid order does not have an IP or a browser console until staff write them.',
    steps: [
      'Open Admin → Orders and the order. Razorpay orders are already paid. Proof uploads stay pending until you accept them.',
      'Click Approve & Manual Setup. That creates the service row. Automatic provisioning is a different button and needs a live node.',
      'Enter hostname, IP, SSH user, password or port, and the Guacamole connection id from the lab.',
      'Leave the console URL as https://lab.elsxglobal.com/guacamole unless you are pasting a full /#/client/ link. Do not use /guacamoloe.',
      'Save. The customer sees the same values under Portal → Services and can open the console.',
      'To change the console later, open the same order and save again. The new connection id replaces the old link.',
    ],
  },
  {
    slug: 'why-create-asks-for-a-plan',
    problem: 'The panel used to create tunnels, buckets, and workers for a login that had never paid.',
    steps: [
      'Create actions now check the signed-in user for a paid order or an existing service.',
      'If neither exists, the API returns HTTP 402 and the screen tells you to open /vaulthost/pricing.',
      'Start, stop, and restart still work on a server you already own.',
      'Staff identities set in app_metadata are not blocked by this check.',
      'A failed request must not draw a fake resource in the list. Refresh the page. If it is not in the API list, it was not created.',
    ],
  },
  {
    slug: 'vaulttunnel-instead-of-a-public-ingress',
    problem: 'You need a named public path to a service on your laptop or a private port, without opening that port on the firewall.',
    steps: [
      'Purchase a plan on the account you will use.',
      'Open Portal → VaultTunnels and create a tunnel only after that purchase. The form names the tunnel and the local URL, such as http://localhost:3000.',
      'The public name is on elsxglobal.com. There is no separate vaulthost.cloud zone.',
      'Copy the token the API returns and run the connector on the machine that hosts the local port.',
      'If create is refused, you are not entitled yet. Pay first, then create. Do not reuse a token from another account.',
    ],
  },
  {
    slug: 'vaultr2-s3-compatible-storage',
    problem: 'Applications that already speak the S3 API need a bucket and a key on this platform, billed in INR.',
    steps: [
      'Purchase a storage or hosting plan on this login.',
      'Open Portal → Object Storage and create a bucket. Unpaid accounts receive a payment error instead of a bucket.',
      'Create an access key from the same page after the bucket exists.',
      'Point your S3 client at the endpoint shown in the portal, with that key. Use path-style requests if your client requires them.',
      'Do not expect a bucket that only appeared after a network error. Reload the list from the server.',
    ],
  },
  {
    slug: 'deploy-nextjs-vaultpages',
    problem: 'A git URL in the Pages form is not a running site.',
    steps: [
      'Pay on the account, then open Portal → VaultPages.',
      'Submit an HTTPS GitHub, GitLab, or Bitbucket URL. The API records the project as idle.',
      'A deployment request writes a queued row. No builder is attached, so the site does not go live from this form.',
      'The log view says that when no build log exists. Do not treat sample output as a deploy.',
      'To run an app now, use the paid server and Portal → Deploy, which can run a one-click command over SSH when the service has an address and a password.',
    ],
  },
  {
    slug: 'migrate-s3-to-vaultr2',
    problem: 'There is no migration job that copies a foreign bucket for you.',
    steps: [
      'Create a paid bucket and an access key in Portal → Object Storage.',
      'Use your own S3 client, with the endpoint shown in the portal, to copy objects from the source bucket.',
      'This product does not pause the source bucket, and it does not promise zero downtime.',
      'Reload the portal list. Objects that the copy tool did not upload are not in the bucket.',
      'If the copy needs staff help, open a support ticket with the bucket name. Do not send secret keys in the ticket.',
    ],
  },
  {
    slug: 'transfer-dns-godaddy',
    problem: 'Changing a registrar does not by itself make this platform authoritative.',
    steps: [
      'Export the current records from the registrar and keep that file.',
      'Open Portal → DNS. Records you save are stored for the account.',
      'They become authoritative when VaultDNS is configured for the zone and the registrar delegates to the nameservers staff give you.',
      'If VaultDNS is not configured, a cache purge returns an error and nothing was purged.',
      'There is no published uptime figure for DNS. Confirm the zone with a lookup against the nameserver you were given.',
    ],
  },
  {
    slug: 'terraform-provider-quickstart',
    problem: 'No Terraform provider is published for this platform.',
    steps: NOT_SELF_SERVE('Infrastructure as code'),
  },
  {
    slug: 'custom-domain-ssl-setup',
    problem: 'A certificate exists only after the configured hosting panel, or staff, accept the domain on a paid service.',
    steps: [
      'The domain must already point at a paid service, and that service must be active.',
      'The current service console does not show a certificate button. Open Portal Support with the service id and ask for issuance.',
      'Issuance goes through the hosting panel when that panel is configured for the node. If it is not configured, the request fails and no certificate is invented. Staff can install a certificate on the same service.',
      'VaultDNS can store records. It does not run a DNS-01 challenge, and there is no anycast certificate plane.',
      'A request row is stored as issued or failed. An empty history means nothing was issued.',
      'Wildcard coverage and organization-validated certificates are staff requests. They are not catalog SKUs.',
    ],
  },
  {
    slug: 'writing-v8-isolate-workers',
    problem: 'The marketing editor does not run code.',
    steps: [
      'The workers page on the marketing site is a sample. It does not select a city or measure a cold start.',
      'Portal → Workers does not start an isolate by itself.',
      'Application code that must run today belongs on a paid server. Use SSH from the service page, or Portal → Deploy for a one-click install when SSH credentials exist.',
      'If you need staff to place a process on that server, open a support ticket with the service id.',
    ],
  },
  {
    slug: 'vaultkv-session-cache',
    problem: 'Keys are rows on the account, not a timed edge cache.',
    steps: [
      'Pay, then open Portal → VaultKV.',
      'Create a namespace. If the API returns an error, the namespace is not in the list.',
      'Put a key in that namespace. The value is stored in the account database.',
      'Read it back from the same page. A missing key is a 404, not a value from memory.',
      'Latency is not published. Do not plan a session cache around a millisecond figure.',
    ],
  },
  {
    slug: 'binding-vaultd1-sqlite',
    problem: 'There is no distributed SQLite product to bind.',
    steps: [
      'Portal → Databases lists a project only after a configured database provider returns an id and the row is saved.',
      'The page does not run SQL and does not show replica counts.',
      'If the provider is not configured, create fails and the list stays empty.',
      'A managed PostgreSQL plan in the catalog is a purchase. It is not the same as an edge SQLite binding.',
      'Ask support before expecting a connection string. A host is shown only when the provider returned one.',
    ],
  },
  {
    slug: 'streaming-web-streams-api',
    problem: 'There is no edge runtime that streams responses for you.',
    steps: NOT_SELF_SERVE('HTTP streaming at the edge'),
  },
  {
    slug: 'edge-cron-triggers',
    problem: 'Queues do not deliver messages, and there is no edge cron.',
    steps: [
      'Portal → Queues can record a queue name after payment.',
      'Publish and purge return an error because no broker is configured. The message count is not metered.',
      'Scheduled work has to run on a server you already have, with cron on that machine, or you open a support ticket.',
      'Do not treat a success toast from an older screen as delivery. Refresh the list from the API.',
    ],
  },
  {
    slug: 'universal-openai-anthropic-proxy',
    problem: 'The gateway answers only when a model provider is configured.',
    steps: [
      'Open Portal → AI. The page does not invent a completion.',
      'A request is sent through the configured provider chain. If none is configured, the call fails.',
      'The response includes the model that actually answered when one did. It does not invent token totals.',
      'There is no published count of providers. Use the model id your key is allowed to call.',
      'Unpaid create checks still apply where the route requires a plan.',
    ],
  },
  {
    slug: 'semantic-caching-vectorize',
    problem: 'Semantic cache hit time and a savings percentage are not published.',
    steps: NOT_SELF_SERVE('Semantic caching'),
  },
  {
    slug: 'model-fallback-chains',
    problem: 'Fallback only tries the next configured model. It is not an uptime guarantee.',
    steps: [
      'The router builds an ordered list of model ids for the provider you asked for.',
      'Each candidate is called in order. The first answer is returned, with a flag when it was not the model you named.',
      'If every candidate fails, you get an error. No sample completion is substituted.',
      'Configure the provider before expecting a second model to exist.',
    ],
  },
  {
    slug: 'api-key-rate-limiting-budgets',
    problem: 'A portal key is not a budget enforcer.',
    steps: [
      'Open Portal → Profile → API Keys and create a key on this login.',
      'The key is stored for the account. A failed insert means it was not created.',
      'Per-key spend caps and Slack alerts are not a self-serve product.',
      'Provider rate limits still come from the model vendor. This platform does not publish a dollar cap you can set on the key.',
    ],
  },
  {
    slug: 'streaming-llm-evals',
    problem: 'Token latency dashboards are not published.',
    steps: NOT_SELF_SERVE('LLM telemetry'),
  },
  {
    slug: 'vaulttunnel-wireguard-setup',
    problem: 'The product tunnel is the portal flow, not a separate WireGuard recipe.',
    steps: [
      'Use the guide “VaultTunnel when you need a private path to a local port”.',
      'Buy a plan, create the tunnel in Portal → VaultTunnels, and run the connector with the token that call returned.',
      'A WireGuard config, a city, and a handshake time are not published on the marketing page.',
      'If the connector is refused, the account is not entitled or the token is wrong. Do not reuse another account’s token.',
    ],
  },
  {
    slug: 'waf-rules-wordpress-nextjs',
    problem: 'There is no managed OWASP ruleset deployed in front of sites.',
    steps: [
      'Admin → Security can save a firewall record for the signed-in account.',
      'That record is not a live edge firewall and hit counts are not published.',
      'WordPress on a paid server is installed from Portal → Deploy when SSH credentials exist. The install does not add a WAF.',
      'If you need filtering on that server, open a support ticket with the service id.',
    ],
  },
  {
    slug: 'totp-step-up-auth',
    problem: 'Authenticator enrollment and passkey registration are in the profile. They succeed only when the auth service accepts them.',
    steps: [
      'Sign in and open Portal → Profile → Security.',
      'Start TOTP enrollment. The page shows the authenticator URI from the auth service.',
      'Enter the six-digit code. The factor is on only after verification succeeds.',
      'Add a passkey from the same page. The browser must complete the WebAuthn prompt. If the auth service has passkeys off, the page shows that refusal.',
      'Sign-in also accepts an email code when SMTP is configured, and a passkey already registered on the account.',
      'Some irreversible admin actions ask for a step-up. That challenge is separate from turning on TOTP.',
    ],
  },
  {
    slug: 'post-quantum-tls-edge',
    problem: 'Post-quantum TLS is not a switch in this product.',
    steps: NOT_SELF_SERVE('Post-quantum TLS'),
  },
  {
    slug: 'mitigating-layer7-ddos',
    problem: 'A customer needs to report a slow or unreachable service. There is no self-serve mitigation console.',
    steps: [
      'Sign in and open Portal → Services. Copy the service id of the hostname that is failing.',
      'Open Portal → Support and create a ticket. Use high or critical priority when the site is down.',
      'Include the service id, hostname, start time, and what you observed. Attach application logs if you have them.',
      'If you cannot sign in, use the support email or phone from the site footer and send the same facts.',
      'Read /vaulthost/status for this website’s probes. A green operator probe does not prove a customer node is healthy.',
      'WAF and CDN desks store policy inventory. Saving a rule does not attach live blocking or a published scrubbing capacity.',
    ],
  },
  {
    slug: 'aws-sdk-vaultr2-s3-client',
    problem: 'The S3 client must use the endpoint and key the portal shows after a bucket exists.',
    steps: [
      'Create the paid bucket and access key in Portal → Object Storage.',
      'In the AWS SDK, set the endpoint to the value on that page and the credentials to the key you just created.',
      'Do not point the client at an AWS region hostname and expect this account’s objects.',
      'If the portal has no endpoint yet, the bucket is not ready. Do not invent a hostname.',
    ],
  },
  {
    slug: 'drizzle-orm-vaultd1-migrations',
    problem: 'There is no edge SQLite product for Drizzle to migrate.',
    steps: NOT_SELF_SERVE('Drizzle on edge SQLite'),
  },
  {
    slug: 'vector-search-vaultvectorize',
    problem: 'A vector index is not a self-serve product.',
    steps: NOT_SELF_SERVE('Vector search'),
  },
  {
    slug: 'r2-object-lifecycle-tiering',
    problem: 'Lifecycle rules are not a self-serve control.',
    steps: [
      'Objects stay until you delete them with the same S3 client you used to upload, against the portal endpoint.',
      'There is no screen that expires objects after 90 days or moves them to an archive tier.',
      'If you need a retention rule, open a support ticket with the bucket name. Do not assume a policy is already running.',
    ],
  },
  {
    slug: 'presigned-urls-client-uploads',
    problem: 'The portal does not mint a presigned upload URL.',
    steps: [
      'Uploads use the access key from Portal → Object Storage and the endpoint shown there.',
      'A presigned URL has to be produced by your own application with that key. This site does not generate one for you.',
      'If the key was not saved, the upload will fail. Create the key again and use the new secret once.',
    ],
  },
  {
    slug: 'gst-invoices-indian-enterprises',
    problem: 'Invoices exist for paid orders. A GSTIN on the invoice is not implied by a login.',
    steps: [
      'Pay through checkout. Razorpay is the payment processor.',
      'Open Portal → Billing and the invoice for that order.',
      'India reseller and partner records require a GSTIN when staff create them. A customer invoice shows the tax fields that were stored, and an empty tax field is empty.',
      'Do not expect a sample GST row. An export with no invoices is an empty file, not a demo return.',
    ],
  },
  {
    slug: 'budget-alerts-threshold-webhooks',
    problem: 'Spend alerts at fixed percentages are not a self-serve product.',
    steps: NOT_SELF_SERVE('Budget webhooks'),
  },
  {
    slug: 'api-keys-team-rbac-roles',
    problem: 'Extra people on a company are seats. They are not a full role catalogue.',
    steps: [
      'Open Portal → Company to add a seat. The list shows saved seats, or it is empty.',
      'API keys are created under Portal → Profile → API Keys for the signed-in user.',
      'Staff roles are set in app_metadata by an administrator. A user cannot grant themselves admin from profile data.',
      'If a seat save fails, the person was not added. Refresh the page before sharing access.',
    ],
  },
  {
    slug: 'upi-cards-netbanking-payments',
    problem: 'Checkout collects payment through Razorpay. It does not store a card on this server as a second processor.',
    steps: [
      'Choose a published plan and start checkout while signed in.',
      'Pay with Razorpay. When the popup succeeds, the page says Paid. The webhook is only a backup if the browser closed early.',
      'UPI or bank transfer with an uploaded proof says Pending verification. That path is not the webhook. Staff approve it in Admin → Orders.',
      'After approval, staff deliver the server and the browser console. Then Portal → Services shows the machine.',
      'If payment is declined, the order stays unpaid and no server is created.',
    ],
  },
  {
    slug: 'enterprise-sla-volume-contracts',
    problem: 'No uptime percentage is published, including 99.9% or higher.',
    steps: [
      'Read the plan catalog for the price. A discount that is not in that catalog is not a price.',
      'A custom contract is a conversation. Open Portal → Support or the contact page and say which plan you already pay for.',
      'Staff can record a partner note. That note is not a signed MSA and it does not create a measured SLA.',
      'Do not describe VaultHost as a percentage cheaper than AWS, Azure, or Google Cloud.',
    ],
  },
];

export function stepsForSlug(slug: string): KbStepGuide | undefined {
  return KB_STEP_GUIDES.find((guide) => guide.slug === slug);
}
