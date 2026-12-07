export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { buildOrchestrationCatalog } from '@/lib/platform/orchestration-catalog';
import { ok, err } from '@/lib/core/api-response';

/**
 * GET /api/platform/catalog
 * API-first orchestration surface for operators and MCP agents.
 * Auth enforced by middleware (session or x-admin-secret).
 */
export async function GET() {
  try {
    const catalog = buildOrchestrationCatalog();
    if (!catalog.sync.ok) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'ORCHESTRATION_SYNC_DRIFT',
            message: 'MCP tools are out of sync with HTTP capability map',
            details: { missingHttpMapping: catalog.sync.mcpToolsMissingHttpMapping },
          },
          data: catalog,
        },
        { status: 409 }
      );
    }
    return ok(catalog);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Catalog build failed';
    return err('CATALOG_BUILD_FAILED', message, { status: 500 });
  }
}
