import Link from 'next/link';
import { ArrowRight, ChevronRight, Plus, type LucideIcon } from 'lucide-react';
import { CONTACT } from '@/lib/contact';

export type VhLink = { href: string; label: string };
export type VhItem = { title: string; body: string };

export function VhSection({
  id,
  band = false,
  className = '',
  children,
}: {
  id?: string;
  band?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`scroll-mt-28 ${band ? 'vh-band' : ''} ${className}`}>
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">{children}</div>
    </section>
  );
}

export function VhHeading({
  eyebrow,
  title,
  body,
  center = false,
  action,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  body?: React.ReactNode;
  center?: boolean;
  action?: VhLink;
}) {
  return (
    <div className={`mb-10 sm:mb-12 ${center ? 'mx-auto max-w-3xl text-center' : 'flex flex-col gap-5 md:flex-row md:items-end md:justify-between'}`}>
      <div className={center ? '' : 'max-w-2xl'}>
        {eyebrow ? <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-signal">{eyebrow}</p> : null}
        <h2 className="v4-display text-3xl leading-tight text-text-primary-v4 sm:text-4xl lg:text-[2.75rem]">{title}</h2>
        {body ? <p className="mt-4 text-base leading-relaxed text-text-secondary-v4 sm:text-lg">{body}</p> : null}
      </div>
      {action ? (
        <Link href={action.href} className="group inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-signal">
          {action.label} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

export function VhHero({
  crumbs,
  eyebrow,
  icon: Icon,
  title,
  description,
  actions,
  aside,
  children,
}: {
  crumbs?: VhLink[];
  eyebrow: string;
  icon?: LucideIcon;
  title: React.ReactNode;
  description: React.ReactNode;
  actions?: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="vh-hero">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pb-20 lg:px-8 lg:pb-24">
        {crumbs?.length ? (
          <nav aria-label="Breadcrumb" className="mb-10 flex flex-wrap items-center gap-1.5 text-xs text-text-muted-v4">
            {crumbs.map((crumb, index) => (
              <span key={crumb.href} className="inline-flex items-center gap-1.5">
                {index > 0 ? <ChevronRight className="h-3 w-3" aria-hidden /> : null}
                <Link href={crumb.href} className="hover:text-text-primary-v4" aria-current={index === crumbs.length - 1 ? 'page' : undefined}>{crumb.label}</Link>
              </span>
            ))}
          </nav>
        ) : <div className="h-8" />}
        <div className={aside ? 'grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]' : 'mx-auto max-w-4xl text-center'}>
          <div>
            <span className="vh-eyebrow">{Icon ? <Icon className="h-3.5 w-3.5" aria-hidden /> : null}{eyebrow}</span>
            <h1 className="v4-display mt-6 text-4xl leading-[1.05] text-text-primary-v4 sm:text-5xl lg:text-6xl">{title}</h1>
            <p className={`mt-6 max-w-2xl text-lg leading-relaxed text-text-secondary-v4 ${aside ? '' : 'mx-auto'}`}>{description}</p>
            {actions ? <div className={`mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap ${aside ? '' : 'justify-center'}`}>{actions}</div> : null}
            {children}
          </div>
          {aside ? <div className="min-w-0">{aside}</div> : null}
        </div>
      </div>
    </section>
  );
}

export function VhButton({ href, children, secondary = false }: { href: string; children: React.ReactNode; secondary?: boolean }) {
  const className = `${secondary ? 'v4-btn-secondary' : 'v4-btn-primary'} inline-flex items-center justify-center gap-2 px-6 py-3 text-sm`;
  const content = <>{children}{secondary ? null : <ArrowRight className="h-4 w-4" aria-hidden />}</>;
  return href.startsWith('#') ? <a href={href} className={className}>{content}</a> : <Link href={href} className={className}>{content}</Link>;
}

export function VhSubnav({ label, links, cta }: { label: string; links: VhLink[]; cta?: VhLink }) {
  return (
    <nav aria-label={label} className="vh-subnav">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <span className="hidden shrink-0 text-sm font-semibold text-text-primary-v4 lg:block">{label}</span>
        <div className="flex min-w-0 flex-1 overflow-x-auto">
          {links.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
        </div>
        {cta ? <Link href={cta.href} className="v4-btn-primary hidden shrink-0 !px-4 !py-2 !text-white sm:inline-flex">{cta.label}</Link> : null}
      </div>
    </nav>
  );
}

export function VhStats({ stats }: { stats: Array<{ value: string; label: string }> }) {
  return (
    <div className="border-b border-hairline bg-ink-surface">
      <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-px px-4 sm:px-6 lg:grid-cols-4 lg:px-8">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse px-3 py-8 text-center lg:border-r lg:border-hairline lg:last:border-r-0">
            <dt className="mt-1 text-xs text-text-muted-v4 sm:text-sm">{stat.label}</dt>
            <dd className="v4-display vh-gradient-text text-3xl sm:text-4xl">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function VhFeature({ icon: Icon, title, body, href, footer }: { icon: LucideIcon; title: string; body: React.ReactNode; href?: string; footer?: React.ReactNode }) {
  const inner = (
    <>
      <span className="vh-icon"><Icon className="h-5 w-5" aria-hidden /></span>
      <h3 className="mt-5 text-lg font-semibold text-text-primary-v4">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-text-secondary-v4">{body}</p>
      {footer ? <div className="mt-5">{footer}</div> : null}
    </>
  );
  const className = 'vh-card vh-card-hover flex h-full flex-col p-6';
  return href ? <Link href={href} className={className}>{inner}</Link> : <article className={className}>{inner}</article>;
}

export function VhSteps({ steps }: { steps: VhItem[] }) {
  return (
    <ol className="relative grid gap-5 md:grid-cols-2 lg:grid-cols-4">
      <span aria-hidden className="absolute left-[12%] right-[12%] top-11 hidden h-px bg-gradient-to-r from-signal/60 via-violet-400/60 to-teal-400/60 lg:block" />
      {steps.map((step, index) => (
        <li key={step.title} className="vh-card relative p-6">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500 font-mono text-sm font-bold text-white shadow-lg shadow-sky-500/30">
            {String(index + 1).padStart(2, '0')}
          </span>
          <h3 className="mt-5 font-semibold text-text-primary-v4">{step.title.replace(/^\d+\.\s*/, '')}</h3>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function VhFaq({ faqs, id = 'faq', children }: { faqs: Array<{ question: string; answer: string }>; id?: string; children?: React.ReactNode }) {
  return (
    <VhSection id={id}>
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.4fr]">
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-signal">FAQ</p>
          <h2 className="v4-display text-3xl text-text-primary-v4 sm:text-4xl">Frequently asked questions</h2>
          <p className="mt-4 text-text-secondary-v4">Can&apos;t find an answer? Our team is at {CONTACT.email.support} or {CONTACT.phone.primary}.</p>
          <Link href="/vaulthost/kb/" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-signal">Browse documentation <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          {children}
        </div>
        <div className="space-y-3">
          {faqs.map((faq, index) => (
            <details key={faq.question} open={index === 0} className="vh-card group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-medium text-text-primary-v4">
                {faq.question}
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-signal/10 text-signal transition-transform group-open:rotate-45"><Plus className="h-4 w-4" aria-hidden /></span>
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-text-secondary-v4">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </VhSection>
  );
}

export function VhCta({ title, body, primary, secondary, children }: { title: string; body: React.ReactNode; primary: VhLink; secondary?: VhLink; children?: React.ReactNode }) {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8">
      <div className="vh-cta px-6 py-12 text-center sm:px-12 sm:py-16">
        <h2 className="v4-display mx-auto max-w-2xl text-3xl sm:text-5xl">{title}</h2>
        <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-white/80">{body}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <VhButton href={primary.href}>{primary.label}</VhButton>
          {secondary ? <VhButton href={secondary.href} secondary>{secondary.label}</VhButton> : null}
        </div>
        {children}
      </div>
    </section>
  );
}

export function VhConsole({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`vh-console ${className}`}>
      <div className="vh-console-bar"><i /><i /><i /><span className="ml-2 truncate font-mono">{title}</span></div>
      {children}
    </div>
  );
}
