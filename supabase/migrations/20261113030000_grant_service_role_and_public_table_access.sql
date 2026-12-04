-- Additive migration: Grant service_role, authenticated, and anon table privileges
-- Resolves PostgreSQL 42501 "permission denied for table ..." errors on public marketplace tables.
BEGIN;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO service_role;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'stores',
    'products',
    'product_images',
    'product_variants',
    'inventory',
    'categories',
    'taxonomy_categories',
    'service_providers',
    'service_listings',
    'job_postings',
    'education_classes',
    'content_sections',
    'traditional_medicine_knowledge',
    'human_diseases',
    'crop_health_references'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO anon, authenticated;', t);
      EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role;', t);
    END IF;
  END LOOP;

  FOREACH t IN ARRAY ARRAY[
    'profiles',
    'store_admin_profiles',
    'customer_profiles',
    'user_roles',
    'orders',
    'order_items',
    'pos_orders',
    'pos_order_items',
    'service_bookings',
    'trip_plans',
    'ride_bookings',
    'driver_profiles',
    'audit_logs',
    'category_suggestions',
    'crop_health_assessments',
    'store_deletion_jobs'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);
      EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role;', t);
    END IF;
  END LOOP;
END $$;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON ROUTINES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
