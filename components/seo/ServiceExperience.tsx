'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Activity, ArrowRight, LayoutDashboard, LifeBuoy } from 'lucide-react'
import type { ServiceWorkflow } from '@/lib/seo/management-layers'
import { cachedPublicJson } from '@/lib/http/publicCache'

type ExperiencePayload = {
  workflow: ServiceWorkflow | null
  live: { overall: string; checkedAt: string; fulfillment: string; note: string }
}

export function ServiceExperience({ path }: { path: string }) {
  const [payload, setPayload] = useState<ExperiencePayload | null>(null)

  useEffect(() => {
    let cancelled = false
    cachedPublicJson<ExperiencePayload>(`/api/public/service-experience/?path=${encodeURIComponent(path)}`)
      .then((data: ExperiencePayload | null) => {
        if (!cancelled) setPayload(data)
      })
      .catch(() => {
        if (!cancelled) setPayload(null)
      })
    return () => {
      cancelled = true
    }
  }, [path])

  const workflow = payload?.workflow
  if (!workflow) return null

  return (
    <section className="border-t border-hairline bg-ink-surface" aria-label="Next steps">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <Link href="/vaulthost/status/" className="inline-flex items-center gap-2 text-sm text-text-secondary-v4 hover:text-text-primary-v4">
          <Activity className="h-4 w-4 text-signal" aria-hidden />
          Platform status: <span className="capitalize text-text-primary-v4">{payload.live.overall}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link href={workflow.customerHref} className="v4-btn-secondary inline-flex items-center gap-2 px-4 py-2">
            <LayoutDashboard className="h-4 w-4" aria-hidden /> Manage in portal
          </Link>
          <Link href={workflow.supportHref} className="v4-btn-secondary inline-flex items-center gap-2 px-4 py-2">
            <LifeBuoy className="h-4 w-4" aria-hidden /> Get support
          </Link>
          <Link href={workflow.buyHref} className="v4-btn-primary inline-flex items-center gap-2 px-4 py-2">
            Get started <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  )
}
