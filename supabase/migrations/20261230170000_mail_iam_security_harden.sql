-- Mail reply-to, email_log insert lock, QR upload ownership, admin_users revoke.

ALTER TABLE public.mail_outbox
  ADD COLUMN IF NOT EXISTS reply_to text;

DROP POLICY IF EXISTS "service_insert_email_log" ON public.email_log;
CREATE POLICY "service_insert_email_log" ON public.email_log
  FOR INSERT TO service_role
  WITH CHECK (true);

DO $$
BEGIN
  IF to_regclass('storage.objects') IS NOT NULL THEN
    DROP POLICY IF EXISTS "auth_upload_qr_uploads" ON storage.objects;
    CREATE POLICY "auth_upload_qr_uploads" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'qr-uploads'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'qr-uploads policy skipped';
END $$;

REVOKE ALL ON TABLE public.admin_users FROM anon, authenticated;
GRANT ALL ON TABLE public.admin_users TO postgres, service_role, authenticator;
