'use client';

import { useEffect, useState } from 'react';
import { buildPriceBook, type DomainPriceBook } from '@/lib/domains/pricing';

const FALLBACK = buildPriceBook();
let shared: { at: number; promise: Promise<DomainPriceBook | null> } | null = null;
let latest: DomainPriceBook | null = null;

function load() {
  if (!shared || Date.now() - shared.at > 30_000) {
    shared = {
      at: Date.now(),
      promise: fetch('/api/domains/pricing/', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((body: { book?: DomainPriceBook } | null) => {
          if (body?.book?.rates) latest = body.book;
          return latest;
        })
        .catch(() => latest),
    };
  }
  return shared.promise;
}

export function useDomainPricing(): DomainPriceBook {
  const [book, setBook] = useState<DomainPriceBook>(FALLBACK);
  useEffect(() => {
    let alive = true;
    void load().then((next) => {
      if (alive && next) setBook(next);
    });
    return () => {
      alive = false;
    };
  }, []);
  return book;
}
