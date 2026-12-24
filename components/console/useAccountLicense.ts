'use client';

import { useEffect, useState } from 'react';
import type { LicenseStripModel } from '@/components/console/LicenseStrip';

type LicenseRow = {
  product_id: string;
  status: string;
  tier: string;
  expires_at: string;
  seats: number;
};

export function useAccountLicense(productId: string): LicenseStripModel | null | undefined {
  const [license, setLicense] = useState<LicenseStripModel | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/portal/licenses')
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        const rows = (json.data?.licenses || []) as LicenseRow[];
        const match = rows.find((row) => row.product_id === productId);
        if (!match) {
          setLicense(null);
          return;
        }
        setLicense({
          product: productId,
          status: match.status,
          tier: match.tier,
          expiresAt: match.expires_at,
          seats: match.seats,
          allowed: match.status === 'active' || match.status === 'grace',
        });
      })
      .catch(() => {
        if (!cancelled) setLicense(null);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  return license;
}
