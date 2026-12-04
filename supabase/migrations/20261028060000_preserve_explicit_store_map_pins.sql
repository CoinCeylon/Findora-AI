-- Store coordinates come only from an explicitly selected map pin.
-- Remove legacy database defaults without rewriting existing store rows.
DO $$
DECLARE
  coordinate_column TEXT;
BEGIN
  FOREACH coordinate_column IN ARRAY ARRAY['latitude', 'longitude', 'geo_lat', 'geo_lng'] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'stores'
        AND column_name = coordinate_column
    ) THEN
      EXECUTE format('ALTER TABLE public.stores ALTER COLUMN %I DROP DEFAULT', coordinate_column);
    END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';