'use client';

import { useEffect } from 'react';

/** Sets the storefront attribution cookie after a live catalog desk loads. */
export function ResellerStorefrontCookie({ slug }: { slug: string }) {
  useEffect(() => {
    if (!slug) return;
    fetch(`/api/reseller/storefront?slug=${encodeURIComponent(slug)}`).catch(() => undefined);
  }, [slug]);
  return null;
}
