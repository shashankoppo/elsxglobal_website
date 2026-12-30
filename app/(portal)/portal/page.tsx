import { redirect } from 'next/navigation';

function queryString(searchParams: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams || {})) {
    if (typeof value === 'string' && value) params.set(key, value);
    else if (Array.isArray(value)) {
      for (const item of value) {
        if (item) params.append(key, item);
      }
    }
  }
  return params.toString();
}

export default function PortalPage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const qs = queryString(searchParams || {});
  redirect(qs ? `/portal/dashboard?${qs}` : '/portal/dashboard');
}
