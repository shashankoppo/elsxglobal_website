import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { sanitizeProjectName } from '@/lib/pages/inventory';
import { sql } from '@/lib/zerotrust/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: { name: string } }) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`pages-http:${ip}`, { limit: 60, windowMs: 60_000 });
  if (!limited.ok) return Response.json({ error: 'Too many requests. Retry shortly.' }, { status: 429 });
  const name = sanitizeProjectName(context.params.name);
  if (!name) return Response.json({ error: 'Pages project not found.' }, { status: 404 });
  try {
    const projects = await sql<{ id: string; name: string; status: string | null; domain: string | null; branch: string | null }>(
      `SELECT id, name, status, domain, branch FROM public.cloud_pages_projects WHERE name = $1`,
      [name],
    );
    if (projects.length === 0) return Response.json({ error: 'Pages project not found.' }, { status: 404 });
    if (projects.length > 1) {
      return Response.json({ error: 'This Pages project name is not unique on this deployment.' }, { status: 409 });
    }
    const project = projects[0];
    const deployment = (
      await sql<{ id: string; status: string | null; created_at: string | null }>(
        `SELECT id, status, created_at FROM public.cloud_deployments WHERE project_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [project.id],
      )
    )[0];
    return Response.json({
      project: project.name,
      status: project.status || 'recorded',
      hostname: project.domain || null,
      branch: project.branch || null,
      preview: `/p/${project.name}/`,
      deployment: deployment
        ? { id: deployment.id, status: deployment.status, createdAt: deployment.created_at }
        : null,
    });
  } catch {
    return Response.json({ error: 'The Pages project could not be reached.' }, { status: 503 });
  }
}
