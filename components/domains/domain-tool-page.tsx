import { DomainNav } from '@/components/domains/domain-nav';
import { CONTACT } from '@/lib/contact';

export function DomainToolPage({
  active,
  eyebrow,
  title,
  description,
  faqs,
  wide = false,
  children,
}: {
  active: 'search' | 'pricing' | 'transfer' | 'whois';
  wide?: boolean;
  eyebrow: string;
  title: string;
  description: string;
  faqs?: Array<{ question: string; answer: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <DomainNav active={active} />
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-80 max-w-3xl rounded-full bg-signal/15 blur-3xl" />
        <div className={`relative ${wide ? 'max-w-7xl' : 'max-w-4xl'} mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16`}>
          <div className="text-center">
            <p className="text-sm font-medium text-signal">{eyebrow}</p>
            <h1 className="mt-3 v4-display text-4xl sm:text-5xl text-text-primary-v4 leading-[1.1]">{title}</h1>
            <p className="mt-4 text-base sm:text-lg text-text-secondary-v4 max-w-2xl mx-auto">{description}</p>
          </div>
          <div className="mt-8">{children}</div>
        </div>
      </section>
      {faqs?.length ? (
        <section className="border-t border-hairline bg-ink-surface">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <h2 className="v4-display text-2xl sm:text-3xl text-text-primary-v4">Frequently asked questions</h2>
            <div className="mt-6 divide-y divide-hairline border-y border-hairline">
              {faqs.map((faq) => (
                <details key={faq.question} className="group py-4">
                  <summary className="cursor-pointer list-none flex justify-between gap-4 font-medium text-text-primary-v4">
                    {faq.question}
                    <span className="text-signal group-open:rotate-45 transition-transform" aria-hidden>+</span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">{faq.answer}</p>
                </details>
              ))}
            </div>
            <p className="mt-8 text-sm text-text-secondary-v4">Need help? {CONTACT.email.support} · {CONTACT.phone.primary}</p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
