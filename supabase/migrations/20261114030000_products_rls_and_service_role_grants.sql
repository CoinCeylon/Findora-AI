-- =========================================================================
-- Findora AI: Minimal Least-Privilege Service-Role Grants for Products
-- Migration: 20261114030000_products_rls_and_service_role_grants.sql
--
-- Scope & Security Guarantees:
--   1. Strictly scoped to server-side `service_role` on `public.products` and
--      its direct child/category lookup tables used by /api/products:
--        - public.products (SELECT, INSERT, UPDATE, DELETE)
--        - public.product_images (SELECT, INSERT, UPDATE, DELETE)
--        - public.product_variants (SELECT, INSERT, UPDATE, DELETE)
--        - public.inventory (SELECT, INSERT, UPDATE, DELETE)
--        - public.taxonomy_categories / public.categories (SELECT)
--   2. Does NOT grant CRUD on all tables, routines, future tables, profiles,
--      orders, audit_logs, service_bookings, or other private records.
--   3. Does NOT grant write privileges to `anon`, `authenticated`, or `PUBLIC`.
--   4. Preserves all existing public published-product SELECT policies and
--      tenant isolation policies untouched.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'products',
    'product_images',
    'product_variants',
    'inventory'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;', t);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
      EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_all" ON public.%I;', t, t);
      EXECUTE format(
        'CREATE POLICY "%s_service_role_all" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        t,
        t
      );
    END IF;
  END LOOP;

  FOREACH t IN ARRAY ARRAY[
    'taxonomy_categories',
    'categories'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO service_role;', t);
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
