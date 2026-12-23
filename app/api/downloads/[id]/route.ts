export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { buildDownloadArtifact } from '@/lib/platform/downloads';

export async function GET(_request: Request, context: { params: { id: string } | Promise<{ id: string }> }) {
  const params = await Promise.resolve(context.params);
  const id = String(params.id || '').replace(/\/$/, '');
  const artifact = await buildDownloadArtifact(id);
  if (!artifact) {
    return NextResponse.json({ error: 'Unknown download' }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(artifact.body), {
    status: 200,
    headers: {
      'Content-Type': artifact.contentType,
      'Content-Disposition': `attachment; filename="${artifact.filename}"`,
      'Cache-Control': 'public, max-age=60',
    },
  });
}
