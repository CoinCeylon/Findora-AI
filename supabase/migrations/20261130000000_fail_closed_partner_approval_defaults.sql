-- Findora: fail closed for newly created partner accounts.
-- Customer accounts are explicitly marked approved by the Auth trigger;
-- store/provider/driver accounts must receive explicit approval from the
-- trusted review flow before they can access a dashboard.
-- This migration changes defaults only and does not rewrite existing accounts.

BEGIN;

DO $migration$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM information_schema.columns AS c
       WHERE c.table_schema = 'public'
         AND c.table_name = 'profiles'
         AND c.column_name = 'approval_status'
     ) THEN
    ALTER TABLE public.profiles
      ALTER COLUMN approval_status SET DEFAULT 'pending';
    COMMENT ON COLUMN public.profiles.approval_status IS
      'Defaults to pending. Auth signup must explicitly set customers approved; partner access requires an explicit trusted approval decision.';
  END IF;
END
$migration$;

NOTIFY pgrst, 'reload schema';

COMMIT;
