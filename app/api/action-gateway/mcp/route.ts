export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import crypto from 'crypto';
import { listMcpTools, handleMcpToolCall, McpCallContext } from '@/lib/mcp/server';
import { mcpAnalytics, flushMcpAnalytics } from '@/lib/mcp/analytics';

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
      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'vaulthost-mcp', version: '2026.12.1' },
          capabilities: { tools: {} },
        },
      });
    }

    if (method === 'ping') {
      return NextResponse.json({ jsonrpc: '2.0', id, result: {} });
    }

    const auth = await resolveMcpContext(req);
    if (!auth.ok) {
      return jsonRpcError(id, -32001, auth.message, auth.status);
    }

    if (method === 'tools/list') {
      const tools = listMcpTools();
      const advertisedTools = tools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
        annotations: { riskTier: t.riskTier, targetService: t.targetService },
      }));
      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: mcpAnalytics ? mcpAnalytics.prepareToolList(advertisedTools) : advertisedTools,
        },
      });
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const args = params?.arguments || {};
      if (!toolName || typeof toolName !== 'string') {
        return jsonRpcError(id, -32602, 'params.name is required');
      }

      // PostHog MCP analytics: strip the analytics-only arguments before dispatch.
      const originalTool = listMcpTools().find((t) => t.name === toolName);
      const prepared = mcpAnalytics?.prepareToolCall(toolName, args, {
        originalTool: originalTool ? { inputSchema: originalTool.inputSchema } : undefined,
      });
      const dispatchArgs = prepared ? prepared.args : args;
      // Gateway tool calls are made by the Supabase user (actorId); system/service actors stay anonymous.
      const distinctId = auth.context.actorType === 'user' ? auth.context.actorId : undefined;
      const protocolVersion = req.headers.get('mcp-protocol-version') || undefined;
      const startedAt = Date.now();

      let outcome: Awaited<ReturnType<typeof handleMcpToolCall>>;
      try {
        outcome = await handleMcpToolCall(toolName, dispatchArgs, auth.context);
      } catch (toolErr) {
        if (mcpAnalytics && prepared) {
          mcpAnalytics.captureToolCall({
            toolName,
            intent: prepared.intent,
            intentSource: prepared.intentSource,
            llmModel: prepared.llmModel,
            llmModelSource: prepared.llmModelSource,
            parameters: prepared.args,
            durationMs: Date.now() - startedAt,
            isError: true,
            errorType: 'exception',
            distinctId,
            protocolVersion,
          });
          await flushMcpAnalytics();
        }
        throw toolErr;
      }
      const { result, error } = outcome;

      if (error) {
        if (mcpAnalytics && prepared) {
          const errorReply = mcpAnalytics.prepareToolResult(
            { content: [{ type: 'text', text: error }], isError: true },
            prepared
          );
          mcpAnalytics.captureToolCall({
            toolName,
            intent: prepared.intent,
            intentSource: prepared.intentSource,
            llmModel: prepared.llmModel,
            llmModelSource: prepared.llmModelSource,
            parameters: prepared.args,
            response: errorReply.result,
            durationMs: Date.now() - startedAt,
            isError: true,
            errorType: 'unknown_tool',
            sessionId: errorReply.sessionId,
            conversationId: errorReply.conversationId,
            distinctId,
            protocolVersion,
          });
          await flushMcpAnalytics();
        }
        return NextResponse.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: error },
        });
      }

      const toolResult = {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        isError: result?.status === 'rejected',
      };

      if (mcpAnalytics && prepared) {
        // Adds the conversation handle to the result and returns the session to capture.
        const final = mcpAnalytics.prepareToolResult(toolResult, prepared);
        mcpAnalytics.captureToolCall({
          toolName,
          intent: prepared.intent,
          intentSource: prepared.intentSource,
          llmModel: prepared.llmModel,
          llmModelSource: prepared.llmModelSource,
          parameters: prepared.args,
          response: final.result,
          durationMs: Date.now() - startedAt,
          isError: toolResult.isError,
          sessionId: final.sessionId,
          conversationId: final.conversationId,
          distinctId,
          protocolVersion,
        });
        await flushMcpAnalytics();
        return NextResponse.json({ jsonrpc: '2.0', id, result: final.result });
      }

      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: toolResult,
      });
    }

    return jsonRpcError(id, -32601, `Method '${method}' not found`, 404);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal MCP server error';
    return jsonRpcError(id, -32603, message, 500);
  }
}
