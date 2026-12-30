// dedicated-metal comes from the plan registry.
import { HostingProductPage } from '@/components/hosting/hosting-product-page';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { getActivePlans } from '@/lib/platform/plan-registry';

export default function DedicatedHostingPage() {
  return (
    <HostingProductPage
      eyebrow="Dedicated servers"
      title="Dedicated bare-metal"
      highlight="servers in India"
      description="A physical server reserved for your workloads, with remote console access and local engineering support."
      plans={getActivePlans('dedicated')}
      regions={listGaDeployRegions()}
      taxNote={CATALOG_TAX_CARD_NOTE}
      quoteHref="/contact/?intent=quote&product=dedicated-metal"
      benefits={[
        { title: 'Single-tenant hardware', body: 'Your workloads run on a physical server dedicated to you.' },
        { title: 'Remote console', body: 'Staff deliver console or IPMI access details after the server is assigned. A self-serve IPMI control is not in the portal.' },
        { title: 'Custom configuration', body: 'Work with our team on RAM and storage requirements.' },
        { title: 'Hosted in India', body: 'Choose an Indian location for data sovereignty.' },
        { title: 'INR billing', body: 'Monthly or annual billing in INR plus GST for Indian buyers.' },
        { title: 'Local engineering support', body: 'Talk directly with the engineers who manage your server.' },
      ]}
      steps={[
        { title: 'Choose your plan', body: 'Order online or request a custom quote.' },
        { title: 'Configure', body: 'Select your operating system and location.' },
        { title: 'Pay securely', body: 'Complete payment through Razorpay.' },
        { title: 'Get access', body: 'Your server details appear in the portal after setup.' },
      ]}
      faqs={[
        { question: 'When will my server be ready?', answer: 'Setup is staff-managed. Our team confirms your configuration and delivers access details in the portal.' },
        { question: 'Can I customize hardware?', answer: `Yes. Contact ${CONTACT.email.sales} or call ${CONTACT.phone.primary} to discuss your requirements.` },
        { question: 'What network speed is included?', answer: 'Your network uplink is confirmed with you during setup.' },
      ]}
      notes={['Hardware configuration is confirmed during setup.', 'Locations outside India are available by quote.']}
      links={[
        { href: '/vaulthost/vps/', label: 'VPS hosting' },
        { href: '/vaulthost/addons/dedicated-ip/', label: 'Static IPv4' },
        { href: '/vaulthost/backup/', label: 'Backups' },
        { href: '/vaulthost/compare/', label: 'Compare plans' },
      ]}
    />
  );
}
