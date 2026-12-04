-- Narrow, additive permissions for the server-side Master Admin approval flow.
-- This does not grant browser roles access and does not change approval policies.
BEGIN;

GRANT USAGE ON SCHEMA public TO service_role;

DO $migration$
DECLARE
  v_target_table text;
  v_sequence_name text;
BEGIN
  FOREACH v_target_table IN ARRAY ARRAY[
    'profiles',
    'service_providers',
    'driver_profiles',
    'stores',
    'store_admin_profiles'
  ] LOOP
    IF to_regclass(format('public.%I', v_target_table)) IS NOT NULL THEN
      EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role',
        v_target_table
      );

      -- Existing RLS policies are left untouched. service_role is server-only
      -- and has BYPASSRLS; this migration only ensures the required SQL grants.
      FOR v_sequence_name IN
        SELECT pg_get_serial_sequence(format('public.%I', v_target_table), c.column_name)
        FROM information_schema.columns AS c
        WHERE c.table_schema = 'public' AND c.table_name = v_target_table
      LOOP
        IF v_sequence_name IS NOT NULL THEN
          EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO service_role', v_sequence_name);
        END IF;
      END LOOP;
    END IF;
  END LOOP;
END
$migration$;

NOTIFY pgrst, 'reload schema';
COMMIT;
