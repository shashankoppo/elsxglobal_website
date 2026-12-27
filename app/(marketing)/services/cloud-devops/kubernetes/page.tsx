import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Container,
  Headphones,
  KeyRound,
  MessageSquare,
  Server,
  Ticket,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';

const STARTER = getPlan('containers-starter');
const PRO = getPlan('containers-pro');
const VPS_STANDARD = getPlan('vps-standard');
const DEVOPS_PLAN = getPlan('retainer-devops');
const CONTAINER_PLANS = [STARTER, PRO].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = getActivePlans('retainer');
const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const PAGE_PATH = '/services/cloud-devops/kubernetes';
const CONTACT_API = '/api/portal/contact';
const CONTAINERS_PORTAL_PATH = '/portal/cloud/containers';
const CONTAINERS_API = '/api/cloud/containers';

const SHIPPED_PATHS = [
  {
    title: 'No Kubernetes catalog SKU',
    detail:
      'The plan registry has no Kubernetes category and no cluster plan id. Checkout rejects ids that are not in the registry. This services landing does not invent a control-plane tariff, a node-hour price, or a published cluster fee.',
  },
  {
    title: 'VaultContainers is namespace inventory',
    detail: `Paid containers-starter and containers-pro store namespace and workload names on ${CONTAINERS_PORTAL_PATH}. Replica counts, pod logs, CPU, and memory stay unpublished. Scale, restart, and log tail stay unavailable until a verified orchestrator is attached.`,
  },
  {
    title: 'The desk reports orchestrator status',
    detail: `GET ${CONTAINERS_API} returns account inventory and an orchestrator probe. An absent adapter, a loopback probe, or a health check that answered does not prove pods are scheduled and does not invent a live cluster fleet.`,
  },
  {
    title: 'A VPS is adjacent compute, not a cluster product',
    detail:
      'Buy a published hosting SKU such as vps-standard if you need a server. Checkout is INR plus GST with India GA ids pune, mumbai, and delhi. Payment creates a hosting_services row. Staff deliver credentials. That service is not a Kubernetes control plane.',
  },
  {
    title: 'Credentials arrive after staff delivery',
    detail:
      'Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Login and password appear on the portal service desk after they are recorded. An empty credential state means delivery is still pending.',
  },
  {
    title: 'The public form is a lead, not a cluster job',
    detail: `POST ${CONTACT_API} stores a contact lead. An unsigned lead is not a cluster ticket, not a kubeconfig, and not a published response clock. Signed-in customers open Portal Support with a service id after inventory or a host exists.`,
  },
  {
    title: 'Hands-on orchestration work is a retainer conversation',
    detail:
      'If you want staff hours around container records, a server, or a scoped cluster conversation, buy a support or DevOps retainer or ask sales. Catalog hours are engineering capacity. Buying a retainer does not attach a live fleet or hand out cluster credentials.',
  },
  {
    title: 'This platform itself runs Compose, not a customer cluster fleet',
    detail:
      'The public website, portal, and control plane run as Docker Compose services on one host. That stack is not a customer Kubernetes product and does not schedule customer pods.',
  },
];

const DESK_FACTS = [
  {
    title: 'Buy the inventory SKU first',
    detail:
      'Choose containers-starter or containers-pro. Checkout is INR plus GST. A paid plan is required before namespace creates. Catalog features are namespace inventory, workload names and image refs, and orchestrator status on the desk.',
  },
  {
    title: 'Sign in and open the containers desk',
    detail: `After the order is claimed, open ${CONTAINERS_PORTAL_PATH}. Create a namespace name. Add a workload name and image reference. Stored replica fields are inventory. They are not a live pod count.`,
  },
  {
    title: 'Read the orchestrator banner before you assume runtime',
    detail:
      'The desk states when no orchestrator is attached. A loopback URL is a local adapter. A successful health check still does not publish replica counts or logs. Do not expect kubectl credentials from this landing.',
  },
  {
    title: 'Keep the service or namespace id for support',
    detail:
      'If a paid containers plan or a host has an access problem, open Portal Support with the service id, what you stored, and what the desk reported. A ticket is a staff thread. It does not start a cluster.',
  },
];

const NOT_SHIPPED = [
  {
    title: 'No live cluster fleet on this landing',
    detail:
      'This page does not sell a managed control plane, multi-region node pools, GPU catalogs, or pod autoscaling. The containers desk is account inventory. Runtime stays unconfirmed until a verified orchestrator is attached, and even then replica counts and logs stay unpublished.',
  },
  {
    title: 'No GitOps install or mesh product',
    detail:
      'This landing does not install a continuous-delivery controller, a service mesh, Helm operators, or a secrets product. Those names are not catalog SKUs. A consulting conversation can scope staff hours. It is not a published product card.',
  },
  {
    title: 'No invented cluster counts or uptime percent',
    detail:
      'This landing does not publish a counted cluster total, a scale-to-zero clock, a cluster uptime percentage, or a cost-reduction figure. Those numbers are not in the claims registry as Kubernetes measurements.',
  },
  {
    title: 'No 24/7 cluster operations SKU at an invented tariff',
    detail:
      'Retainers publish monthly hours from the plan registry. Buying a retainer does not promise round-the-clock cluster upgrades, a published first-response clock for pods, or a staffed Kubernetes operations fleet.',
  },
];

const FAQS = [
  {
    question: 'Is there a Kubernetes SKU I can buy from this services page?',
    answer:
      'No. The plan registry has no Kubernetes category and no cluster plan id. The paid container SKUs are containers-starter and containers-pro. Those plans sell namespace inventory. Checkout rejects ids that are not published.',
  },
  {
    question: 'Does VaultHost run a live cluster for my workloads?',
    answer:
      'The shipped containers path is account inventory on the portal desk. The desk reports whether an orchestrator adapter is attached. A loopback probe or a health check is not a live cluster fleet. Replica counts, logs, CPU, and memory stay unpublished.',
  },
  {
    question: 'Where do I store namespace and workload names?',
    answer: `Buy a VaultContainers plan, sign in, and open ${CONTAINERS_PORTAL_PATH}. GET ${CONTAINERS_API} returns that account inventory. Do not expect kubectl credentials or a published pod list from this landing.`,
  },
  {
    question: 'What if I need a server instead of inventory records?',
    answer: VPS_STANDARD
      ? `Buy ${VPS_STANDARD.name} (${VPS_STANDARD.id}) at ${paiseToRupees(VPS_STANDARD.price_monthly_paise)} per month. ${CATALOG_TAX_CARD_NOTE}. Wait for staff credentials. That host is compute. It is not a Kubernetes SKU.`
      : 'Buy a published VPS SKU from the plan registry. Wait for staff credentials. That host is compute. It is not a Kubernetes SKU.',
  },
  {
    question: 'How do I ask staff about container or cluster work?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. After inventory or a host exists, signed-in customers open Portal Support with the service id. A lead or ticket is a conversation. It is not a live cluster.`,
  },
  {
    question: 'What do the container inventory plans cost?',
    answer: CONTAINER_PLANS.length
      ? CONTAINER_PLANS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') +
        `. ${CATALOG_TAX_CARD_NOTE}. Those SKUs sell namespace inventory. A live cluster is not claimed.`
      : `Container prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a live cluster product.`,
  },
  {
    question: 'Can staff help with orchestration work?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not attach a live cluster or start unmanaged cluster operations.`
      : 'Staff hours are a quoted retainer. They do not attach a live cluster.',
  },
  {
    question: 'Where is the VaultHost containers landing?',
    answer:
      'The product landing at /vaulthost/containers describes the same shipped path: namespace inventory, no live cluster fleet, and orchestrator status on the desk. This services page is the ELSxGlobal bookmark for that conversation.',
  },
];

function PlanCard({
  plan,
  note,
}: {
  plan: NonNullable<ReturnType<typeof getPlan>>;
  note: string;
}) {
  const monthlyOnly = plan.available_billing_cycles?.length === 1 && plan.available_billing_cycles[0] === 'monthly';
  return (
    <PanelCard className="v4-panel p-6 sm:p-8">
      <p className="text-xs uppercase tracking-wider text-signal font-mono">
        plan id {plan.id} · {plan.maturity ?? 'ga'}
      </p>
      <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
      <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
      <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
        <div>
          <div className="text-3xl font-semibold text-text-primary-v4">
            {paiseToRupees(plan.price_monthly_paise)}
            <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
          </div>
          <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle · {CATALOG_TAX_CARD_NOTE}</p>
        </div>
        {!monthlyOnly ? (
          <div>
            <div className="text-xl font-semibold text-text-primary-v4">
              {paiseToRupees(plan.price_annual_paise)}
              <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
            </div>
            <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
          </div>
        ) : null}
      </div>
      {plan.retainer_hours_monthly ? (
        <p className="mt-4 text-sm text-text-secondary-v4">
          Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
        </p>
      ) : null}
      <ul className="mt-6 space-y-2">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
            <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-text-muted-v4 mt-4">{note}</p>
      <div className="mt-8 flex flex-col sm:flex-row gap-3">
        <Link
          href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
        >
          Order monthly <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/vaulthost/pricing/"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
        >
          Pricing catalog
        </Link>
      </div>
    </PanelCard>
  );
}

export default function KubernetesPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Kubernetes and containers"
        title={
          <>
            Namespace inventory.{' '}
            <span className="text-signal">No live cluster fleet.</span>
          </>
        }
        description="ELSxGlobal does not sell a Kubernetes catalog product and does not run a live customer cluster fleet. VaultContainers stores namespace and workload names on the signed-in desk. Orchestrator status is reported. Replica counts and logs stay unpublished. A server SKU is adjacent compute. Staff hours are retainers. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/contact/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Ask sales about containers <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/containers/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            VaultContainers landing
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Inventory</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Namespaces and workloads</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No fleet</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Orchestrator reported on the desk</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Ticket</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Lead or support conversation</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_CARD_NOTE}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                What ships for containers today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no Kubernetes catalog SKU and no live customer cluster fleet. This landing
                maps the paths that do exist: VaultContainers inventory, orchestrator status,
                adjacent hosting, a contact lead, portal support, and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index < 3 ? <Container className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 || index === 4 ? <Server className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 6 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 7 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
                  <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                  <p className="text-text-secondary-v4">{item.detail}</p>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Containers desk: buy inventory, then store names
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Sign in after checkout and open the portal containers desk. That is the shipped
              path. It is not a cluster console.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {DESK_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no Kubernetes plan id. Do not check out a cluster SKU that is not published.</li>
                <li>Buy containers-starter or containers-pro. Checkout is INR plus GST.</li>
                <li>Open the portal containers desk and create a namespace name.</li>
                <li>Add a workload name and image reference. Treat replica fields as inventory.</li>
                <li>Read orchestrator status on the desk before you assume pods are scheduled.</li>
                <li>Buy a VPS SKU if you need a server. Wait for staff credentials.</li>
                <li>Open Portal Support with the service id if a paid plan has an access problem.</li>
              </ol>
              <Link href={`${CONTAINERS_PORTAL_PATH}/`} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the containers desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">India GA checkout and offices</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {GA_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mt-4">
                Published offices: {OFFICES.map((office) => office.city).join(', ')}. Those cities are
                office records. Checkout location ids are fulfillment labels for hosting SKUs. This
                landing does not claim a counted cluster region map.
              </p>
              <Link href="/vaulthost/containers/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                VaultContainers landing <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What this services landing does not sell
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              A public Kubernetes page used to promise a managed cluster fleet, mesh products,
              and published uptime. Those surfaces are not catalog products on this deployment.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {NOT_SHIPPED.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Adjacent catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_CARD_NOTE}. These SKUs sell
              namespace inventory or staff hours. They are not a live cluster product.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {CONTAINER_PLANS.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                note="This SKU is namespace inventory. Payment does not attach a live cluster or publish replica counts."
              />
            ))}
            {RETAINERS.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                note="Retainer hours are staff work. They do not attach a live cluster or hand out cluster credentials."
              />
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as a cluster product
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-12">
            {FAQS.map((item) => (
              <PanelCard key={item.question} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no Kubernetes SKU on this page. Do not check out a cluster id that is not in the registry.</li>
                  <li>Buy a VaultContainers plan and store namespace inventory on the portal desk.</li>
                  <li>Read orchestrator status before you assume pods are scheduled.</li>
                  <li>Buy a VPS SKU if you need a server, then wait for staff credentials.</li>
                  <li>Ask sales if you want staff hours scoped on a support or DevOps retainer.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Pricing catalog <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/containers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VaultContainers landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/kubernetes-namespace-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How this landing maps to inventory <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Contact sales <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>No Kubernetes SKU, cluster fee, or invented node-hour tariff is published.</li>
                  <li>No live cluster fleet, managed control plane, or published replica count.</li>
                  <li>No kubectl credentials, GitOps install, or mesh product from this page.</li>
                  <li>No counted cluster total and no cluster uptime percentage.</li>
                  <li>A contact lead is a conversation. It is not a provisioned cluster.</li>
                  <li>Orchestrator probes report adapter status. They do not prove pods are scheduled.</li>
                  <li>Retainers are staff hours. They do not attach a live cluster.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>PCI-DSS compliant payment processing via Razorpay is the payments phrase used at checkout.</li>
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  <MessageSquare className="inline h-3.5 w-3.5" /> This bookmark stays at {PAGE_PATH}.
                  The shipped purchase path is a VaultContainers inventory SKU.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
