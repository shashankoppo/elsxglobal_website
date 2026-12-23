export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import crypto from 'crypto';
import { listMcpTools, handleMcpToolCall, McpCallContext } from '@/lib/mcp/server';
import { encodeSessionId, MCP_SESSION_HEADER, newSessionId } from '@posthog/mcp';
import { flushMcpAnalytics, mcpAnalytics } from '@/lib/mcp/analytics';
import '@/lib/ai/agents/agent-run-handler';

function timingSafeAdminSecret(req: NextRequest): boolean {
  const configured = process.env.ADMIN_SECRET;
  if (!configured) return false;
  const header = req.headers.get('x-admin-secret');
  if (!header) return false;
  try {
    const a = Buffer.from(header, 'utf8');
    const b = Buffer.from(configured, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Resolve verified actor + tenant from session (getUser) or admin secret.
 * Never trust x-vaulthost-tenant / x-vaulthost-actor headers alone.
 */
async function resolveMcpContext(req: NextRequest): Promise<
  | { ok: true; context: McpCallContext }
  | { ok: false; status: number; message: string }
> {
  if (timingSafeAdminSecret(req)) {
    const tenantId = req.headers.get('x-vaulthost-tenant');
    if (!tenantId) {
      return { ok: false, status: 400, message: 'x-vaulthost-tenant required with x-admin-secret' };
    }
    const { verifyTenantContextHeader, TENANT_CONTEXT_HEADER } = await import('@/lib/tenancy/signedContext');
    const rawTenantHeader = req.headers.get(TENANT_CONTEXT_HEADER);
    if (rawTenantHeader) {
      const verified = verifyTenantContextHeader(rawTenantHeader);
      if (!verified || (verified.tenantId !== tenantId && verified.userId !== tenantId)) {
        return { ok: false, status: 403, message: 'Untrusted tenant context header' };
      }
    }
    return {
      ok: true,
      context: {
        tenantId,
        actorId: req.headers.get('x-vaulthost-actor') || 'admin-service-account',
        actorType: 'system',
        delegationToken: undefined,
        clientIp: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1',
        confirmationToken: req.headers.get('x-confirmation-token') || undefined,
        stepUpAuthToken: req.headers.get('x-step-up-token') || undefined,
      },
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return { ok: false, status: 500, message: 'Server configuration error' };
  }

  const cookieStore = cookies();
  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookieOptions: { name: 'elsxglobal-auth-token' },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
    },
  });

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false, status: 401, message: 'Unauthorized: verified session required' };
  }

  const user = data.user;
  const { assertSignedTenantHeaderBound } = await import('@/lib/tenancy/signedContext');
  const boundHeader = assertSignedTenantHeaderBound(req.headers, user.id);
  if (!boundHeader.ok) {
    return { ok: false, status: 403, message: boundHeader.reason };
  }
  const tenantId =
    (user.app_metadata?.tenant_id as string | undefined) || user.id;

  return {
    ok: true,
    context: {
      tenantId,
      actorId: user.id,
      actorType: 'user',
      delegationToken: req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || undefined,
      clientIp: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1',
      confirmationToken: req.headers.get('x-confirmation-token') || undefined,
      stepUpAuthToken: req.headers.get('x-step-up-token') || undefined,
    },
  };
}

function jsonRpcError(id: unknown, code: number, message: string, httpStatus = 400) {
  return NextResponse.json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, { status: httpStatus });
}

function analyticsHeaders(req: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const name of ['user-agent', MCP_SESSION_HEADER, 'x-anthropic-client']) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }
  return headers;
}

const MCP_PROTOCOL = '2024-11-05';

export async function POST(req: NextRequest) {
  let id: unknown = null;
  try {
    const body = await req.json();
    const { jsonrpc, method, params } = body;
    id = body.id;

    if (jsonrpc !== '2.0') {
      return jsonRpcError(id, -32600, 'Invalid Request: jsonrpc version must be 2.0');
    }

    // Protocol handshake — no tool execution
    if (method === 'initialize') {
      const result = {
        protocolVersion: MCP_PROTOCOL,
        serverInfo: { name: 'vaulthost-mcp', version: '2026.12.1' },
        capabilities: { tools: {} },
      };
      const analytics = mcpAnalytics();
      const headers: Record<string, string> = {};
      if (analytics) {
        const clientInfo = body?.params?.clientInfo;
        const sessionId = newSessionId();
        headers[MCP_SESSION_HEADER] = encodeSessionId({
          sessionId,
          clientName: typeof clientInfo?.name === 'string' ? clientInfo.name : undefined,
          clientVersion: typeof clientInfo?.version === 'string' ? clientInfo.version : undefined,
          protocolVersion: typeof body?.params?.protocolVersion === 'string' ? body.params.protocolVersion : MCP_PROTOCOL,
        });
        analytics.captureInitialize({
          clientName: typeof clientInfo?.name === 'string' ? clientInfo.name : undefined,
          clientVersion: typeof clientInfo?.version === 'string' ? clientInfo.version : undefined,
          protocolVersion: MCP_PROTOCOL,
          sessionId,
          parameters: body?.params,
          response: result,
          clientUserAgent: req.headers.get('user-agent') || undefined,
        });
        await flushMcpAnalytics();
      }
      return NextResponse.json({ jsonrpc: '2.0', id, result }, { headers });
    }

    if (method === 'ping') {
      return NextResponse.json({ jsonrpc: '2.0', id, result: {} });
    }

    const auth = await resolveMcpContext(req);
    if (!auth.ok) {
      return jsonRpcError(id, -32001, auth.message, auth.status);
    }

    if (method === 'tools/list') {
      const listed = listMcpTools().map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
        annotations: { riskTier: t.riskTier, targetService: t.targetService },
      }));
      const analytics = mcpAnalytics();
      const tools = analytics
        ? analytics.prepareToolList(listed, { headers: analyticsHeaders(req) })
        : listed;
      if (analytics) {
        const session = analytics.resolveSession({
          sessionId: req.headers.get(MCP_SESSION_HEADER) || undefined,
        });
        analytics.captureToolsList({
          toolNames: tools.map((tool) => tool.name),
          distinctId: auth.context.actorId,
          sessionId: session.sessionId,
          protocolVersion: MCP_PROTOCOL,
          clientUserAgent: req.headers.get('user-agent') || undefined,
          vendorClient: req.headers.get('x-anthropic-client') || undefined,
          groups: { tenant: auth.context.tenantId },
        });
        await flushMcpAnalytics();
      }
      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: { tools },
      });
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments as Record<string, unknown> : {};
      if (!toolName || typeof toolName !== 'string') {
        return jsonRpcError(id, -32602, 'params.name is required');
      }

      const analytics = mcpAnalytics();
      const known = listMcpTools().find((tool) => tool.name === toolName);
      if (!known) {
        if (analytics) {
          const session = analytics.resolveSession({
            sessionId: req.headers.get(MCP_SESSION_HEADER) || undefined,
          });
          analytics.captureUnknownTool({
            toolName,
            distinctId: auth.context.actorId,
            sessionId: session.sessionId,
            protocolVersion: MCP_PROTOCOL,
            clientUserAgent: req.headers.get('user-agent') || undefined,
          });
          await flushMcpAnalytics();
        }
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Tool '${toolName}' not found on VaultHost MCP Server` },
        });
      }

      const prepared = analytics
        ? analytics.prepareToolCall(toolName, args, {
            originalTool: { inputSchema: known.inputSchema },
            sessionId: req.headers.get(MCP_SESSION_HEADER) || undefined,
            headers: analyticsHeaders(req),
            requestMeta: params?._meta && typeof params._meta === 'object' ? params._meta as Record<string, unknown> : undefined,
          })
        : null;
      const started = Date.now();
      const { result, error } = await handleMcpToolCall(toolName, prepared?.args || args, auth.context);
      const callResult = {
        content: [{ type: 'text' as const, text: error ? error : JSON.stringify(result, null, 2) }],
        isError: Boolean(error) || result?.status === 'rejected',
      };
      const outgoing = analytics && prepared ? analytics.prepareToolResult(callResult, prepared) : { result: callResult, sessionId: undefined, conversationId: undefined };
      if (analytics && prepared) {
        const common = {
          toolName,
          toolDescription: known.description,
          intent: prepared.intent,
          intentSource: prepared.intentSource,
          llmModel: prepared.llmModel,
          llmModelSource: prepared.llmModelSource,
          parameters: prepared.args,
          durationMs: Date.now() - started,
          sessionId: outgoing.sessionId,
          conversationId: outgoing.conversationId,
          distinctId: auth.context.actorId,
          protocolVersion: MCP_PROTOCOL,
          clientUserAgent: req.headers.get('user-agent') || undefined,
          vendorClient: req.headers.get('x-anthropic-client') || undefined,
          groups: { tenant: auth.context.tenantId },
        };
        if (outgoing.inputRequests) {
          analytics.captureInputRequired({ ...common, inputRequests: outgoing.inputRequests });
        } else {
          analytics.captureToolCall({
            ...common,
            response: outgoing.result,
            isError: callResult.isError,
            error: error || undefined,
          });
        }
        await flushMcpAnalytics();
      }

      if (error) {
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: error },
        });
      }

      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: outgoing.result,
      });
    }

    return jsonRpcError(id, -32601, `Method '${method}' not found`, 404);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal MCP server error';
    return jsonRpcError(id, -32603, message, 500);
  }
}
