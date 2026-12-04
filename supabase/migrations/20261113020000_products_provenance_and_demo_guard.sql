-- Additive migration: Explicit provenance tracking and production guard against demo/mock/test/seed products
BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_mock BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS provenance TEXT NOT NULL DEFAULT 'merchant_portal';

-- Backfill provenance cleanly from existing source column for non-mock production rows
UPDATE public.products
SET provenance = source
WHERE source IS NOT NULL
  AND source <> ''
  AND provenance = 'merchant_portal'
  AND LOWER(source) IN ('supabase', 'shopify', 'csv_import', 'admin_manual', 'merchant_portal');

-- Prevent demo, mock, test, or seed fixtures from entering production public.products
CREATE OR REPLACE FUNCTION public.guard_production_products_against_demo_fixtures()
RETURNS TRIGGER AS $$
DECLARE
  v_provenance TEXT := LOWER(COALESCE(NEW.provenance, ''));
  v_source TEXT := LOWER(COALESCE(NEW.source, ''));
BEGIN
  IF NEW.is_demo IS TRUE
     OR NEW.is_mock IS TRUE
     OR v_provenance IN ('demo', 'demo_fixture', 'mock', 'mock_fixture', 'test', 'test_fixture', 'seed')
     OR v_source IN ('demo', 'demo_fixture', 'mock', 'mock_fixture', 'test', 'test_fixture', 'seed') THEN
    RAISE EXCEPTION 'Demo, mock, test, or seed fixtures cannot be written to production public.products (provenance=%, source=%).',
      NEW.provenance, NEW.source
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_production_products_against_demo_fixtures ON public.products;

CREATE TRIGGER trg_guard_production_products_against_demo_fixtures
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_production_products_against_demo_fixtures();

CREATE INDEX IF NOT EXISTS idx_products_production_listing
  ON public.products (status, is_published, is_demo, is_mock);

COMMENT ON COLUMN public.products.is_demo IS
  'Explicit demo fixture flag. Always false in production public.products.';
COMMENT ON COLUMN public.products.is_mock IS
  'Explicit mock fixture flag. Always false in production public.products.';
COMMENT ON COLUMN public.products.provenance IS
  'Origin of the product record (e.g., merchant_portal, shopify, csv_import, admin_manual, supabase).';

NOTIFY pgrst, 'reload schema';
COMMIT;
