-- One-time Supabase SQL Editor repair for the Findora maintenance controls.
-- Creates the dedicated maintenance tables, grants only required access,
-- enables Realtime for the public status row, and restores normal operation.
BEGIN;

CREATE TABLE IF NOT EXISTS public.platform_maintenance (
  id text PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  is_enabled boolean NOT NULL DEFAULT false,
  message text NOT NULL DEFAULT 'We are performing scheduled maintenance. Please try again soon.',
  estimated_return_time timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_maintenance (id)
VALUES ('global')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.platform_maintenance_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  action text NOT NULL CHECK (action IN ('enable', 'disable')),
  message text NOT NULL,
  estimated_return_time timestamptz,
  performed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  performed_by_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_maintenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_maintenance_audit ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.platform_maintenance FROM PUBLIC;
REVOKE ALL ON TABLE public.platform_maintenance_audit FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON TABLE public.platform_maintenance TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_maintenance TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_maintenance_audit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.platform_maintenance_audit_id_seq TO service_role;

DROP POLICY IF EXISTS platform_maintenance_public_read ON public.platform_maintenance;
CREATE POLICY platform_maintenance_public_read
  ON public.platform_maintenance FOR SELECT TO anon, authenticated
  USING (id = 'global');

DROP POLICY IF EXISTS platform_maintenance_service_role_all ON public.platform_maintenance;
CREATE POLICY platform_maintenance_service_role_all
  ON public.platform_maintenance FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS platform_maintenance_audit_service_role_all ON public.platform_maintenance_audit;
CREATE POLICY platform_maintenance_audit_service_role_all
  ON public.platform_maintenance_audit FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- Restore the public site immediately. The Master Admin can enable it again later.
UPDATE public.platform_maintenance
   SET is_enabled = false,
       estimated_return_time = NULL,
       updated_at = now()
 WHERE id = 'global';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'platform_maintenance'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_maintenance;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
