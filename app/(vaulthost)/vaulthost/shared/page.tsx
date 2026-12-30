// Shared plans shared-starter, shared-business, shared-pro come from the plan registry; catalog label features are shown in customer wording.
import { HostingProductPage } from '@/components/hosting/hosting-product-page';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { getActivePlans } from '@/lib/platform/plan-registry';

export default function SharedHostingPage() {
  return (
    <HostingProductPage
      eyebrow="Web hosting"
      title="Web hosting that"
      highlight="grows with you"
      description="Launch your website on India-hosted servers with clear INR pricing and help from our engineering team."
      plans={getActivePlans('shared_hosting')}
      regions={listGaDeployRegions()}
      taxNote={CATALOG_TAX_CARD_NOTE}
      quoteHref="/contact/?intent=quote&product=shared"
      benefits={[
        { title: 'Easy to start', body: 'Choose a plan, connect your domain, and our team helps get your site online.' },
        { title: 'Clear INR pricing', body: 'Monthly or annual billing in INR plus GST for Indian buyers.' },
        { title: 'Local engineering support', body: 'Get help from our team through the portal, email, or phone.' },
        { title: 'Hosted in India', body: 'Pick an Indian location at checkout.' },
        { title: 'SSL for your site', body: 'Request an SSL certificate once your domain is connected.' },
        { title: 'Room to grow', body: 'Move to a VPS when your site needs more resources.' },
      ]}
      steps={[
        { title: 'Choose a plan', body: 'Select the storage and website allowance you need.' },
        { title: 'Add your domain', body: 'Enter your domain and preferred location at checkout.' },
        { title: 'Pay securely', body: 'Complete payment through Razorpay.' },
        { title: 'Go live', body: 'Access your hosting from the customer portal after setup.' },
      ]}
      faqs={[
        { question: 'When will my hosting be ready?', answer: 'Setup is staff-managed unless your service is assigned to automated provisioning. Access details appear in the portal after setup.' },
        { question: 'Is email included?', answer: 'Mailboxes are available through our separate email hosting plans.' },
        { question: 'Can I run WordPress?', answer: 'Shared hosting setup is staff-managed. One-click WordPress from Portal → Deploy is available on VPS, cloud VPS, and dedicated servers, or choose our Managed WordPress plan.' },
        { question: 'Are backups included?', answer: 'Daily backups are available as an add-on.' },
        { question: 'How do I contact support?', answer: `Open a ticket in the portal, email ${CONTACT.email.support}, or call ${CONTACT.phone.primary}.` },
      ]}
      notes={['Domains and email hosting are purchased separately.', 'Billing is monthly or annual.']}
      links={[
        { href: '/vaulthost/domains/', label: 'Domains' },
        { href: '/vaulthost/email/', label: 'Email hosting' },
        { href: '/vaulthost/ssl/', label: 'SSL certificates' },
        { href: '/vaulthost/wordpress/', label: 'Managed WordPress' },
        { href: '/vaulthost/vps/', label: 'VPS hosting' },
        { href: '/vaulthost/kb/open-shared-hosting-after-credentials/', label: 'Getting started guide' },
      ]}
    />
  );
}
