'use client';

import { useEffect, useState } from 'react';
import { buildPriceBook, type DomainPriceBook } from '@/lib/domains/pricing';

const FALLBACK = buildPriceBook();
const OFFLINE_MESSAGE = 'Domain registration is paused until the registrar connector is live.';
let shared: { at: number; promise: Promise<DomainPriceBook | null> } | null = null;
let latest: DomainPriceBook | null = null;
let latestLive = false;
let latestMessage: string | null = OFFLINE_MESSAGE;

type PricingBody = { book?: DomainPriceBook; registrarLive?: boolean; registrarMessage?: string | null } | null;

function applyPricing(body: PricingBody) {
  if (body?.book?.rates) latest = body.book;
  if (typeof body?.registrarLive === 'boolean') {
    latestLive = body.registrarLive;
    latestMessage = latestLive ? null : body.registrarMessage || OFFLINE_MESSAGE;
  }
}

function load() {
  if (!shared || Date.now() - shared.at > 30_000) {
    shared = {
      at: Date.now(),
      promise: fetch('/api/domains/pricing/', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((body: PricingBody) => {
          applyPricing(body);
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

export function useRegistrarLive(): { live: boolean; message: string | null } {
  const [live, setLive] = useState(latestLive);
  const [message, setMessage] = useState<string | null>(latestMessage);
  useEffect(() => {
    let alive = true;
    void load().then(() => {
      if (!alive) return;
      setLive(latestLive);
      setMessage(latestMessage);
    });
    return () => {
      alive = false;
    };
  }, []);
  return { live, message };
}
