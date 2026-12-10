/** Every backend area the admin panel can operate. One list, used as the desk. */

export type AdminModule = {
  href: string;
  label: string;
  manages: string;
};

export type AdminModuleGroup = {
  title: string;
  modules: AdminModule[];
};

export const ADMIN_MODULES: AdminModuleGroup[] = [
  {
    title: 'Commerce',
    modules: [
      { href: '/admin/orders/', label: 'Orders', manages: 'Approve, provision, and refund purchases' },
      { href: '/admin/services/', label: 'Services', manages: 'Provisioned servers and credential delivery' },
      { href: '/admin/invoices/', label: 'Invoices', manages: 'Invoice status and GST source rows' },
      { href: '/admin/payments/', label: 'Transactions', manages: 'Payment records' },
      { href: '/admin/billing/', label: 'Billing', manages: 'Subscriptions, credits, resellers, tax export' },
      { href: '/admin/plans/', label: 'Plans', manages: 'Catalog prices and features' },
      { href: '/admin/addons/', label: 'Add-ons', manages: 'Optional products' },
      { href: '/admin/coupons/', label: 'Coupons', manages: 'Discount codes' },
    ],
  },
  {
    title: 'People',
    modules: [
      { href: '/admin/users/', label: 'Users', manages: 'Customers, roles, suspend, password reset' },
      { href: '/admin/iam/', label: 'Identity and PAM', manages: 'Entity access and time-boxed privilege' },
      { href: '/admin/lifecycle/', label: 'Lifecycle', manages: 'Where each customer is in the journey' },
      { href: '/admin/partners/', label: 'Partners', manages: 'Reseller, infra, and delivery applications' },
      { href: '/admin/tickets/', label: 'Support', manages: 'Tickets and replies' },
      { href: '/admin/leads/', label: 'Leads', manages: 'Inbound sales leads' },
    ],
  },
  {
    title: 'Infrastructure',
    modules: [
      { href: '/admin/cloud/', label: 'Fleet', manages: 'Cloud resource overview' },
      { href: '/admin/settings-nodes/', label: 'Nodes', manages: 'Hypervisors and connection tests' },
      { href: '/admin/settings-provisioning/', label: 'Provisioning', manages: 'Panel and hypervisor credentials' },
      { href: '/admin/workers/', label: 'Workers', manages: 'Edge workers' },
      { href: '/admin/containers/', label: 'Containers', manages: 'Container workloads' },
      { href: '/admin/databases/', label: 'Databases', manages: 'Managed database instances' },
      { href: '/admin/storage/', label: 'Storage', manages: 'Object storage' },
      { href: '/admin/kv/', label: 'KV', manages: 'Key-value namespaces' },
      { href: '/admin/queues/', label: 'Queues', manages: 'Message queues' },
      { href: '/admin/dns/', label: 'DNS zones', manages: 'Zones' },
      { href: '/admin/dns-records/', label: 'DNS records', manages: 'Records inside zones' },
      { href: '/admin/tunnels/', label: 'Tunnels', manages: 'Private ingress' },
      { href: '/admin/pages/', label: 'Pages', manages: 'Hosted sites' },
    ],
  },
  {
    title: 'Control and safety',
    modules: [
      { href: '/admin/approval-queue/', label: 'Approvals', manages: 'Tier 3 dual control' },
      { href: '/admin/actions/', label: 'Audit', manages: 'Action gateway trail' },
      { href: '/admin/terminal/', label: 'System terminal', manages: 'Audited health, mail, console, and API commands' },
      { href: '/admin/activity/', label: 'Activity', manages: 'Staff actions' },
      { href: '/admin/ai-governance/', label: 'AI gateway', manages: 'Model gateway rules' },
      { href: '/admin/security/', label: 'Security rules', manages: 'WAF and security rules' },
    ],
  },
  {
    title: 'Settings',
    modules: [
      { href: '/admin/settings-payment/', label: 'Payments', manages: 'Razorpay keys and webhook secret' },
      { href: '/admin/settings-platform/', label: 'Email and API', manages: 'SMTP, PostgREST reload, console URL' },
      { href: '/admin/settings-site/', label: 'Site', manages: 'Organization profile and purchase switch' },
      { href: '/admin/settings-integrations/', label: 'Integrations', manages: 'Third-party connection values' },
      { href: '/admin/emails/', label: 'Email log', manages: 'Mail that the app attempted to send' },
    ],
  },
];
