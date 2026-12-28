'use client'

import { useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, FileText, Mail, MonitorSmartphone } from 'lucide-react'
import { PageHeroV4 } from '@/components/ui/page-hero-v4'
import { PanelCard } from '@/components/ui/panel-card'
import { CONTACT } from '@/lib/contact'

const PROJECTS = [
  'Website development',
  'Web application',
  'Mobile application',
  'SaaS platform',
  'VaultHost email service',
  'VaultHost hosting',
  'Mixed software and hosting',
]

export default function StartProjectPage() {
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    name: '',
    email: '',
    company: '',
    projectType: PROJECTS[0],
    timeline: 'This quarter',
    budgetBand: 'Need a scoped quote',
    message: '',
  })

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/portal/contact/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          company: form.company,
          service: form.projectType,
          projectType: form.projectType,
          timeline: form.timeline,
          budgetBand: form.budgetBand,
          source: 'project_brief',
          message: form.message,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof body?.error === 'string' ? body.error : body?.error?.message || 'Could not submit the brief')
      }
      setSubmitted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the brief')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="v4-page">
      <PageHeroV4
        eyebrow="Project brief"
        eyebrowIcon="file-text"
        title={
          <>
            Start the software, website, or email work.{' '}
            <span className="text-signal">Staff scope the contract after the brief.</span>
          </>
        }
        description="This page stores a lead for ELSxTech delivery and VaultHost email or hosting. A submit is not a signed contract, a provisioned server, or a mailbox."
      />

      <section className="v4-section">
        <div className="max-w-6xl mx-auto px-4 grid gap-4 md:grid-cols-3">
          {[
            { icon: MonitorSmartphone, title: 'Software and websites', body: 'Websites, applications, and SaaS builds are scoped per engagement. Hosting, if needed, checks out from plan-registry SKUs.' },
            { icon: Mail, title: 'Email services', body: 'email-starter and email-business wait for credentials. Mailboxes are created on the portal desk after the adapter can write them.' },
            { icon: FileText, title: 'Quotes and references', body: 'Staff can send a sales quote after the brief. Solution briefs on /case-studies are the published references, not invented logos.' },
          ].map((item, index) => (
            <motion.div key={item.title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.08 }}>
              <PanelCard className="h-full p-6 space-y-3">
                <item.icon className="h-6 w-6 text-signal" />
                <h2 className="text-lg font-semibold">{item.title}</h2>
                <p className="text-sm text-text-secondary-v4">{item.body}</p>
              </PanelCard>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="v4-section-sm bg-ink-surface border-y border-hairline">
        <div className="max-w-3xl mx-auto px-4">
          {submitted ? (
            <div className="rounded-2xl border border-hairline p-8 space-y-3 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-signal" />
              <h2 className="text-2xl font-semibold">Brief stored</h2>
              <p className="text-sm text-text-secondary-v4">Staff review the lead. Watch {CONTACT.email.sales} if you also emailed sales.</p>
              <Link href="/case-studies/" className="inline-flex items-center gap-2 text-signal text-sm">Read solution briefs <ArrowRight className="h-4 w-4" /></Link>
            </div>
          ) : (
            <form onSubmit={submit} className="rounded-2xl border border-hairline bg-ink p-6 space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <input className="rounded-xl border border-hairline bg-ink-surface px-3 py-2 text-sm" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                <input className="rounded-xl border border-hairline bg-ink-surface px-3 py-2 text-sm" placeholder="Work email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                <input className="rounded-xl border border-hairline bg-ink-surface px-3 py-2 text-sm md:col-span-2" placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
                <select className="rounded-xl border border-hairline bg-ink-surface px-3 py-2 text-sm" value={form.projectType} onChange={(e) => setForm({ ...form, projectType: e.target.value })}>
                  {PROJECTS.map((item) => <option key={item}>{item}</option>)}
                </select>
                <select className="rounded-xl border border-hairline bg-ink-surface px-3 py-2 text-sm" value={form.timeline} onChange={(e) => setForm({ ...form, timeline: e.target.value })}>
                  <option>This month</option>
                  <option>This quarter</option>
                  <option>This year</option>
                  <option>Exploring</option>
                </select>
                <select className="rounded-xl border border-hairline bg-ink-surface px-3 py-2 text-sm md:col-span-2" value={form.budgetBand} onChange={(e) => setForm({ ...form, budgetBand: e.target.value })}>
                  <option>Need a scoped quote</option>
                  <option>Catalog hosting or email SKU first</option>
                  <option>Retainer hours after discovery</option>
                </select>
              </div>
              <textarea className="w-full min-h-[140px] rounded-xl border border-hairline bg-ink-surface px-3 py-2 text-sm" placeholder="What should the software, website, or mailbox setup do?" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required minLength={8} />
              {error ? <p className="text-sm text-red-400">{error}</p> : null}
              <button type="submit" disabled={busy} className="v4-btn-primary px-5 py-3 text-sm">{busy ? 'Sending…' : 'Send project brief'}</button>
            </form>
          )}
        </div>
      </section>
    </main>
  )
}
