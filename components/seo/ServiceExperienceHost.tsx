'use client'

import { usePathname } from 'next/navigation'
import { ServiceExperience } from '@/components/seo/ServiceExperience'

const ALLOW = [
  /^\/vaulthost(\/|$)/,
  /^\/services(\/|$)/,
  /^\/industries(\/|$)/,
  /^\/locations(\/|$)/,
  /^\/digital-marketing$/,
  /^\/bpo-kpo$/,
  /^\/software$/,
  /^\/cloud$/,
  /^\/cybersecurity$/,
  /^\/ai-solutions$/,
  /^\/erp-crm$/,
  /^\/elsxtech$/,
  /^\/elsxbpo$/,
  /^\/elsxkpo$/,
  /^\/elsxconsultancy$/,
  /^\/website-development$/,
  /^\/start$/,
  /^\/why-vaulthost$/,
]

const SKIP = [/^\/vaulthost$/, /^\/vaulthost\/domains(\/|$)/, /^\/vaulthost\/checkout/, /^\/vaulthost\/signup/, /^\/vaulthost\/kb\//]

export function ServiceExperienceHost() {
  const pathname = usePathname() || '/'
  const path = pathname.replace(/\/+$/, '') || '/'
  if (SKIP.some((pattern) => pattern.test(path))) return null
  if (!ALLOW.some((pattern) => pattern.test(path))) return null
  return <ServiceExperience path={path} />
}
