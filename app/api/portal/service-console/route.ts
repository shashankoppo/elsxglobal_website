import { requireAuth } from '@/lib/supabase/auth-helpers';
import { ok, err } from '@/lib/core/api-response';
import { isUuid, type ServiceRow } from '@/lib/portal/serviceDetail';
import {
  CUSTOMER_SERVICE_CONSOLE_SELECT,
  assembleCustomerServiceConsole,
  customerOwnsService,
} from '@/lib/portal/customerServices';
import { CUSTOMER_SERVICE_CONSOLE_SELECT_FALLBACK } from '@/lib/portal/customerServiceSelect';
import { selectCustomerServiceById } from '@/lib/portal/selectCustomerService';
import { resolveCustomerServiceAccess } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const serviceId = new URL(request.url).searchParams.get('serviceId')?.trim();
  if (!serviceId) return err('VALIDATION_ERROR', 'serviceId required', { status: 400 });
  if (!isUuid(serviceId)) return err('NOT_FOUND', 'Service not found', { status: 404 });

  const { data: service, error } = await selectCustomerServiceById(
    auth.supabase,
    serviceId,
    CUSTOMER_SERVICE_CONSOLE_SELECT,
    CUSTOMER_SERVICE_CONSOLE_SELECT_FALLBACK,
  );

  if (error) return err('SERVICE_LOAD_FAILED', 'Unable to load service', { status: 500 });
  if (!service) return err('NOT_FOUND', 'Service not found', { status: 404 });
  const access = customerOwnsService(service as ServiceRow, auth.userId)
    ? { mayCredentials: true, allowed: true, mayRead: true }
    : await resolveCustomerServiceAccess(auth.supabase, service as Record<string, unknown>, auth.userId);
  if (!access.allowed || !access.mayRead) {
    return err('NOT_FOUND', 'Service not found', { status: 404 });
  }

  return ok(assembleCustomerServiceConsole(service as ServiceRow, auth.userId, access));
}
