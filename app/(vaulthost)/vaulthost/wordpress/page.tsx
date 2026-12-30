// wordpress-managed comes from the plan registry.
import { HostingProductPage } from '@/components/hosting/hosting-product-page';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { getActivePlans } from '@/lib/platform/plan-registry';

export default function WordPressHostingPage() {
  return (
    <HostingProductPage
      eyebrow="Managed WordPress"
      title="WordPress hosting,"
      highlight="managed for you"
      description="Focus on your content while our team handles your WordPress hosting setup and updates."
      plans={getActivePlans('wordpress')}
      regions={listGaDeployRegions()}
      taxNote={CATALOG_TAX_CARD_NOTE}
      quoteHref="/contact/?intent=quote&product=wordpress"
      benefits={[
        { title: 'Managed setup', body: 'Our team sets up your WordPress environment and helps you get started.' },
        { title: 'Updates handled', body: 'Update work is handled by our engineers.' },
        { title: 'Local engineering support', body: 'Reach our team through the portal, email, or phone.' },
        { title: 'Hosted in India', body: 'Choose an Indian location at checkout.' },
        { title: 'INR billing', body: 'Pay monthly or annually in INR plus GST for Indian buyers.' },
        { title: 'Staging on request', body: 'Ask our team for a staging environment to test changes.' },
      ]}
      steps={[
        { title: 'Choose your plan', body: 'Select monthly or annual billing.' },
        { title: 'Add your domain', body: 'Enter your domain and location at checkout.' },
        { title: 'Pay securely', body: 'Complete payment through Razorpay.' },
        { title: 'Launch your site', body: 'Our team installs WordPress on this managed plan. Portal → Deploy is for VPS, cloud VPS, and dedicated servers.' },
      ]}
      faqs={[
        { question: 'When will my site be ready?', answer: 'Setup is staff-managed. Your access details appear in the portal once setup is complete.' },
        { question: 'Who installs WordPress?', answer: 'Our team installs WordPress on this managed plan. You can use Portal → Deploy on a VPS, cloud VPS, or dedicated server once SSH credentials exist.' },
        { question: 'Are backups included?', answer: 'Daily backups are available as an add-on.' },
        { question: 'Can you help migrate my site?', answer: `Contact ${CONTACT.email.sales} to discuss your migration.` },
      ]}
      notes={['SSL certificates and domains are available separately.', 'Billing is monthly or annual.']}
      links={[
        { href: '/portal/deploy/', label: 'Deploy in portal' },
        { href: '/vaulthost/ssl/', label: 'SSL certificates' },
        { href: '/vaulthost/backup/', label: 'Backups' },
        { href: '/vaulthost/vps/', label: 'VPS hosting' },
        { href: '/vaulthost/kb/install-wordpress-after-credentials/', label: 'WordPress guide' },
      ]}
    />
  );
}
