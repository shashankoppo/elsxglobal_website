export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { OSS_CATALOG } from '@/lib/opensource';
import { listConnectors } from '@/lib/modules/connectors';

export async function GET() {
  const connectors = listConnectors().filter((c) =>
    ['vdr', 'collaboration', 'storage'].includes(c.family)
  );
  return NextResponse.json({
    data: {
      catalog: OSS_CATALOG,
      connectors: connectors.map((c) => ({
        id: c.id,
        name: c.name,
        family: c.family,
        status: c.status,
        summary: c.summary,
      })),
    },
    error: null,
  });
}
