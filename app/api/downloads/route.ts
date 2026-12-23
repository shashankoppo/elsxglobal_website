export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { listDownloadArtifacts } from '@/lib/platform/downloads';

export async function GET() {
  return NextResponse.json({
    data: {
      artifacts: listDownloadArtifacts(),
      honesty: {
        sdk: 'TypeScript SDK is downloadable from this origin. It is not published on npm.',
        unpublished: 'Go, Python, and Terraform providers are not shipped.',
        modules: 'Module kits include manifest + INSTALL.md. Enable in Portal → Modules grants the account entitlement.',
      },
    },
    error: null,
  });
}
