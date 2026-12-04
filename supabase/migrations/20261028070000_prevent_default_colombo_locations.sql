-- Remove database defaults that can silently assign Colombo when a store has
-- not saved an explicit map pin. Existing records are intentionally preserved;
-- merchants should confirm and save the pin in Store Location settings.
BEGIN;

DO $$
DECLARE
  v_table_name TEXT;
  v_column_name TEXT;
  target_tables TEXT[] := ARRAY['stores', 'profiles'];
  coordinate_columns TEXT[] := ARRAY['latitude', 'longitude', 'geo_lat', 'geo_lng'];
  location_columns TEXT[] := ARRAY[
    'city', 'requested_store_city', 'postal_code', 'delivery_postal_code',
    'formatted_address', 'delivery_locality'
  ];
BEGIN
  FOREACH v_table_name IN ARRAY target_tables LOOP
    IF to_regclass(format('public.%I', v_table_name)) IS NULL THEN
      CONTINUE;
    END IF;

    FOREACH v_column_name IN ARRAY coordinate_columns LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.columns c
        WHERE c.table_schema = 'public'
          AND c.table_name = v_table_name
          AND c.column_name = v_column_name
      ) THEN
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT', v_table_name, v_column_name);
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', v_table_name, v_column_name);
      END IF;
    END LOOP;

    FOREACH v_column_name IN ARRAY location_columns LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.columns c
        WHERE c.table_schema = 'public'
          AND c.table_name = v_table_name
          AND c.column_name = v_column_name
      ) THEN
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT', v_table_name, v_column_name);
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;