import type { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';

/** Shared context for sliced admin action handlers (W1.4). */
export type AdminActionContext = {
  supabaseAdmin: any /* PostgREST service client — untyped */;
  user: User;
  payload: Record<string, unknown>;
  resilientList: (
    supabaseAdmin: any,
    table: string,
    orderCol?: string,
    ascending?: boolean,
    limit?: number
  ) => Promise<unknown[]>;
  isPostgrestUnavailable: (err: unknown) => boolean;
  healPostgrestSchema: () => Promise<unknown>;
};

export type AdminActionHandler = (ctx: AdminActionContext) => Promise<NextResponse>;
