'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Activity, ArrowRight, Layers, Lock, ShieldCheck, Workflow } from 'lucide-react'
import { AnimatedIcon } from '@/components/seo/AnimatedIcon'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import type { ServiceWorkflow } from '@/lib/seo/management-layers'

type LiveState = {
  overall: string
  checkedAt: string
  fulfillment: string
  note: string
}

type ExperiencePayload = {
  workflow: ServiceWorkflow | null
  live: LiveState
}

export function ServiceExperience({ path }: { path: string }) {
  const [payload, setPayload] = useState<ExperiencePayload | null>(null)
  const [activeStep, setActiveStep] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/public/service-experience?path=${encodeURIComponent(path)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error('Experience unavailable')
        return res.json()
      })
      .then((data: ExperiencePayload) => {
        if (!cancelled) setPayload(data)
      })
      .catch(() => {
        if (!cancelled) setError('Live workflow status is unavailable right now.')
      })
    return () => {
      cancelled = true
    }
  }, [path])

  const steps = useMemo(() => payload?.workflow?.layers ?? [], [payload])
  const liveLabel = payload?.live.overall ?? 'checking'

  return (
    <section className="border-t border-hairline bg-ink-surface" aria-labelledby="service-workflow-heading">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <ScrollReveal>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs uppercase tracking-[0.18em] text-signal">Workflow and management</p>
              <h2 id="service-workflow-heading" className="text-2xl sm:text-3xl font-semibold text-text-primary-v4">
                From this page to the desk that actually manages it
              </h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                One primary next step, then fulfillment, then the signed-in customer desk. Staff desks stay behind staff sign-in.
              </p>
            </div>
            <div className="inline-flex items-center gap-3 rounded-2xl border border-hairline bg-ink px-4 py-3">
              <AnimatedIcon icon={Activity} className="h-5 w-5 text-signal" label="Live control-plane probe" />
              <div>
                <p className="text-xs uppercase tracking-[0.14em] text-text-muted-v4">Control plane</p>
                <p className="text-sm font-medium text-text-primary-v4 capitalize">{liveLabel}</p>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {error ? <p className="text-sm text-text-secondary-v4">{error}</p> : null}

        {steps.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
            {steps.map((step, index) => (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveStep(index)}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  activeStep === index ? 'border-signal/50 bg-signal/10' : 'border-hairline bg-ink hover:border-signal/30'
                }`}
              >
                <span className="text-[11px] uppercase tracking-[0.16em] text-signal">Step {index + 1}</span>
                <p className="mt-2 text-sm font-semibold text-text-primary-v4">{step.label}</p>
              </button>
            ))}
          </div>
        ) : null}

        {steps[activeStep] ? (
          <div className="rounded-3xl border border-hairline bg-ink p-6 sm:p-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 text-signal">
                {steps[activeStep].signedIn ? <Lock className="h-4 w-4" /> : <Workflow className="h-4 w-4" />}
                <p className="text-sm font-medium">{steps[activeStep].label}</p>
              </div>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">{steps[activeStep].detail}</p>
              {payload?.live.fulfillment ? (
                <p className="text-xs text-text-muted-v4">Fulfillment now: {payload.live.fulfillment}</p>
              ) : null}
            </div>
            <Link
              href={steps[activeStep].href}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-signal px-5 py-3 text-sm font-semibold text-black"
            >
              Open this step
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : null}

        {payload?.workflow?.backend?.length ? (
          <div className="grid gap-4 md:grid-cols-3">
            {payload.workflow.backend.map((item) => (
              <article key={item} className="rounded-2xl border border-hairline p-5 space-y-3">
                <ShieldCheck className="h-5 w-5 text-signal" />
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item}</p>
              </article>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-3 text-sm">
          <span className="inline-flex items-center gap-2 rounded-full border border-hairline px-3 py-1.5 text-text-secondary-v4">
            <Layers className="h-4 w-4 text-signal" />
            Public landing, checkout, portal, staff, support
          </span>
          {payload?.live.note ? <span className="text-text-muted-v4">{payload.live.note}</span> : null}
        </div>
      </div>
    </section>
  )
}
