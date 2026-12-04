-- Fix Master Admin application lookup/approval access to public.profiles.
-- Narrow server-only privileges; this does not grant profile access to anon.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION 'Required table public.profiles does not exist. Create/restore the profile table before applying this migration.';
  END IF;
END;
$$;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_service_role_approval_select" ON public.profiles;
CREATE POLICY "profiles_service_role_approval_select"
  ON public.profiles FOR SELECT TO service_role USING (true);

DROP POLICY IF EXISTS "profiles_service_role_approval_insert" ON public.profiles;
CREATE POLICY "profiles_service_role_approval_insert"
  ON public.profiles FOR INSERT TO service_role WITH CHECK (true);

DROP POLICY IF EXISTS "profiles_service_role_approval_update" ON public.profiles;
CREATE POLICY "profiles_service_role_approval_update"
  ON public.profiles FOR UPDATE TO service_role USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
COMMIT;
