import { NextResponse } from 'next/server';
import { getOpenApiSpec } from '@/lib/openapi/spec';

export const dynamic = 'force-static';

export async function GET() {
  return NextResponse.json(getOpenApiSpec(), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
