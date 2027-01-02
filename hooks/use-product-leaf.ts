'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { getJson } from '@/components/portal/leaves/leafHttp';

export function useProductLeaf(path: string, listUrl: string) {
  const [payload, setPayload] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hasLoaded = useRef(false);

  const load = useCallback(async () => {
    if (hasLoaded.current) setRefreshing(true);
    else setLoading(true);
    const result = await getJson(listUrl);
    if (!result.ok) {
      setError(
        result.status === 402
          ? result.error || 'Purchase the matching plan before opening this desk.'
          : result.error,
      );
    } else {
      setError(null);
      setPayload(result.json);
      hasLoaded.current = true;
    }
    setLoading(false);
    setRefreshing(false);
  }, [listUrl]);

  const { live } = useDeskSync({ path, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  return {
    payload,
    setPayload,
    loading,
    refreshing,
    error,
    setError,
    notice,
    setNotice,
    busy,
    setBusy,
    live,
    load,
    hasData: payload != null,
  };
}
