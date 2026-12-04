-- =========================================================================
-- Findora AI: Consolidated Least-Privilege Grants, Sequence Access & RLS
-- Migration: 20261114050000_least_privilege_marketplace_and_orders_grants.sql
--
-- Purpose:
--   Resolves PostgreSQL 42501 permission denied errors for server-side
--   `service_role` operations on confirmed marketplace, product, order,
--   provider, education, job, profile, and audit-log tables while preserving
--   strict tenant isolation and least privilege.
--
-- Security Guarantees:
--   1. Explicitly grants schema usage and per-table privileges ONLY to the
--      enumerated tables below for `service_role`. Never uses `ALL TABLES`,
--      `ALL SEQUENCES`, or `ALTER DEFAULT PRIVILEGES ... TO anon, authenticated`.
--   2. Does NOT grant write privileges (`INSERT`, `UPDATE`, `DELETE`) or
--      `USING (true)` write policies to `anon`, `authenticated`, or `PUBLIC`.
--   3. Removes overly permissive `USING (true)` authenticated policies from
--      `public.pos_orders` and `public.pos_order_items`.
--   4. Scopes `authenticated` `SELECT` on `orders` / `order_items` strictly to
--      the signed-in user's own Auth UUID (`auth.uid()`).
--   5. Adds additive compatibility columns on `public.audit_logs` only if
--      missing, preserving all existing data and constraints.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role;

-- 1. Revoke any overly permissive privileges previously granted to anon/authenticated
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'stores',
    'profiles',
    'store_admin_profiles',
    'customer_profiles',
    'user_roles',
    'products',
    'product_images',
    'product_variants',
    'inventory',
    'service_providers',
    'service_listings',
    'service_bookings',
    'orders',
    'order_items',
    'pos_orders',
    'pos_order_items',
    'education_classes',
    'education_enrollments',
    'job_postings',
    'job_applications',
    'audit_logs',
    'platform_settings'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM anon, PUBLIC;', t);
    END IF;
  END LOOP;

  -- Restrict sensitive internal/financial/audit tables from direct authenticated writes
  FOREACH t IN ARRAY ARRAY[
    'stores',
    'products',
    'product_images',
    'product_variants',
    'inventory',
    'service_providers',
    'service_listings',
    'orders',
    'order_items',
    'pos_orders',
    'pos_order_items',
    'education_classes',
    'job_postings',
    'audit_logs',
    'platform_settings',
    'user_roles'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM authenticated;', t);
    END IF;
  END LOOP;
END $$;

-- 2. Remove dangerous permissive `USING (true)` policies for authenticated on POS tables
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pos_orders') THEN
    DROP POLICY IF EXISTS "Staff can view store pos orders" ON public.pos_orders;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pos_order_items') THEN
    DROP POLICY IF EXISTS "Staff can view pos items" ON public.pos_order_items;
  END IF;
END $$;

-- 3. Grant explicit server-side `service_role` access + service_role RLS policy on enumerated tables
DO $$
DECLARE
  t TEXT;
  seq_name TEXT;
  col_rec RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles',
    'store_admin_profiles',
    'customer_profiles',
    'user_roles',
    'stores',
    'products',
    'product_images',
    'product_variants',
    'inventory',
    'taxonomy_categories',
    'categories',
    'service_providers',
    'service_listings',
    'service_bookings',
    'orders',
    'order_items',
    'pos_orders',
    'pos_order_items',
    'education_classes',
    'education_enrollments',
    'job_postings',
    'job_applications',
    'audit_logs',
    'platform_settings',
    'content_sections'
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

      -- Grant sequence usage only for identity/serial sequences owned by this table
      FOR col_rec IN
        SELECT column_name
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = t
      LOOP
        seq_name := pg_get_serial_sequence(format('public.%I', t), col_rec.column_name);
        IF seq_name IS NOT NULL THEN
          EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO service_role;', seq_name);
        END IF;
      END LOOP;
    END IF;
  END LOOP;
END $$;

-- 4. Least-privilege customer order visibility for authenticated users (own orders only)
DO $$
DECLARE
  has_user_id BOOLEAN;
  has_customer_user_id BOOLEAN;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'orders') THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'user_id'
    ) INTO has_user_id;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'customer_user_id'
    ) INTO has_customer_user_id;

    GRANT SELECT ON TABLE public.orders TO authenticated;
    DROP POLICY IF EXISTS "orders_customer_select_own" ON public.orders;

    IF has_user_id AND has_customer_user_id THEN
      CREATE POLICY "orders_customer_select_own"
        ON public.orders FOR SELECT TO authenticated
        USING (auth.uid() IS NOT NULL AND (user_id = auth.uid() OR customer_user_id = auth.uid()));
    ELSIF has_user_id THEN
      CREATE POLICY "orders_customer_select_own"
        ON public.orders FOR SELECT TO authenticated
        USING (auth.uid() IS NOT NULL AND user_id = auth.uid());
    ELSIF has_customer_user_id THEN
      CREATE POLICY "orders_customer_select_own"
        ON public.orders FOR SELECT TO authenticated
        USING (auth.uid() IS NOT NULL AND customer_user_id = auth.uid());
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_items') THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'user_id'
    ) INTO has_user_id;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'customer_user_id'
    ) INTO has_customer_user_id;

    GRANT SELECT ON TABLE public.order_items TO authenticated;
    DROP POLICY IF EXISTS "order_items_customer_select_own" ON public.order_items;

    IF has_user_id AND has_customer_user_id THEN
      CREATE POLICY "order_items_customer_select_own"
        ON public.order_items FOR SELECT TO authenticated
        USING (
          auth.uid() IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.id = order_id AND (o.user_id = auth.uid() OR o.customer_user_id = auth.uid())
          )
        );
    ELSIF has_user_id THEN
      CREATE POLICY "order_items_customer_select_own"
        ON public.order_items FOR SELECT TO authenticated
        USING (
          auth.uid() IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.id = order_id AND o.user_id = auth.uid()
          )
        );
    ELSIF has_customer_user_id THEN
      CREATE POLICY "order_items_customer_select_own"
        ON public.order_items FOR SELECT TO authenticated
        USING (
          auth.uid() IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.id = order_id AND o.customer_user_id = auth.uid()
          )
        );
    END IF;
  END IF;
END $$;

-- 5. Additive audit_logs schema compatibility (preserves existing rows & supports metadata + entity_table)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'audit_logs') THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'entity_type'
    ) THEN
      ALTER TABLE public.audit_logs ALTER COLUMN entity_type SET DEFAULT 'products';
    END IF;
    ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS entity_table TEXT DEFAULT 'products';
    ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS store_id TEXT;
    ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS old_state JSONB DEFAULT '{}'::jsonb;
    ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS new_state JSONB DEFAULT '{}'::jsonb;
    ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
