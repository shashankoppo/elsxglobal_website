// email-starter and email-business come from the plan registry. create_email_account uses the stored panel username after setup.
import { HostingProductPage } from '@/components/hosting/hosting-product-page';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { getActivePlans } from '@/lib/platform/plan-registry';

export default function EmailHostingPage() {
  return (
    <HostingProductPage
      eyebrow="Business email"
      title="Professional email"
      highlight="on your domain"
      description="Give your team email addresses on your own domain, with IMAP/SMTP after credential delivery, spam filtering, and help setting up email authentication."
      plans={getActivePlans('email_hosting')}
      regions={listGaDeployRegions()}
      taxNote={CATALOG_TAX_CARD_NOTE}
      quoteHref="/contact/?intent=quote&product=email"
      benefits={[
        { title: 'Your own domain', body: 'Send and receive email from addresses that match your brand.' },
        { title: 'Access anywhere', body: 'Mailbox credentials are delivered in the portal. Connect your mail apps with IMAP and SMTP after setup.' },
        { title: 'Spam and virus filtering', body: 'Filtering helps keep unwanted mail out of your inbox.' },
        { title: 'Authentication guidance', body: 'We help you set up DKIM, SPF, and DMARC for your domain.' },
        { title: 'INR billing', body: 'One plan price, billed monthly or annually in INR plus GST for Indian buyers.' },
        { title: 'Local engineering support', body: 'Get help from our team through the portal, email, or phone.' },
      ]}
      steps={[
        { title: 'Choose a plan', body: 'Pick the number of mailboxes your team needs.' },
        { title: 'Add your domain', body: 'Enter the domain you want to use for email.' },
        { title: 'Pay securely', body: 'Complete payment through Razorpay.' },
        { title: 'Create mailboxes', body: 'Add mailboxes from the portal once your service is set up.' },
      ]}
      faqs={[
        { question: 'Is pricing per mailbox?', answer: 'No. Each plan has one plan price that covers the mailboxes listed.' },
        { question: 'When can I create mailboxes?', answer: 'Setup is staff-managed. Once your service is ready, you can create mailboxes in the portal.' },
        { question: 'Do I need a domain?', answer: 'Yes. You can use a domain you already own or register one with VaultHost.' },
        { question: 'Can I get more mailboxes?', answer: `Contact ${CONTACT.email.sales} for a larger team.` },
      ]}
      notes={['No unlimited mailboxes. Each plan includes the number shown.', 'Your domain DNS records need to point to your email service.']}
      links={[
        { href: '/portal/email/', label: 'Manage email' },
        { href: '/vaulthost/domains/', label: 'Domains' },
        { href: '/vaulthost/dns/', label: 'DNS hosting' },
        { href: '/vaulthost/kb/create-mailbox-after-credentials/', label: 'Mailbox guide' },
      ]}
    />
  );
}
