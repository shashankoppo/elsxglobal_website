'use client';

import { useState } from 'react';
import { Cpu, Database, HardDrive, ArrowRight, Activity } from 'lucide-react';
import Link from 'next/link';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { calculateCustomComputeMonthly } from '@/lib/billing/pricingMath';

export function CloudCalculator() {
  const [vcpu, setVcpu] = useState(4);
  const [ram, setRam] = useState(8);
  const [storage, setStorage] = useState(100);

  const monthly = calculateCustomComputeMonthly(vcpu, ram, storage);

  return (
    <div className="liquid-glass-card rounded-3xl p-6 md:p-8 mb-16 relative overflow-hidden">
      <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-signal/10 border border-signal/20 mb-3">
          <span className="text-xs font-semibold text-signal uppercase tracking-wider">
            Custom compute checkout path · INR estimate
          </span>
        </div>
        <h2 className="text-2xl font-bold mb-2 flex items-center justify-center gap-2">
          <Activity className="h-6 w-6 text-primary" />
          Custom compute estimator
        </h2>
        <p className="text-muted-foreground text-sm max-w-xl mx-auto">
          This estimator prices a custom vCPU, RAM, and storage request with the published monthly
          formula: ₹1,488 per vCPU, ₹211 per GB RAM, and ₹6.70 per GB storage. {CATALOG_TAX_CARD_NOTE}.
          Named hardware is a sales quote. Catalog VPS sizes stay on the VPS family tab.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-3">
            <div className="flex justify-between items-end">
              <label className="text-sm font-medium flex items-center gap-2">
                <Cpu className="h-4 w-4 text-primary" /> Compute (vCPU)
              </label>
              <span className="text-xl font-bold font-mono">
                {vcpu} <span className="text-sm text-muted-foreground font-sans font-normal">vCPU</span>
              </span>
            </div>
            <input
              type="range"
              min="1"
              max="64"
              step="1"
              value={vcpu}
              onChange={(e) => setVcpu(Number(e.target.value))}
              className="w-full h-2 bg-ink-surface-2 rounded-lg appearance-none cursor-pointer accent-primary"
            />
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-end">
              <label className="text-sm font-medium flex items-center gap-2">
                <Database className="h-4 w-4 text-primary" /> Memory (RAM)
              </label>
              <span className="text-xl font-bold font-mono">
                {ram} <span className="text-sm text-muted-foreground font-sans font-normal">GB</span>
              </span>
            </div>
            <input
              type="range"
              min="1"
              max="256"
              step="1"
              value={ram}
              onChange={(e) => setRam(Number(e.target.value))}
              className="w-full h-2 bg-ink-surface-2 rounded-lg appearance-none cursor-pointer accent-primary"
            />
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-end">
              <label className="text-sm font-medium flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-primary" /> Storage
              </label>
              <span className="text-xl font-bold font-mono">
                {storage} <span className="text-sm text-muted-foreground font-sans font-normal">GB</span>
              </span>
            </div>
            <input
              type="range"
              min="20"
              max="2000"
              step="10"
              value={storage}
              onChange={(e) => setStorage(Number(e.target.value))}
              className="w-full h-2 bg-ink-surface-2 rounded-lg appearance-none cursor-pointer accent-primary"
            />
          </div>

          <p className="text-xs text-text-muted-v4">
            Bandwidth and IP assignment follow fulfillment of the custom order. Static IPv4 is an
            add-on on catalog compute SKUs. Staff deliver credentials until a node adapter is
            assigned.
          </p>
        </div>

        <div className="lg:col-span-5 flex flex-col justify-center">
          <div className="bg-ink-surface border border-hairline rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-medium text-muted-foreground">Monthly estimate</span>
              <span className="px-2.5 py-1 rounded-full bg-signal/10 text-signal text-xs font-bold border border-signal/20">
                {CATALOG_TAX_CARD_NOTE}
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-4xl font-bold tracking-tight">
                ₹{monthly.toLocaleString('en-IN')}
              </span>
              <span className="text-muted-foreground font-medium">/mo</span>
            </div>
            <p className="text-xs text-signal mb-6 border-b border-hairline pb-4 font-mono">
              Monthly cycle estimate from the published formula
            </p>

            <div className="space-y-2.5 mb-6 text-sm text-text-secondary-v4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Compute and memory</span>
                <span className="font-mono">
                  {vcpu} vCPU · {ram} GB
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Storage</span>
                <span className="font-mono">{storage} GB</span>
              </div>
              <div className="text-[11px] text-text-muted-v4 pt-2 border-t border-hairline/50">
                Checkout uses plan=custom with these values. An unpaid order does not create a
                reachable host. The portal shows credentials after fulfillment records them.
              </div>
            </div>

            <Link
              href={`/vaulthost/checkout/?plan=custom&vcpu=${vcpu}&ram=${ram}&storage=${storage}&billing=monthly`}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl v4-btn-primary font-medium"
            >
              Checkout custom compute <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
