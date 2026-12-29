/**
 * Account lifecycle for every persona that can sign in.
 * Stages describe what the product actually does. Nothing here provisions,
 * pays out, or deletes a server by itself.
 */

export type JourneyId = 'customer' | 'reseller' | 'partner' | 'support' | 'staff' | 'offboard';

export interface JourneyStage {
  id: string;
  title: string;
  owner: 'customer' | 'staff' | 'system';
  happens: string;
  youDo: string;
  staffDo: string;
  automatic: boolean;
  href?: string;
}

export interface Journey {
  id: JourneyId;
  title: string;
  summary: string;
  stages: JourneyStage[];
}

export const JOURNEYS: Journey[] = [
  {
    id: 'customer',
    title: 'Customer',
    summary: 'Create an account, pay, wait for staff to activate the service, then use the portal. Signup stays open even when first purchases are paused.',
    stages: [
      {
        id: 'purchases_paused',
        title: 'Account open, first purchase paused',
        owner: 'staff',
        happens: 'The person can sign in. Checkout refuses a first purchase until Site Settings turns new-customer purchases back on.',
        youDo: 'Keep the account. Try checkout again later, or open a support ticket if a purchase was already expected.',
        staffDo: 'Turn “New customer purchases” on in Site Settings when onboarding should resume. Existing paying customers are not blocked by that switch.',
        automatic: false,
        href: '/portal/support',
      },
      {
        id: 'ready_to_buy',
        title: 'Ready to purchase',
        owner: 'customer',
        happens: 'No paid order yet. Catalog prices come from the plan registry.',
        youDo: 'Choose a plan on checkout and pay with Razorpay.',
        staffDo: 'Nothing until a payment arrives.',
        automatic: false,
        href: '/vaulthost/pricing',
      },
      {
        id: 'payment_due',
        title: 'Payment not finished',
        owner: 'customer',
        happens: 'An order exists and is still unpaid or processing.',
        youDo: 'Finish checkout. The portal lists the order as awaiting activation until it is paid.',
        staffDo: 'Do not provision an unpaid order.',
        automatic: false,
        href: '/portal/billing',
      },
      {
        id: 'awaiting_activation',
        title: 'Paid, waiting for activation',
        owner: 'staff',
        happens: 'Payment was claimed. A service is not active until staff delivers credentials or an infrastructure node is in auto mode.',
        youDo: 'Watch the service page. Use support if it stays here.',
        staffDo: 'Approve the order and deliver access. Auto mode only runs when a node is active.',
        automatic: false,
        href: '/portal/service',
      },
      {
        id: 'service_live',
        title: 'Service live',
        owner: 'customer',
        happens: 'At least one hosting service is active. Static IPv4 is only present when that add-on was purchased.',
        youDo: 'Use the service, invoices, and one-click install command. Cloud creates still require a paid plan.',
        staffDo: 'Renew, suspend, or change the service from the admin services list.',
        automatic: false,
        href: '/portal/service',
      },
      {
        id: 'suspended',
        title: 'Service suspended',
        owner: 'staff',
        happens: 'The service record is suspended. The account itself can still sign in.',
        youDo: 'Pay an open invoice or ask support to review the suspension.',
        staffDo: 'Restore only after the billing reason is cleared.',
        automatic: false,
        href: '/portal/billing',
      },
    ],
  },
  {
    id: 'reseller',
    title: 'Reseller',
    summary: 'A reseller is a portal user with a tax identity, a margin, and linked customer accounts. Commission is not paid out automatically.',
    stages: [
      {
        id: 'not_started',
        title: 'Not a reseller',
        owner: 'customer',
        happens: 'No reseller account and no reseller application for this user.',
        youDo: 'Apply on the partner page with a GSTIN in India or a local tax id elsewhere.',
        staffDo: 'Nothing until an application arrives.',
        automatic: false,
        href: '/portal/partners',
      },
      {
        id: 'application_review',
        title: 'Application in review',
        owner: 'staff',
        happens: 'The application or reseller row is pending. A pending row cannot sell until tax identity is accepted.',
        youDo: 'Wait. Correct the tax id if staff asks.',
        staffDo: 'Approve or reject in Partner programs. Approval does not create a payout.',
        automatic: false,
        href: '/portal/partners',
      },
      {
        id: 'authorized',
        title: 'Authorized reseller',
        owner: 'customer',
        happens: 'The reseller row is active. The console shows margin, credit, and linked customers.',
        youDo: 'Link an existing portal user as a sub-account from the reseller console.',
        staffDo: 'Adjust margin or suspend the reseller row. There is no white-label checkout domain.',
        automatic: false,
        href: '/portal/reseller',
      },
      {
        id: 'suspended',
        title: 'Reseller suspended',
        owner: 'staff',
        happens: 'The reseller row is suspended. Linked customers keep their own services.',
        youDo: 'Contact support. Do not create new sub-accounts until the row is active again.',
        staffDo: 'Reinstate only after the tax or conduct issue is closed.',
        automatic: false,
        href: '/portal/support',
      },
    ],
  },
  {
    id: 'partner',
    title: 'Infrastructure or delivery partner',
    summary: 'Infra collaboration and delivery applications are reviewed by staff. Approval is a status, not a capacity listing or a contract upload.',
    stages: [
      {
        id: 'not_started',
        title: 'No application',
        owner: 'customer',
        happens: 'This user has no infra or delivery application.',
        youDo: 'Apply and describe real capacity. Do not send invented regions or client names.',
        staffDo: 'Nothing yet.',
        automatic: false,
        href: '/portal/partners',
      },
      {
        id: 'pending',
        title: 'Pending review',
        owner: 'staff',
        happens: 'The application is pending or in review.',
        youDo: 'Reply if staff asks for the tax id or a capacity correction.',
        staffDo: 'Set the application to approved or rejected and write a review note.',
        automatic: false,
        href: '/portal/partners',
      },
      {
        id: 'approved',
        title: 'Approved',
        owner: 'staff',
        happens: 'Staff accepted the application. There is no deal room and no automatic capacity editor.',
        youDo: 'Use support for the next operational step.',
        staffDo: 'Keep the commercial work in the partner admin list. Do not invent a marketplace ranking.',
        automatic: false,
        href: '/portal/support',
      },
      {
        id: 'rejected',
        title: 'Rejected',
        owner: 'staff',
        happens: 'Staff rejected the application. The account can still buy as a customer.',
        youDo: 'Read the review note and apply again only if the reason is fixed.',
        staffDo: 'Leave the note on the application.',
        automatic: false,
        href: '/portal/partners',
      },
    ],
  },
  {
    id: 'support',
    title: 'Support',
    summary: 'Tickets are stored on the account. First-response time is not measured yet.',
    stages: [
      {
        id: 'none',
        title: 'No open ticket',
        owner: 'customer',
        happens: 'Nothing is waiting on support.',
        youDo: 'Open a ticket from the portal, or use the knowledge base for access steps.',
        staffDo: 'No queue item.',
        automatic: false,
        href: '/portal/support',
      },
      {
        id: 'open',
        title: 'Ticket open',
        owner: 'staff',
        happens: 'At least one ticket is open. There is no published response clock.',
        youDo: 'Add the service id and what you already tried.',
        staffDo: 'Reply on the ticket and move it to in progress or resolved.',
        automatic: false,
        href: '/portal/support',
      },
      {
        id: 'with_staff',
        title: 'With staff',
        owner: 'staff',
        happens: 'A ticket is in progress.',
        youDo: 'Answer on the same ticket.',
        staffDo: 'Resolve it when the request is done. Closing a ticket does not change the server.',
        automatic: false,
        href: '/portal/support',
      },
    ],
  },
  {
    id: 'staff',
    title: 'Staff',
    summary: 'Staff rights come only from the server identity record. A customer account does not become staff by editing its profile.',
    stages: [
      {
        id: 'none',
        title: 'Not staff',
        owner: 'system',
        happens: 'This login has no admin role.',
        youDo: 'Use the customer, reseller, and support journeys.',
        staffDo: 'Grant a role from Identity only when this person should operate the admin console.',
        automatic: false,
        href: '/portal/access',
      },
      {
        id: 'viewer',
        title: 'Viewer',
        owner: 'staff',
        happens: 'Read-only admin. Writes stay forbidden.',
        youDo: 'Read lists and exports.',
        staffDo: 'Do not share a write role for convenience.',
        automatic: false,
        href: '/admin',
      },
      {
        id: 'scoped',
        title: 'Billing, support, or ops',
        owner: 'staff',
        happens: 'Only the actions mapped to that role run. Destructive actions need a 60-minute grant.',
        youDo: 'Work the queue for that role.',
        staffDo: 'Issue the grant from Identity, then revoke it.',
        automatic: false,
        href: '/admin/iam',
      },
      {
        id: 'master',
        title: 'Master admin',
        owner: 'staff',
        happens: 'Standing privilege. Grants and bindings are still audited.',
        youDo: 'Pause new-customer purchases, authorize resellers, and record offboarding.',
        staffDo: 'Record the offboard confirmation here before terminating a service.',
        automatic: false,
        href: '/admin/lifecycle',
      },
    ],
  },
  {
    id: 'offboard',
    title: 'Offboarding',
    summary: 'Leaving is a written request. The server stays until staff terminates it. Invoices are kept.',
    stages: [
      {
        id: 'not_requested',
        title: 'No offboard request',
        owner: 'customer',
        happens: 'The account is in normal use.',
        youDo: 'Request offboarding from this page when the service should end. Say which service and the last day you need it.',
        staffDo: 'Nothing.',
        automatic: false,
      },
      {
        id: 'requested',
        title: 'Requested by the customer',
        owner: 'staff',
        happens: 'The request is stored on the account. No server is deleted by this step.',
        youDo: 'Keep paying until staff confirms the end date. Export anything you need.',
        staffDo: 'Confirm the request, terminate the service in the services console, then mark offboarding closed.',
        automatic: false,
        href: '/portal/service',
      },
      {
        id: 'confirmed',
        title: 'Confirmed by staff',
        owner: 'staff',
        happens: 'Staff accepted the request. Termination is still a separate service action.',
        youDo: 'Watch the service page until the status is no longer active.',
        staffDo: 'Terminate the service, then record offboard closed.',
        automatic: false,
        href: '/admin/services',
      },
      {
        id: 'closed',
        title: 'Closed',
        owner: 'staff',
        happens: 'Staff recorded that offboarding is finished. The login can remain so invoices stay readable.',
        youDo: 'Download invoices. Creating a new service follows the customer journey again.',
        staffDo: 'Do not delete the invoice history as part of this step.',
        automatic: false,
        href: '/portal/invoice',
      },
    ],
  },
];

export const STAFF_LIFECYCLE_STAGES = ['support_handoff', 'offboard_confirmed', 'offboard_closed'] as const;
export type StaffLifecycleStage = (typeof STAFF_LIFECYCLE_STAGES)[number];

export interface LifecycleFacts {
  purchasesOpen: boolean;
  hasPriorPurchase: boolean;
  latestOrderStatus: string | null;
  serviceStatuses: string[];
  openTickets: number;
  inProgressTickets: number;
  resellerStatus: string | null;
  partnerStatus: string | null;
  staffRole: string | null;
  events: Array<{ journey: string; stage: string }>;
}

export interface JourneyPosition {
  journeyId: JourneyId;
  stageId: string;
  detail: string;
}

const PAID = ['paid', 'provisioning', 'active', 'completed', 'pending_provisioning'];

function hasEvent(facts: LifecycleFacts, stage: string): boolean {
  return facts.events.some((e) => e.stage === stage);
}

export function positionsFromFacts(facts: LifecycleFacts): JourneyPosition[] {
  const services = facts.serviceStatuses.map((s) => s.toLowerCase());
  const order = (facts.latestOrderStatus || '').toLowerCase();
  const live = services.includes('active');
  const suspended = services.includes('suspended') && !live;

  let customer: JourneyPosition;
  if (suspended) {
    customer = { journeyId: 'customer', stageId: 'suspended', detail: 'A service is suspended and none is active.' };
  } else if (live) {
    customer = { journeyId: 'customer', stageId: 'service_live', detail: 'At least one service is active.' };
  } else if (PAID.includes(order) || services.includes('provisioning')) {
    customer = { journeyId: 'customer', stageId: 'awaiting_activation', detail: 'Payment or provisioning is recorded, and no service is active yet.' };
  } else if (['pending', 'pending_payment', 'payment_cancelled', 'payment_failed', 'processing'].includes(order)) {
    customer = { journeyId: 'customer', stageId: 'payment_due', detail: 'The latest order is not paid.' };
  } else if (!facts.purchasesOpen && !facts.hasPriorPurchase) {
    customer = { journeyId: 'customer', stageId: 'purchases_paused', detail: 'First purchases are paused. The account can still sign in.' };
  } else {
    customer = { journeyId: 'customer', stageId: 'ready_to_buy', detail: 'No paid order yet, and checkout is open.' };
  }

  let reseller: JourneyPosition;
  const rs = (facts.resellerStatus || '').toLowerCase();
  if (rs === 'active') reseller = { journeyId: 'reseller', stageId: 'authorized', detail: 'Reseller row is active.' };
  else if (rs === 'suspended') reseller = { journeyId: 'reseller', stageId: 'suspended', detail: 'Reseller row is suspended.' };
  else if (rs === 'pending') reseller = { journeyId: 'reseller', stageId: 'application_review', detail: 'Reseller row is pending tax or staff review.' };
  else reseller = { journeyId: 'reseller', stageId: 'not_started', detail: 'No reseller account on this user.' };

  let partner: JourneyPosition;
  const ps = (facts.partnerStatus || '').toLowerCase();
  if (ps === 'approved') partner = { journeyId: 'partner', stageId: 'approved', detail: 'An infra or delivery application is approved.' };
  else if (ps === 'rejected') partner = { journeyId: 'partner', stageId: 'rejected', detail: 'The latest infra or delivery application was rejected.' };
  else if (ps === 'pending' || ps === 'review') partner = { journeyId: 'partner', stageId: 'pending', detail: 'An infra or delivery application is waiting on staff.' };
  else partner = { journeyId: 'partner', stageId: 'not_started', detail: 'No infra or delivery application.' };

  let support: JourneyPosition;
  if (facts.inProgressTickets > 0) support = { journeyId: 'support', stageId: 'with_staff', detail: `${facts.inProgressTickets} ticket(s) in progress.` };
  else if (facts.openTickets > 0) support = { journeyId: 'support', stageId: 'open', detail: `${facts.openTickets} open ticket(s).` };
  else support = { journeyId: 'support', stageId: 'none', detail: 'No open ticket.' };

  const role = facts.staffRole || 'none';
  let staff: JourneyPosition;
  if (role === 'master') staff = { journeyId: 'staff', stageId: 'master', detail: 'Master admin.' };
  else if (role === 'readonly_admin') staff = { journeyId: 'staff', stageId: 'viewer', detail: 'Read-only staff.' };
  else if (role === 'billing_admin' || role === 'support_admin' || role === 'ops_admin') {
    staff = { journeyId: 'staff', stageId: 'scoped', detail: role };
  } else staff = { journeyId: 'staff', stageId: 'none', detail: 'No staff role.' };

  let offboard: JourneyPosition;
  if (hasEvent(facts, 'offboard_closed')) offboard = { journeyId: 'offboard', stageId: 'closed', detail: 'Staff recorded offboarding as closed. Invoices stay.' };
  else if (hasEvent(facts, 'offboard_confirmed')) offboard = { journeyId: 'offboard', stageId: 'confirmed', detail: 'Staff confirmed the request. The service is ended separately.' };
  else if (hasEvent(facts, 'offboard_requested')) offboard = { journeyId: 'offboard', stageId: 'requested', detail: 'Customer asked to leave. Nothing has been deleted.' };
  else offboard = { journeyId: 'offboard', stageId: 'not_requested', detail: 'No offboard request.' };

  return [customer, reseller, partner, support, staff, offboard];
}

export function stageOf(journeyId: JourneyId, stageId: string): JourneyStage | undefined {
  return JOURNEYS.find((j) => j.id === journeyId)?.stages.find((s) => s.id === stageId);
}
