'use client';

import { useState, useEffect } from 'react';
import { Quote } from 'lucide-react';
import { PanelCard } from '@/components/ui/panel-card';

/** Founder-safe — capability statements, not invented client quotes. */
const TESTIMONIALS = [
  {
    quote:
      'One commerce plane: plan-registry SKUs, Razorpay, atomic claim, then manual or auto provision — designed for premium MSP operations in India.',
    author: 'VaultHost commerce',
  },
  {
    quote:
      'Customer portal, admin ops, and reseller console share the same PostgreSQL source of truth — invoices, services, and GST export without demo rows.',
    author: 'Control plane',
  },
  {
    quote:
      'Lead with data sovereignty and local support — never “X% below hyperscalers.” Pricing lives once in the plan registry.',
    author: 'Founder positioning',
  },
];

export function OutcomesCarouselClient() {
  const [testIdx, setTestIdx] = useState(0);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) return;
    
    const interval = setInterval(() => setTestIdx((prev) => (prev + 1) % TESTIMONIALS.length), 6000);
    return () => clearInterval(interval);
  }, []);

  return (
    <PanelCard hover={false} className="p-8 lg:p-10 min-h-[280px] flex flex-col justify-center">
      <Quote className="h-8 w-8 text-signal/30 mb-4" />
      <div key={testIdx} className="animate-fade-in">
        <p className="text-base lg:text-lg text-text-primary-v4 leading-relaxed">"{TESTIMONIALS[testIdx].quote}"</p>
        <p className="mt-4 text-sm text-text-muted-v4">— {TESTIMONIALS[testIdx].author}</p>
      </div>
      <div className="flex gap-1.5 mt-6">
        {TESTIMONIALS.map((_, i) => (
          <button
            key={i}
            onClick={() => setTestIdx(i)}
            className={i === testIdx ? 'h-1.5 w-6 rounded-chip bg-signal transition-all' : 'h-1.5 w-1.5 rounded-chip bg-hairline hover:bg-hairline-2 transition-all'}
            aria-label={`Testimonial ${i + 1}`}
          />
        ))}
      </div>
    </PanelCard>
  );
}
