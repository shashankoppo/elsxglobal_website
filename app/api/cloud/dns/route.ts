export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { GET as dnsGet, POST as dnsPost, PATCH as dnsPatch, DELETE as dnsDelete } from '@/lib/cloud/http/dns';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import { PowerDNSClient } from '@/lib/dns/powerdns';

async function dnsGetWithProbe(req: Request) {
  const res = await dnsGet(req as NextRequest);
  if (!res.ok) return res;
  const json = (await res.clone().json().catch(() => null)) as { data?: Record<string, unknown>; success?: boolean } | null;
  if (!json || typeof json !== 'object') return res;
  const data = (json.data && typeof json.data === 'object' ? json.data : json) as Record<string, unknown>;
  const backend = (data.backend && typeof data.backend === 'object' ? { ...(data.backend as Record<string, unknown>) } : {}) as Record<string, unknown>;
  const pdns = new PowerDNSClient();
  const configured = await pdns.isConfigured();
  const reachable = configured ? await pdns.isHealthy() : false;
  backend.configured = configured;
  backend.reachable = reachable;
  backend.probeFailed = configured && !reachable;
  if (configured && !reachable) {
    backend.title = 'PowerDNS adapter did not answer a health probe';
    backend.detail =
      'Zone and record rows stay in this account inventory. Publishing is paused until the PowerDNS probe succeeds. In-process records remain readable.';
  }
  const next = json.data ? { ...json, data: { ...data, backend } } : { ...json, ...data, backend };
  return NextResponse.json(next, { status: res.status, headers: res.headers });
}

const handlers = withDeskEvents('desk.dns', {
  GET: dnsGetWithProbe,
  POST: dnsPost,
  PATCH: dnsPatch,
  DELETE: dnsDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
