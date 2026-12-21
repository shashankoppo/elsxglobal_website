export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { engine } from '@/lib/provisioning/ProvisioningEngine';

/**
 * Portal metrics POST — returns live hypervisor metrics when allocated;
 * otherwise an honest unavailable payload (never zeros dressed as telemetry).
 */
export async function POST(request: Request) {
  try {
    const { serviceId } = await request.json();
    const token = request.headers.get('Authorization')?.replace('Bearer ', '');

    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
    }

    const supabaseAdmin = createClient(url, key);
    const { data: user } = await supabaseAdmin.auth.getUser(token);

    if (!user.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: service, error: svcError } = await supabaseAdmin
      .from('hosting_services')
      .select('*, hosting_plans(provisioning_type)')
      .eq('id', serviceId)
      .eq('user_id', user.user.id)
      .single();

    if (svcError || !service) return NextResponse.json({ error: 'Service not found' }, { status: 404 });

    const { data: allocation } = await supabaseAdmin
      .from('service_allocations')
      .select('*, infrastructure_nodes(*)')
      .eq('service_id', serviceId)
      .maybeSingle();

    const providerType =
      (service as { hosting_plans?: { provisioning_type?: string } }).hosting_plans?.provisioning_type ||
      'manual';

    if (providerType === 'manual' || !allocation?.infrastructure_nodes) {
      return NextResponse.json({
        available: false,
        source: 'none',
        reason:
          'Live telemetry is unavailable (manual fulfillment or missing node allocation). Connect a hypervisor node or wait for credential delivery.',
        cpu: null,
        ram: null,
        disk: null,
        network: null,
        status: service.status,
        last_updated: new Date().toISOString(),
      });
    }

    const node = allocation.infrastructure_nodes;
    const metrics = await engine.getMetrics(providerType, node as never, `ext-${serviceId}`);
    return NextResponse.json({
      available: true,
      source: providerType,
      ...metrics,
      status: service.status,
      last_updated: new Date().toISOString(),
    });
  } catch (err: unknown) {
    console.error('Metrics API Error:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
