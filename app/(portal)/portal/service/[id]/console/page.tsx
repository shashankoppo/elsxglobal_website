'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ExternalLink, Loader2, Monitor, Shield } from 'lucide-react';

type ConsolePayload = {
  url: string | null;
  mode: 'link' | 'embed' | 'none';
  reason?: string;
  serviceName?: string;
};

export default function ServiceConsolePage() {
  const params = useParams();
  const serviceId = String(params?.id || '');
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<ConsolePayload | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          window.location.href = `/portal/login?redirect=${encodeURIComponent(`/portal/service/${serviceId}/console`)}`;
          return;
        }
        const res = await fetch(`/api/portal/service-console/?serviceId=${encodeURIComponent(serviceId)}`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || 'Console is not available for this service');
        if (!cancelled) setPayload(body?.data || body);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Console unavailable');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    if (serviceId) void run();
    return () => {
      cancelled = true;
    };
  }, [serviceId]);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !payload?.url) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 space-y-4">
        <h1 className="text-2xl font-semibold">Web console</h1>
        <p className="text-sm text-muted-foreground">
          {error || payload?.reason || 'No Guacamole / console URL is attached to this service yet.'}
        </p>
        <Link href={`/portal/service/${serviceId}`} className="text-sm text-primary hover:underline">
          Back to service
        </Link>
      </div>
    );
  }

  if (payload.mode === 'embed') {
    return (
      <div className="min-h-[100dvh] flex flex-col bg-background">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2 text-sm">
            <Monitor className="h-4 w-4" />
            <span>{payload.serviceName || 'Console session'}</span>
          </div>
          <a href={payload.url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary inline-flex items-center gap-1">
            Open outside iframe <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        <iframe title="Guacamole console" src={payload.url} className="flex-1 w-full border-0 min-h-[70vh]" allow="clipboard-read; clipboard-write" />
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-16 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Launch web console</h1>
        <p className="text-sm text-muted-foreground">
          Guacamole runs on its own host. We open that session from your signed-in portal account so you can reach the VPS even when the public IP is dynamic.
        </p>
      </div>
      <a
        href={payload.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl bg-primary text-primary-foreground font-medium text-sm"
      >
        <Monitor className="h-4 w-4" /> Open Guacamole console
      </a>
      <p className="text-xs text-muted-foreground flex items-center gap-2">
        <Shield className="h-3.5 w-3.5" /> Prefer the console when SSH by IP is unreliable.
      </p>
      <Link href={`/portal/service/${serviceId}`} className="text-sm text-primary hover:underline block">
        Back to service
      </Link>
    </div>
  );
}
