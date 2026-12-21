-- Modular AI agent plane: durable sessions + messages + memory facts.
-- Idempotent — safe on every app boot via migrate.mjs.

CREATE TABLE IF NOT EXISTS public.assistant_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  persona text NOT NULL DEFAULT 'marketing'
    CHECK (persona IN ('marketing', 'portal', 'admin')),
  title text,
  agent_route text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_assistant_sessions_user
  ON public.assistant_sessions (user_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_assistant_sessions_persona
  ON public.assistant_sessions (persona, last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.assistant_sessions(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content text,
  agent_id text,
  tools_used text[] NOT NULL DEFAULT '{}',
  model text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_assistant_messages_session
  ON public.assistant_messages (session_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.assistant_memory_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.assistant_sessions(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  persona text NOT NULL DEFAULT 'marketing',
  fact_key text NOT NULL,
  fact_value text NOT NULL,
  source text NOT NULL DEFAULT 'inferred',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, persona, fact_key)
);

CREATE INDEX IF NOT EXISTS idx_assistant_memory_user
  ON public.assistant_memory_facts (user_id, persona);

ALTER TABLE public.assistant_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_memory_facts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "assistant_sessions_select_own" ON public.assistant_sessions;
CREATE POLICY "assistant_sessions_select_own" ON public.assistant_sessions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR user_id IS NULL);

DROP POLICY IF EXISTS "assistant_sessions_insert_own" ON public.assistant_sessions;
CREATE POLICY "assistant_sessions_insert_own" ON public.assistant_sessions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

DROP POLICY IF EXISTS "assistant_sessions_update_own" ON public.assistant_sessions;
CREATE POLICY "assistant_sessions_update_own" ON public.assistant_sessions
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "assistant_messages_select_own" ON public.assistant_messages;
CREATE POLICY "assistant_messages_select_own" ON public.assistant_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.assistant_sessions s
      WHERE s.id = session_id AND (s.user_id = auth.uid() OR s.user_id IS NULL)
    )
  );

DROP POLICY IF EXISTS "assistant_messages_insert_own" ON public.assistant_messages;
CREATE POLICY "assistant_messages_insert_own" ON public.assistant_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assistant_sessions s
      WHERE s.id = session_id AND (s.user_id = auth.uid() OR s.user_id IS NULL)
    )
  );

DROP POLICY IF EXISTS "assistant_memory_select_own" ON public.assistant_memory_facts;
CREATE POLICY "assistant_memory_select_own" ON public.assistant_memory_facts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "assistant_memory_upsert_own" ON public.assistant_memory_facts;
CREATE POLICY "assistant_memory_upsert_own" ON public.assistant_memory_facts
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON public.assistant_sessions TO authenticated;
GRANT SELECT, INSERT ON public.assistant_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assistant_memory_facts TO authenticated;
GRANT ALL ON public.assistant_sessions TO service_role;
GRANT ALL ON public.assistant_messages TO service_role;
GRANT ALL ON public.assistant_memory_facts TO service_role;
