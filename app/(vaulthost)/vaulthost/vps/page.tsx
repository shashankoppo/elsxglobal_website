// VPS plans (vps-nano and up) come from the plan registry. Firewall controls stay off while firewallLive is false.
import { HostingProductPage } from '@/components/hosting/hosting-product-page';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { getActivePlans } from '@/lib/platform/plan-registry';

export default function VpsHostingPage() {
  const plans = getActivePlans('vps');
  const uptime = getClaim('uptime_sla');
  return (
    <HostingProductPage
      eyebrow="VPS hosting"
      title="VPS hosting built for"
      highlight="your applications"
      description="Virtual private servers with NVMe storage, INR billing, and local engineering support. Choose your size, operating system, and location at checkout."
      plans={plans}
      regions={listGaDeployRegions()}
      taxNote={CATALOG_TAX_CARD_NOTE}
      quoteHref="/contact/?intent=quote&product=vps"
      benefits={[
        { title: 'Resources you choose', body: 'Pick the vCPU, RAM, NVMe storage, and bandwidth that fit your workload.' },
        { title: 'Simple INR billing', body: 'Pay monthly or annually in INR plus GST for Indian buyers. Add your GSTIN at checkout for business invoices.' },
        { title: 'Local engineering support', body: 'Reach our engineers from the customer portal, by email, or by phone.' },
        { title: 'Hosted in India', body: 'Choose an Indian location at checkout for data sovereignty and proximity to your users.' },
        { title: 'Your operating system', body: 'Select Ubuntu, Debian, AlmaLinux, or Windows Server and add an SSH key during checkout.' },
        { title: 'Manage from one portal', body: 'View your server details, credentials, and console access once your service is set up.' },
      ]}
      steps={[
        { title: 'Pick a plan', body: 'Choose a VPS size and monthly or annual billing.' },
        { title: 'Configure', body: 'Set your hostname, operating system, location, and optional SSH key.' },
        { title: 'Pay securely', body: 'Complete payment through Razorpay.' },
        { title: 'Get access', body: 'Your login details appear in the customer portal after setup.' },
      ]}
      options={{ title: 'Operating systems', items: ['Ubuntu 22.04 LTS', 'Ubuntu 24.04 LTS', 'Debian 12', 'AlmaLinux 9', 'Windows Server 2022'] }}
      faqs={[
        { question: 'Which VPS plans are available?', answer: `You can choose ${plans.map((plan) => plan.name).join(', ')}.` },
        { question: 'When will my VPS be ready?', answer: 'Setup is staff-managed unless your service is assigned to automated provisioning. Your credentials appear in the portal once setup is complete.' },
        { question: 'Is a static IPv4 address included?', answer: 'A static IPv4 address is available as an add-on. Your address appears in the portal once it is assigned.' },
        { question: 'Are backups included?', answer: 'Daily backups are available as a separate add-on.' },
        ...(uptime ? [{ question: 'What uptime do you target?', answer: `Our platform uptime target is ${renderClaimValue('uptime_sla')}.` }] : []),
        { question: 'Can I get a custom configuration?', answer: `Yes. Contact ${CONTACT.email.sales} or call ${CONTACT.phone.primary} for a custom size or location.` },
      ]}
      notes={[
        'Billing is monthly or annual.',
        'Console and power controls are available when they are enabled for your server.',
        'Firewall changes and OS reinstalls are handled through support.',
        'Locations outside India are available by quote.',
      ]}
      links={[
        { href: '/vaulthost/addons/dedicated-ip/', label: 'Static IPv4' },
        { href: '/vaulthost/backup/', label: 'Backups' },
        { href: '/vaulthost/dedicated/', label: 'Dedicated servers' },
        { href: '/vaulthost/compare/', label: 'Compare plans' },
        { href: '/vaulthost/kb/', label: 'Documentation' },
      ]}
    />
  );
}
