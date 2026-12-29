'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export function ScrollReveal({
  children,
  className,
  animation = 'fade-up',
  delay = 0,
}: {
  children: React.ReactNode,
  className?: string,
  animation?: 'fade-up' | 'fade-in' | 'fade-scale' | 'slide-in-up',
  delay?: number
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Rendered visible on the server so content never waits on hydration.
  const [state, setState] = useState<'idle' | 'hidden' | 'shown'>('idle');

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight + 120) return;

    setState('hidden');
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setState('shown');
          observer.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: '120px' }
    );
    observer.observe(el);
    const safetyTimer = setTimeout(() => setState('shown'), 350);
    return () => {
      clearTimeout(safetyTimer);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      className={cn(className, state === 'hidden' && 'opacity-0', state === 'shown' && `animate-${animation}`)}
      style={state === 'shown' && delay > 0 ? { animationDelay: `${delay}ms`, animationFillMode: 'both' } : undefined}
    >
      {children}
    </div>
  );
}
