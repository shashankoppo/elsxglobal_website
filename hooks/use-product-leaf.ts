'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { getJson } from '@/components/portal/leaves/leafHttp';

export function useProductLeaf(path: string, listUrl: string) {
  const [payload, setPayload] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getJson(listUrl);
    if (!result.ok) {
      setError(result.error);
      setPayload(null);
    } else {
      setError(null);
      setPayload(result.json);
    }
    setLoading(false);
  }, [listUrl]);

  const { live } = useDeskSync({ path, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  return { payload, setPayload, loading, error, setError, notice, setNotice, busy, setBusy, live, load };
}
