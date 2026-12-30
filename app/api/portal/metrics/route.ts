export const dynamic = 'force-dynamic';

import { createClient } from '@/lib/supabase/resilientClient';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { ok, err } from '@/lib/core/api-response';
import { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';
import { isUuid } from '@/lib/portal/serviceDetail';
import { customerOwnsService } from '@/lib/portal/customerServices';
import { resolveCustomerServiceAccess } from '@/lib/portal/serviceAccess';
import {

  METRICS_SERVICE_SELECT,
  metricsPayloadLeaksSecret,
} from '@/lib/provisioning/metricsSelect';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

/**
 * Portal metrics — live hypervisor sample when the adapter reports one;
 * otherwise available:false. Never zeros dressed as telemetry.
 */

async function resolveOwner(request: Request) {
  const cookieAuth = await requireAuth();
  if (cookieAuth.ok) {
    return { ok: true as const, supabase: cookieAuth.supabase, userId: cookieAuth.userId };
  }

  const header = request.headers.get('Authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return { ok: false as const, response: cookieAuth.response };

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.ANON_KEY;
  if (!url || !anon) {
    return { ok: false as const, response: err('UNAUTHORIZED', 'Unauthorized', { status: 401 }) };
  }

  const supabase = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false as const, response: err('UNAUTHORIZED', 'Unauthorized', { status: 401 }) };
  }
  return { ok: true as const, supabase, userId: data.user.id };
}

async function readServiceId(request: Request): Promise<string> {
  if (request.method === 'GET') {
    return new URL(request.url).searchParams.get('serviceId')?.trim() || '';
  }
  const body = await request.json().catch(() => ({}));
  return String((body as { serviceId?: string }).serviceId || '').trim();
}

async function handle(request: Request) {
  const auth = await resolveOwner(request);
  if (!auth.ok) return auth.response;

  const serviceId = await readServiceId(request);
  if (!serviceId) return err('VALIDATION_ERROR', 'serviceId is required', { status: 400 });
  if (!isUuid(serviceId)) return err('NOT_FOUND', 'Service not found', { status: 404 });

  const { data: service, error } = await auth.supabase
    .from('hosting_services')
    .select(METRICS_SERVICE_SELECT)
    .eq('id', serviceId)
    .maybeSingle();

  if (error) return err('SERVICE_LOAD_FAILED', 'This service could not be loaded.', { status: 500 });
  if (!service) return err('NOT_FOUND', 'Service not found', { status: 404 });
  const access = customerOwnsService(service as Record<string, unknown>, auth.userId)
    ? { allowed: true, mayRead: true }
    : await resolveCustomerServiceAccess(auth.supabase, service as Record<string, unknown>, auth.userId);
  if (!access.allowed || !access.mayRead) {
    return err('NOT_FOUND', 'Service not found', { status: 404 });
  }

  const live = await ProvisioningEngine.getLiveServiceMetrics(serviceId);
  if (!live.available) {
    const payload = {
      available: false,
      source: 'none',
      reason: live.reason,
      cpu: null,
      ram: null,
      disk: null,
      network: null,
      status: live.status || service.status,
      last_updated: new Date().toISOString(),
    };
    if (metricsPayloadLeaksSecret(payload)) {
      return err('SERVICE_LOAD_FAILED', 'This service could not be loaded.', { status: 500 });
    }
    return ok(payload);
  }

  const payload = {
    available: true,
    source: live.source,
    cpu: live.cpuPercent,
    ram: live.memoryTotalMb ? Math.round((live.memoryUsedMb / live.memoryTotalMb) * 100) : null,
    disk: live.diskTotalGb ? Math.round((live.diskUsedGb / live.diskTotalGb) * 100) : null,
    network: { in: live.networkInMbps, out: live.networkOutMbps },
    cpuPercent: live.cpuPercent,
    memoryUsedMb: live.memoryUsedMb,
    memoryTotalMb: live.memoryTotalMb,
    diskUsedGb: live.diskUsedGb,
    diskTotalGb: live.diskTotalGb,
    uptime: live.uptime,
    status: live.status || service.status,
    last_updated: new Date().toISOString(),
  };
  if (metricsPayloadLeaksSecret(payload)) {
    return err('SERVICE_LOAD_FAILED', 'This service could not be loaded.', { status: 500 });
  }
  return ok(payload);
}

async function deskGet(request: Request) {
  return handle(request);
}

async function deskPost(request: Request) {
  return handle(request);
}

const handlers = withDeskEvents('desk.usage', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
