import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { engine } from '@/lib/provisioning/ProvisioningEngine';

export const dynamic = 'force-dynamic';

/**
 * Service metrics — honest empty when no live hypervisor probe is available.
 * Never invents CPU/RAM/disk/uptime percentages.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const serviceId = searchParams.get('id');

    if (!serviceId) {
      return NextResponse.json({ error: 'Service ID is required' }, { status: 400 });
    }

    const supabase = createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: service, error } = await supabase
      .from('hosting_services')
      .select('*, hosting_plans(provisioning_type)')
      .eq('id', serviceId)
      .eq('user_id', user.id)
      .single();

    if (error || !service) {
      return NextResponse.json({ error: 'Service not found' }, { status: 404 });
    }

    const providerType =
      (service as { hosting_plans?: { provisioning_type?: string } }).hosting_plans?.provisioning_type ||
      'manual';

    const { data: allocation } = await supabase
      .from('service_allocations')
      .select('*, infrastructure_nodes(*)')
      .eq('service_id', serviceId)
      .maybeSingle();

    const node = allocation?.infrastructure_nodes as Record<string, unknown> | null | undefined;

    if (providerType === 'manual' || !node) {
      return NextResponse.json({
        available: false,
        source: 'none',
        reason:
          'Live telemetry is unavailable for this service (manual fulfillment or no infrastructure node).',
        cpu: null,
        ram: null,
        disk: null,
        bandwidth: null,
        uptime: null,
        status: service.status,
        last_updated: new Date().toISOString(),
      });
    }

    try {
      const metrics = await engine.getMetrics(providerType, node as never, `ext-${serviceId}`);
      if (!metrics || (metrics as { success?: boolean }).success === false) {
        return NextResponse.json({
          available: false,
          source: providerType,
          reason: 'Hypervisor metrics probe failed or returned no data.',
          cpu: null,
          ram: null,
          disk: null,
          bandwidth: null,
          uptime: null,
          status: service.status,
          last_updated: new Date().toISOString(),
        });
      }
      const data = (metrics as { data?: Record<string, unknown> }).data ?? metrics;
      return NextResponse.json({
        available: true,
        source: providerType,
        ...data,
        status: service.status,
        last_updated: new Date().toISOString(),
      });
    } catch {
      return NextResponse.json({
        available: false,
        source: providerType,
        reason: 'Metrics adapter threw; no fabricated values returned.',
        cpu: null,
        ram: null,
        disk: null,
        bandwidth: null,
        uptime: null,
        status: service.status,
        last_updated: new Date().toISOString(),
      });
    }
  } catch (error: unknown) {
    console.error('Metrics API Error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Failed to fetch metrics' }, { status: 500 });
  }
}
