import { servePagesRequest } from '@/lib/pages/serve';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type PagesContext = { params: { name: string; path?: string[] } };

export async function GET(request: Request, context: PagesContext) {
  return servePagesRequest(request, context.params.name, context.params.path);
}

export async function HEAD(request: Request, context: PagesContext) {
  return servePagesRequest(request, context.params.name, context.params.path);
}

export async function POST(request: Request, context: PagesContext) {
  return servePagesRequest(request, context.params.name, context.params.path);
}

export async function PUT(request: Request, context: PagesContext) {
  return servePagesRequest(request, context.params.name, context.params.path);
}

export async function PATCH(request: Request, context: PagesContext) {
  return servePagesRequest(request, context.params.name, context.params.path);
}

export async function DELETE(request: Request, context: PagesContext) {
  return servePagesRequest(request, context.params.name, context.params.path);
}
