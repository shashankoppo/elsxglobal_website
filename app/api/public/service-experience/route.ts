import { NextResponse } from 'next/server'
import { collectPublicStatus } from '@/lib/health/status'
import { getServiceWorkflow } from '@/lib/seo/management-layers'
import { getServiceLanding } from '@/lib/seo/service-catalog'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const path = (url.searchParams.get('path') || '').trim()
  if (!path.startsWith('/') || path.includes('://') || path.length > 180) {
    return NextResponse.json({ error: 'Unknown service path.' }, { status: 400 })
  }

  const workflow = getServiceWorkflow(path)
  const landing = getServiceLanding(path)
  if (!workflow && !landing) {
    return NextResponse.json({ error: 'Unknown service path.' }, { status: 404 })
  }

  const { getOpenApiSpec } = await import('@/lib/openapi/spec')
  const status = await collectPublicStatus({ openapiOk: Boolean(getOpenApiSpec()?.openapi) })
  const fulfillment = status.components.find((item) => item.id === 'fulfillment')

  return NextResponse.json(
    {
      path: path.replace(/\/+$/, '') || '/',
      title: landing?.title ?? workflow?.path,
      workflow: workflow ?? null,
      live: {
        overall: status.overall,
        checkedAt: status.checkedAt,
        provenance: 'live',
        fulfillment: fulfillment?.detail ?? 'manual staff credential delivery',
        note: 'This probe covers the website control plane. It is not a customer-service uptime percentage.',
      },
    },
    { headers: { 'Cache-Control': 'public, max-age=15, stale-while-revalidate=60' } }
  )
}
