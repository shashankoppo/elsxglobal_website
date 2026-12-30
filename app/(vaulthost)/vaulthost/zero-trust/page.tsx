import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Headphones,
  KeyRound,
  Lock,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { MAX_POLICY_ROWS } from '@/lib/waf/inventory';
import { MAX_OPEN_MAPPINGS } from '@/lib/onion/inventory';

const WAF_STARTER = getPlan('waf-starter');
const ONION_STARTER = getPlan('onion-hosting-starter');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const ADJACENT_PLANS = [WAF_STARTER, ONION_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const ACCOUNT_FACTS = [
  {
    title: 'Signed-in session on portal APIs',
    detail:
      'Portal and cloud APIs call the auth service to confirm the current user. A missing or expired session is refused. Anonymous visitors cannot read another account’s desks. Local token decoding is not used for access decisions.',
  },
  {
    title: 'Password, email code, and passkey sign-in',
    detail:
      'Sign-in at /portal/login accepts email and password. An email code is sent only when mail is configured. Passkey sign-in succeeds only when the auth service has passkeys enabled. A refused passkey is shown as a refusal, not as a live identity-proxy login.',
  },
  {
    title: 'Authenticator TOTP on the profile',
    detail:
      'Portal → Profile → Security can enroll an authenticator. The factor is on only after the six-digit code verifies. Sign-in then asks for that code when the session still needs a second factor. Hardware security keys are not a published enrollment flow.',
  },
  {
    title: 'Organization and company seats',
    detail:
      'GET and POST /api/portal/organizations require a signed-in session. Roles are owner, operator, billing, and viewer. Invite by email; the teammate can sign up later and accept. /portal/company records seats on the signed-in account. Org roles never grant staff admin.',
  },
  {
    title: 'Account API keys stay on the profile',
    detail:
      'Portal → Profile → API Keys lists keys for the signed-in user. Those keys belong to that account. They are not a Zero Trust device certificate, not a VPN client credential, and not an identity-proxy token.',
  },
  {
    title: 'Staff role stays on server-set metadata',
    detail:
      'Admin access is read from server-set account metadata. A user cannot grant themselves staff by editing profile fields. Irreversible mutations use Action Gateway dual-control. Tier 3 work waits for two distinct staff approvals.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No Zero Trust catalog SKU',
    detail:
      'The plan registry has no Zero Trust category and no access-proxy plan id. Checkout rejects ids that are not in the registry. This landing does not invent a free five-user pack, a per-user Teams tariff, or an enterprise device-agent bundle.',
  },
  {
    title: 'Auth and session are the shipped access path',
    detail:
      'Create an account at /portal/signup, confirm email when the auth service requires it, and sign in. After a session exists, portal desks stay scoped to that account. That is control-plane access for VaultHost. It is not a customer identity proxy for internal apps, SSH servers, or databases.',
  },
  {
    title: 'MFA is optional enrollment, not endpoint checks',
    detail:
      'TOTP on the profile and a second-factor prompt at sign-in protect the portal session. There is no device-agent download, no OS-version check, no disk-encryption check, and no published posture score before a customer app opens.',
  },
  {
    title: 'WAF stores policy, it does not proxy identity',
    detail: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) sells WAF policy inventory on /portal/cloud/waf. The desk stores detect or block mode and owasp_core metadata. Adapter status stays later. Saving a policy does not attach SSO in front of an internal app.`
      : 'WAF plans store policy inventory. They do not attach an identity proxy in front of customer apps.',
  },
  {
    title: 'Onion hostname after staff records it',
    detail: ONION_STARTER
      ? `${ONION_STARTER.name} (${ONION_STARTER.id}) stores privacy-ingress inventory on /portal/cloud/onion. Status starts pending_manual. An onion hostname appears only after staff record it. That mapping is not a Zero Trust access proxy and not a VPN replacement.`
      : 'Onion inventory waits for staff. A recorded hostname is not a Zero Trust access proxy.',
  },
  {
    title: 'This website rate-limits its own control plane',
    detail:
      'Public TLS and reverse proxy on this deployment terminate at the operator stack. The API gateway routes auth, REST, and storage and rate-limits those surfaces. That keeps this website reachable. It is not a customer Zero Trust gateway, not DNS or HTTP filtering for employee devices, and not a secure-web product.',
  },
  {
    title: 'Support is a ticket, not an access fleet',
    detail:
      'Portal support opens a staff thread. Incident follow-up uses the service id. A ticket is not session recording, not browser SSH or RDP proxying as a catalog product, and not a 24/7 identity-proxy SLA.',
  },
  {
    title: 'No live Zero Trust plane',
    detail:
      'This platform does not run a customer identity-aware access proxy, a VPN-replacement fleet, a device-posture agent, per-app SSO policies for arbitrary internal hostnames, risk-based auth for employee apps, data-loss prevention, or a published audit percentage. Custom access work is a quoted retainer, not a catalog Zero Trust product.',
  },
];

const FAQS = [
  {
    question: 'Is there a Zero Trust SKU I can buy?',
    answer:
      'No. The plan registry has no Zero Trust category and no access-proxy plan id. This landing does not sell a free user pack, a per-user Teams tariff, or a device-agent bundle. Checkout rejects ids that are not published.',
  },
  {
    question: 'What access controls ship today?',
    answer:
      'A portal account, a verified session, optional authenticator TOTP, optional passkey sign-in when the auth service allows it, organization membership, company seats, and account API keys. Those controls protect VaultHost desks. They do not put SSO in front of your internal apps.',
  },
  {
    question: 'Does sign-in connect a third-party identity directory?',
    answer:
      'No. Public sign-in is email and password, an email code when mail is configured, and a passkey when the auth service has passkeys enabled. This landing does not list third-party directory products and does not sell an identity-provider connector.',
  },
  {
    question: 'Can I require MFA on the portal?',
    answer:
      'You can enroll an authenticator on Portal → Profile → Security. The factor is on only after verification succeeds. After that, sign-in asks for the code when the session still needs a second factor. MFA on the portal is not an endpoint check and not per-app access policy.',
  },
  {
    question: 'Can I put my internal wiki or database behind VaultHost access?',
    answer:
      'No. There is no /portal/cloud/zero-trust desk, no identity-proxy hostname, and no per-app policy console. Hosting credentials after a paid server are a different surface. They are not a Zero Trust product.',
  },
  {
    question: 'Does the WAF desk replace an access proxy?',
    answer: WAF_STARTER
      ? `No. ${WAF_STARTER.id} stores detect or block policy on /portal/cloud/waf. The edge adapter is later. Hits and blocked counts stay unpublished. A saved WAF row is not SSO, not MFA for an internal app, and not a live identity proxy.`
      : 'The WAF desk stores policy inventory. It is not an identity proxy.',
  },
  {
    question: 'Does an onion hostname replace a VPN?',
    answer: ONION_STARTER
      ? `No. ${ONION_STARTER.id} stores a privacy-ingress mapping. Staff record the hostname. The desk does not publish live reachability. An onion mapping is not employee VPN replacement and not Zero Trust network access.`
      : 'Onion inventory is staff-fulfilled privacy ingress. It is not a VPN replacement.',
  },
  {
    question: 'How do organization roles work?',
    answer:
      'Open /portal/organization after sign-in. Create an organization, invite a user who already has a portal account, and assign owner, operator, billing, or viewer. Membership is scoped to that org. Those roles do not grant staff admin and do not open an access-proxy console.',
  },
  {
    question: 'Can staff design access for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not open a Zero Trust desk, a device-agent fleet, or a live identity proxy.`
      : 'Staff hours are a quoted retainer. They do not open a Zero Trust desk.',
  },
  {
    question: 'How are the adjacent WAF and onion plans billed?',
    answer: WAF_STARTER && ONION_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) is ${paiseToRupees(WAF_STARTER.price_monthly_paise)} per month. ${ONION_STARTER.name} (${ONION_STARTER.id}) is ${paiseToRupees(ONION_STARTER.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} Those SKUs sell policy or privacy-ingress inventory. They are not a Zero Trust product.`
      : `Adjacent plan prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a Zero Trust SKU.`,
  },
  {
    question: 'Is there a published audit percentage on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish an audit percentage, a device count, a user-seat ceiling for Zero Trust, or an access-proxy SLA. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a Zero Trust guarantee.`
      : 'This landing does not publish an audit percentage or a Zero Trust SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for access work that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultZeroTrustPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Zero Trust"
        eyebrowIcon="globe"
        title={
          <>
            No Zero Trust SKU.{' '}
            <span className="text-signal">Session, MFA, and org IAM are the shipped paths.</span>
          </>
        }
        description="VaultHost does not sell a Zero Trust catalog product and does not run a live identity-aware access proxy, device-posture agent, or VPN-replacement fleet. Portal access uses a verified session, optional authenticator TOTP, organization membership, and company seats. WAF plans store policy inventory. An onion hostname appears only after staff record it. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/portal/login/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Sign in to the portal <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/security/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Security overview
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Zero Trust plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Session</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Portal APIs confirm the signed-in user</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">TOTP</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Optional authenticator on the profile</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}, local support</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                What ships for Zero Trust today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in Zero Trust desk, no access-proxy SKU, and no published identity
                hostname. This landing maps the paths that do exist: portal session, MFA, organization
                IAM, WAF policy inventory, staff-recorded onion hostnames, portal support, and quoted
                retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 6 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 7 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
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
              Account access: session, MFA, and org IAM
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Sign-in is at /portal/login. Profile security is at /portal/profile. Organization
              membership is at /portal/organization. Company seats are at /portal/company. There is
              no Zero Trust desk on the cloud hub.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {ACCOUNT_FACTS.map((item) => (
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
                <li>Confirm there is no Zero Trust plan id. Do not check out an access SKU that is not published.</li>
                <li>Create a portal account and confirm email when the auth service asks for it.</li>
                <li>Sign in. Enroll an authenticator on the profile if you want a second factor on that session.</li>
                <li>If you share the account with a team, use organization membership or company seats.</li>
                <li>If you need WAF policy records, buy waf-starter and open the WAF desk after sign-in.</li>
                <li>If you need an onion hostname, buy onion-hosting-starter and wait for staff to record it.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer.</li>
              </ol>
              <Link href="/portal/profile/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open profile security <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Control plane and staff</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Public TLS and reverse proxy on this website terminate at the operator stack. Auth,
                REST, and storage are routed and rate-limited at the API gateway. Excess requests
                receive 429. That is operator protection for this deployment. It is not a customer
                Zero Trust gateway and not a VPN replacement for employee devices.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility certification or a Zero Trust datacenter.
              </p>
              <Link href="/vaulthost/status/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read platform status <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Adjacent catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not a
              Zero Trust product. They sell WAF policy inventory, privacy-ingress mapping, or staff
              hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {ADJACENT_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · adjacent inventory
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                  <div>
                    <div className="text-3xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_monthly_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle. {CATALOG_TAX_CARD_NOTE}</p>
                  </div>
                  <div>
                    <div className="text-xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_annual_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
                  </div>
                </div>
                <ul className="mt-6 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  This SKU is not a Zero Trust product and does not publish an identity-proxy hostname.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={plan.category === 'privacy' ? '/vaulthost/onion/' : '/vaulthost/waf/'}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    {plan.category === 'privacy' ? 'Onion landing' : 'WAF landing'}
                  </Link>
                </div>
              </PanelCard>
            ))}

            {RETAINERS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(plan.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                {plan.retainer_hours_monthly ? (
                  <p className="mt-4 text-sm text-text-secondary-v4">
                    Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
                  </p>
                ) : null}
                <p className="text-xs text-text-muted-v4 mt-4">
                  Retainer hours are staff work. They do not open a Zero Trust desk, a device-agent
                  fleet, or a live identity proxy.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/retainers/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Retainer catalog
                  </Link>
                </div>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as an access plane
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

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no Zero Trust SKU on this page. Do not check out an access id that is not in the registry.</li>
                  <li>Create a portal account and sign in. Confirm email when the auth service asks for it.</li>
                  <li>Enroll an authenticator on the profile if you want a second factor on that session.</li>
                  <li>Use organization membership or company seats if more than one person needs account access.</li>
                  <li>If you need WAF policy records, buy waf-starter and read adapter status on the WAF desk.</li>
                  <li>If you need an onion hostname, buy onion-hosting-starter and wait for staff to record it.</li>
                  <li>If a paid service has an access problem, open portal support with the service id.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/login/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal sign-in <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/profile/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Profile security <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/organization/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Organization IAM <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    WAF landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/onion/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Onion landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/zero-trust-session-and-org-iam/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How Zero Trust maps to shipped access <ArrowRight className="h-4 w-4" />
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
                  <li>No Zero Trust SKU, per-user access tariff, or free user pack is published.</li>
                  <li>No signed-in Zero Trust desk, identity-proxy hostname, or VPN-replacement fleet.</li>
                  <li>No device-posture agent, OS check, disk-encryption check, or posture score.</li>
                  <li>No per-app SSO policy for arbitrary internal hostnames, SSH servers, or databases.</li>
                  <li>No secure-web gateway, employee DNS filtering, or malware filter for corporate networks.</li>
                  <li>No session recording, browser SSH or RDP proxy as a catalog Zero Trust product, or DLP.</li>
                  <li>No third-party identity-directory connector is sold on this page.</li>
                  <li>No published audit percentage, device count, or Zero Trust SLA.</li>
                  <li>WAF policy inventory stores detect or block mode. It is not a live identity proxy.</li>
                  <li>An onion hostname appears only after staff record it. It is not a VPN replacement.</li>
                  <li>The operator proxy on this website is not a customer Zero Trust product.</li>
                  <li>A support ticket is a staff thread. It is not an access pipeline.</li>
                  <li>Retainers are staff hours. They do not open a Zero Trust desk.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>PCI-DSS compliant payment processing via Razorpay is the payments phrase used at checkout.</li>
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  WAF desk cap: at most {MAX_POLICY_ROWS} policy rows. Onion desk cap: at most{' '}
                  {MAX_OPEN_MAPPINGS} open mapping. Those figures are inventory limits, not Zero Trust
                  capacity.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
