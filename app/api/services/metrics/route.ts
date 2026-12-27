import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';
import {
  METRICS_SERVICE_SELECT,
  stripMetricsSecrets,
} from '@/lib/provisioning/metricsSelect';

export const dynamic = 'force-dynamic';

function unpublishedMetrics(status: unknown, source: string, reason: string) {
  return NextResponse.json({
    available: false,
    source,
    reason,
    cpu: null,
    ram: null,
    disk: null,
    bandwidth: null,
    uptime: null,
    status: status ?? null,
    last_updated: new Date().toISOString(),
  });
}

/**
 * Service metrics — honest empty when no live hypervisor probe is available.
 * Never invents CPU/RAM/disk/uptime percentages.
 * Never loads or returns hosting passwords or infrastructure node API keys.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const serviceId = searchParams.get('id');

    if (!serviceId) {
      return NextResponse.json({ error: 'Service ID is required' }, { status: 400 });
    }

    const supabase = createUserScopedClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: service, error } = await supabase
      .from('hosting_services')
      .select(METRICS_SERVICE_SELECT)
      .eq('id', serviceId)
      .maybeSingle();

    if (error || !service) {
      return NextResponse.json({ error: 'Service not found' }, { status: 404 });
    }

    const { resolveCustomerServiceAccess } = await import('@/lib/portal/serviceAccess');
    const access = await resolveCustomerServiceAccess(supabase, service, user.id);
    if (!access.allowed) {
      return NextResponse.json({ error: 'Service not found' }, { status: 404 });
    }

    const live = await ProvisioningEngine.getLiveServiceMetrics(serviceId);
    if (!live.available) {
      return unpublishedMetrics(
        live.status || service.status,
        'none',
        live.reason,
      );
    }

    const ram =
      live.memoryTotalMb > 0 ? Math.round((live.memoryUsedMb / live.memoryTotalMb) * 100) : null;
    const disk = live.diskTotalGb > 0 ? Math.round((live.diskUsedGb / live.diskTotalGb) * 100) : null;

    return NextResponse.json(
      stripMetricsSecrets({
        available: true,
        source: live.source,
        cpu: live.cpuPercent,
        ram,
        disk,
        bandwidth: { in: live.networkInMbps, out: live.networkOutMbps },
        uptime: live.uptime,
        status: live.status || service.status,
        last_updated: new Date().toISOString(),
      }),
    );
  } catch (error: unknown) {
    console.error('Metrics API Error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to fetch metrics' }, { status: 500 });
  }
}
