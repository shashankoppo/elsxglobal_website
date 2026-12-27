'use client';

import { motion, AnimatePresence, useSpring, useTransform, useScroll } from 'framer-motion';
import { useState, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight,
  Cpu, GitBranch, BarChart3, Briefcase,
  Shield, Globe, Zap, Lock, Activity,
  CheckCircle2,
} from 'lucide-react';
import { getClaim } from '@/lib/claims';

const EASE = [0.22, 1, 0.36, 1] as const;
const HERO_CLIENTS = getClaim('clients');
const HERO_UPTIME = getClaim('uptime_sla');
const HERO_ENTERPRISE = getClaim('enterprise_clients');

type Sector = 'bfsi' | 'healthcare' | 'manufacturing' | 'ecommerce' | 'govtech';

const SECTORS: Record<Sector, {
  label: string; stat: string; statSub: string;
  kpi1: string; kpi1l: string; kpi2: string; kpi2l: string;
  compliance: string;
}> = {
  bfsi:          { label: 'BFSI & Banking',      stat: String(HERO_ENTERPRISE?.value ?? 'registry'), statSub: 'Enterprise projects delivered',  kpi1: 'Scoped',   kpi1l: 'Fraud review',  kpi2: String(HERO_UPTIME?.value ?? 'registry'), kpi2l: 'Uptime target',       compliance: 'PCI-DSS compliant payment processing via Razorpay · RBI Cyber Framework · ISO 27001-aligned' },
  healthcare:    { label: 'Healthcare & Pharma',  stat: 'ABDM',      statSub: 'India health stack',      kpi1: 'Scoped', kpi1l: 'Audit trail', kpi2: 'BAA', kpi2l: 'Per engagement', compliance: 'HIPAA/ABDM patterns · ISO 27001-aligned' },
  manufacturing: { label: 'Manufacturing & IoT',  stat: 'OT/IT',     statSub: 'Plant integrations',      kpi1: 'Scoped', kpi1l: 'Change control', kpi2: 'Staff', kpi2l: 'Restore path', compliance: 'ISO 27001-aligned · IEC 62443 patterns' },
  ecommerce:     { label: 'Retail & E-Commerce',  stat: 'INR',       statSub: 'Checkout billing',        kpi1: 'GST',    kpi1l: 'Buyer country tax', kpi2: 'Portal', kpi2l: 'Order desk', compliance: 'PCI-DSS via Razorpay · ISO 27001-aligned' },
  govtech:       { label: 'Government & PSU',     stat: 'India',     statSub: 'Data residency path',     kpi1: 'Quote',  kpi1l: 'Engagement', kpi2: 'Local', kpi2l: 'Engineering', compliance: 'ISO 27001-aligned · India delivery' },
};

const DIVISIONS = [
  { icon: Cpu,       name: 'ELSxTech',        color: 'text-sky-400',     stat: `${getClaim('deployments')?.value ?? '100+'} deployments` },
  { icon: GitBranch, name: 'ELSxBPO',         color: 'text-violet-400',  stat: 'Ops desk per engagement' },
  { icon: BarChart3, name: 'ELSxKPO',         color: 'text-emerald-400', stat: 'Forecasting per engagement' },
  { icon: Briefcase, name: 'ELSxConsultancy', color: 'text-amber-400',   stat: `${getClaim('enterprise_clients')?.value ?? '340+'} projects` },
];

const TRUST = [
  { icon: Shield,       label: 'ISO 27001-aligned' },
  { icon: CheckCircle2, label: 'PCI-DSS via Razorpay' },
  { icon: Globe,        label: `${getClaim('countries')?.value ?? '40+'} Countries` },
  { icon: Zap,          label: `${getClaim('uptime_sla')?.value ?? '99.9%'} SLA target` },
  { icon: Lock,         label: 'TLS on the public site' },
  { icon: Activity,     label: 'India GA checkout cities' },
];

export function ElsxHero() {
  const [sector, setSector] = useState<Sector>('bfsi');
  const data = SECTORS[sector];
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollY } = useScroll();
  const rawY = useTransform(scrollY, [0, 600], [0, -40]);
  const bgY = useSpring(rawY, { stiffness: 60, damping: 20 });

  return (
    <section ref={sectionRef} className="relative overflow-x-hidden pt-8 sm:pt-12 lg:pt-16 pb-0">

      {/* Background depth layer */}
      <motion.div style={{ y: bgY }} className="pointer-events-none absolute inset-0 z-0" aria-hidden>
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 100% 70% at 50% -10%, hsl(var(--v4-signal)/0.06) 0%, transparent 65%)' }} />
        <div className="absolute inset-0 hidden dark:block opacity-30"
          style={{
            backgroundImage: 'linear-gradient(hsl(var(--v4-hairline)/0.5) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--v4-hairline)/0.5) 1px, transparent 1px)',
            backgroundSize: '72px 72px',
            maskImage: 'radial-gradient(ellipse 80% 60% at 50% 0%, black 20%, transparent 80%)',
          }}
        />
      </motion.div>

      {/* ── Main content ─────────────────────────────── */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Eyebrow */}
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-6 sm:mb-10"
        >
          <div className="flex items-center gap-2">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-signal opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-signal" />
            </span>
            <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-text-muted-v4">
              Live · {HERO_ENTERPRISE?.value ?? 'registry'} enterprise projects
            </span>
          </div>
          <span className="hidden sm:block w-px h-3 bg-hairline" />
          <span className="text-[11px] text-text-muted-v4 hidden sm:block">
            Founded in India · Published offices in the locations registry
          </span>
        </motion.div>

        {/* Two-column grid — single col on mobile */}
        <div className="grid lg:grid-cols-[1fr_400px] xl:grid-cols-[1fr_460px] gap-10 xl:gap-20 items-start">

          {/* LEFT */}
          <div className="min-w-0">

            {/* H1 — fluid clamp, never overflows */}
            <motion.h1
              initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.06 }}
              className="font-bold tracking-[-0.04em] leading-[1.1] text-text-primary-v4 mb-4 sm:mb-5"
              style={{ fontSize: 'clamp(1.7rem, 6vw, 5rem)' }}
            >
              Enterprise transformation
              <br />
              <span className="text-text-secondary-v4 font-semibold">at the highest standard.</span>
            </motion.h1>

            {/* Description — always wraps, never overflows */}
            <motion.p
              initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: EASE, delay: 0.14 }}
              className="text-sm sm:text-base text-text-secondary-v4 leading-[1.75] mb-7 sm:mb-8"
            >
              ELSxGlobal delivers integrated technology, intelligence, and infrastructure
              through four world-class divisions — built for institutions that cannot
              afford to compromise on precision or scale.
            </motion.p>

            {/* CTAs — stack on mobile */}
            <motion.div
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.22 }}
              className="flex flex-col sm:flex-row gap-3 mb-10 sm:mb-12"
            >
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-btn text-sm font-semibold v4-btn-primary w-full sm:w-auto"
              >
                Schedule Executive Briefing
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
              <Link
                href="/services"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-btn text-sm font-semibold v4-btn-secondary group w-full sm:w-auto"
              >
                View All Services
                <ArrowUpRight className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </Link>
            </motion.div>

            {/* Sector selector */}
            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.30 }}
              className="border-t border-hairline pt-6 sm:pt-8"
            >
              <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-text-muted-v4 mb-3">
                Performance by sector
              </p>

              {/* Pills — horizontally scrollable on mobile */}
              <div className="flex overflow-x-auto gap-2 mb-6 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              >
                {(Object.keys(SECTORS) as Sector[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSector(key)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 ${
                      sector === key
                        ? 'bg-text-primary-v4 border-text-primary-v4 text-ink'
                        : 'border-hairline text-text-muted-v4 bg-transparent hover:border-hairline-2 hover:text-text-secondary-v4'
                    }`}
                  >
                    {SECTORS[key].label}
                  </button>
                ))}
              </div>

              {/* Stat readout */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={sector}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                >
                  <div className="flex flex-col sm:flex-row gap-5 sm:gap-8 items-start">
                    {/* Big stat */}
                    <div className="shrink-0">
                      <p className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-[-0.04em] leading-none text-text-primary-v4">
                        {data.stat}
                      </p>
                      <p className="text-xs text-text-muted-v4 mt-1.5 leading-snug max-w-[20ch]">
                        {data.statSub}
                      </p>
                    </div>

                    {/* KPIs */}
                    <div className="border-t sm:border-t-0 sm:border-l border-hairline pt-4 sm:pt-0 sm:pl-8 flex flex-col gap-3 min-w-0">
                      <div className="flex gap-6">
                        <div>
                          <p className="text-base font-bold text-text-primary-v4">{data.kpi1}</p>
                          <p className="text-[11px] text-text-muted-v4">{data.kpi1l}</p>
                        </div>
                        <div>
                          <p className="text-base font-bold text-text-primary-v4">{data.kpi2}</p>
                          <p className="text-[11px] text-text-muted-v4">{data.kpi2l}</p>
                        </div>
                      </div>
                      <p className="text-[11px] text-text-muted-v4 leading-relaxed border-t border-hairline pt-3 break-words">
                        {data.compliance}
                      </p>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </div>

          {/* RIGHT — only on lg+ */}
          <motion.div
            initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.75, ease: EASE, delay: 0.18 }}
            className="hidden lg:block"
          >
            <div className="rounded-2xl border border-hairline bg-ink-surface overflow-hidden">
              <div className="px-6 py-4 border-b border-hairline flex items-center justify-between">
                <span className="text-xs font-semibold text-text-primary-v4 tracking-wide">Platform Overview</span>
                <div className="flex items-center gap-1.5">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-signal opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-signal" />
                  </span>
                  <span className="text-[10px] font-semibold text-signal tracking-widest uppercase">Live</span>
                </div>
              </div>

              <div className="divide-y divide-hairline">
                {DIVISIONS.map((d, i) => (
                  <motion.div
                    key={d.name}
                    initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, ease: EASE, delay: 0.3 + i * 0.07 }}
                    className="flex items-center justify-between px-6 py-4 hover:bg-ink-surface-2 transition-colors group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-ink">
                        <d.icon className={`h-3.5 w-3.5 ${d.color}`} />
                      </div>
                      <span className="text-sm font-semibold text-text-primary-v4">{d.name}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-text-muted-v4 group-hover:text-text-secondary-v4 transition-colors">
                      {d.stat}
                    </span>
                  </motion.div>
                ))}
              </div>

              <div className="border-t border-hairline grid grid-cols-2 divide-x divide-hairline">
                {[
                  { v: HERO_CLIENTS?.value ?? '—', l: HERO_CLIENTS?.label ?? 'Active Clients' },
                  { v: HERO_UPTIME?.value ?? 'registry', l: HERO_UPTIME?.label ?? 'Platform Uptime SLA' },
                ].map((m) => (
                  <div key={m.l} className="px-6 py-4">
                    <p className="text-lg font-bold text-text-primary-v4 tracking-tight">{m.v}</p>
                    <p className="text-[11px] text-text-muted-v4 mt-0.5">{m.l}</p>
                  </div>
                ))}
              </div>

              <div className="border-t border-hairline px-6 py-4">
                <Link href="/vaulthost" className="flex items-center justify-between text-xs font-semibold text-text-secondary-v4 hover:text-text-primary-v4 transition-colors group">
                  <span>Explore VaultHost Infrastructure</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.55 }}
              className="mt-4 flex items-center gap-3 px-1"
            >
              <div className="flex -space-x-2">
                {['#14ffca', '#60a5fa', '#a78bfa', '#f59e0b', '#34d399'].map((c, i) => (
                  <div key={i} className="w-7 h-7 rounded-full border-2 border-ink-surface flex items-center justify-center text-[10px] font-bold"
                    style={{ background: `${c}20`, color: c }}>
                    {String.fromCharCode(65 + i)}
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-text-muted-v4">
                <span className="font-semibold text-text-secondary-v4">{HERO_CLIENTS?.value ?? 'registry'} active clients</span> across {HERO_ENTERPRISE?.value ?? 'registry'} enterprise projects
              </p>
            </motion.div>
          </motion.div>
        </div>
      </div>

      {/* ── Trust strip ─────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.44 }}
        className="relative z-10 mt-10 sm:mt-14 border-t border-hairline overflow-hidden"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-3 sm:grid-cols-3 lg:grid-cols-6">
            {TRUST.map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-center justify-center gap-1.5 sm:gap-2 px-2 py-3 sm:px-4 sm:py-4 border-r border-hairline last:border-r-0 [&:nth-child(3)]:border-r-0 sm:[&:nth-child(3)]:border-r lg:[&:nth-child(3)]:border-r"
              >
                <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-text-muted-v4" />
                <span className="text-[9px] sm:text-[10px] lg:text-[11px] font-semibold text-text-muted-v4 whitespace-nowrap tracking-wide">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

    </section>
  );
}
