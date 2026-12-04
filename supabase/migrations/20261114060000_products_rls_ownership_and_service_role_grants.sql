-- =========================================================================
-- Findora AI: Narrow Least-Privilege Grants & RLS for public.products
-- Migration: 20261114060000_products_rls_ownership_and_service_role_grants.sql
--
-- Purpose:
--   Resolves PostgreSQL 42501 ("permission denied for table products") while
--   preserving strict tenant isolation, store approval checks, and existing
--   catalog data. Narrowly scoped to public.products and its direct child /
--   category lookup tables:
--     - public.products
--     - public.product_images
--     - public.product_variants
--     - public.inventory
--     - public.categories / public.taxonomy_categories (SELECT only)
--
-- Why each grant & RLS policy is required:
--   1. Server-side `service_role` needs SELECT, INSERT, UPDATE, DELETE (not
--      just INSERT) on products + child tables because POST /api/products runs
--      an idempotency SELECT, `INSERT ... RETURNING *` (which requires SELECT),
--      child variant/inventory/image inserts, and rollback DELETEs on failure.
--   2. User-scoped `authenticated` access requires BOTH table-level privileges
--      AND matching RLS policies verifying `auth.uid()` owns an approved,
--      active store in `public.stores` (`s.owner_user_id = auth.uid()` AND
--      `s.status = 'approved'` AND `COALESCE(s.is_active, true) = true`).
--      Table grants alone do NOT satisfy RLS authorization.
--   3. `anon` and `PUBLIC` never receive write privileges (`INSERT`, `UPDATE`,
--      `DELETE`, `TRUNCATE`); `anon` SELECT is strictly limited to published,
--      non-archived products belonging to approved, active stores.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 1. Ensure public.stores exposes minimal ownership columns to authenticated
--    for RLS EXISTS checks on products without exposing private store secrets.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'stores'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'owner_user_id'
    ) THEN
      GRANT SELECT (id, owner_user_id, status) ON public.stores TO authenticated;
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'is_active'
      ) THEN
        GRANT SELECT (is_active) ON public.stores TO authenticated;
      END IF;

      -- Ensure authenticated owners can read their own store row inside RLS EXISTS checks
      -- even if 20261114010000 has not been run separately.
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'stores' AND policyname = 'stores_owner_read'
      ) THEN
        CREATE POLICY "stores_owner_read" ON public.stores
          FOR SELECT TO authenticated
          USING (owner_user_id = auth.uid());
      END IF;
    END IF;
  END IF;
END $$;

-- 2. Narrow server-side `service_role` grants, RLS enablement, and sequence access
DO $$
DECLARE
  t TEXT;
  seq_name TEXT;
  col_rec RECORD;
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
      -- Strip any unintended write grants from anon/PUBLIC
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM anon, PUBLIC;', t);

      -- Server-only service_role requires SELECT + INSERT + UPDATE + DELETE
      -- (`INSERT ... RETURNING *` and idempotency checks require SELECT)
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;', t);

      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
      EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_all" ON public.%I;', t, t);
      EXECUTE format(
        'CREATE POLICY "%s_service_role_all" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        t,
        t
      );

      -- Grant sequence usage only on serial/identity columns owned by this table
      FOR col_rec IN
        SELECT column_name
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = t
      LOOP
        seq_name := pg_get_serial_sequence(format('public.%I', t), col_rec.column_name);
        IF seq_name IS NOT NULL THEN
          EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO service_role, authenticated;', seq_name);
        END IF;
      END LOOP;
    END IF;
  END LOOP;

  -- Category lookup tables needed by product creation/mapping (SELECT only)
  FOREACH t IN ARRAY ARRAY['categories', 'taxonomy_categories']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO service_role, authenticated, anon;', t);
    END IF;
  END LOOP;
END $$;

-- 3. Least-privilege public read + authenticated approved-store-owner RLS for public.products
DO $$
DECLARE
  v_has_is_published BOOLEAN := FALSE;
  v_has_is_archived BOOLEAN := FALSE;
  v_has_status BOOLEAN := FALSE;
  v_has_is_demo BOOLEAN := FALSE;
  v_has_is_mock BOOLEAN := FALSE;
  v_has_is_active BOOLEAN := FALSE;
  v_pub_cond TEXT := 'true';
  v_store_active_cond TEXT := 'true';
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'products'
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_published'
    ) INTO v_has_is_published;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_archived'
    ) INTO v_has_is_archived;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'status'
    ) INTO v_has_status;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_demo'
    ) INTO v_has_is_demo;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_mock'
    ) INTO v_has_is_mock;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'is_active'
    ) INTO v_has_is_active;

    IF v_has_is_published THEN
      v_pub_cond := v_pub_cond || ' AND COALESCE(is_published, true) = true';
    END IF;
    IF v_has_is_archived THEN
      v_pub_cond := v_pub_cond || ' AND COALESCE(is_archived, false) = false';
    END IF;
    IF v_has_status THEN
      v_pub_cond := v_pub_cond || ' AND COALESCE(status, ''active'') NOT IN (''draft'', ''archived'')';
    END IF;
    IF v_has_is_demo THEN
      v_pub_cond := v_pub_cond || ' AND COALESCE(is_demo, false) = false';
    END IF;
    IF v_has_is_mock THEN
      v_pub_cond := v_pub_cond || ' AND COALESCE(is_mock, false) = false';
    END IF;

    IF v_has_is_active THEN
      v_store_active_cond := 'COALESCE(s.is_active, true) = true';
    END IF;

    -- Table privileges for public catalog reads and owner-scoped authenticated writes
    GRANT SELECT ON TABLE public.products TO anon;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.products TO authenticated;
    REVOKE DELETE, TRUNCATE ON TABLE public.products FROM authenticated;

    -- Drop any overly permissive or stale product policies if present
    DROP POLICY IF EXISTS "Anyone can view published products" ON public.products;
    DROP POLICY IF EXISTS "products_public_read" ON public.products;
    DROP POLICY IF EXISTS "products_public_select_published" ON public.products;
    DROP POLICY IF EXISTS "products_owner_select" ON public.products;
    DROP POLICY IF EXISTS "products_owner_insert_approved_store" ON public.products;
    DROP POLICY IF EXISTS "products_owner_update_approved_store" ON public.products;

    -- Public & customers can read only published, non-archived, non-demo products from approved stores
    EXECUTE format(
      'CREATE POLICY "products_public_select_published" ON public.products FOR SELECT TO anon, authenticated USING (%s AND EXISTS (SELECT 1 FROM public.stores s WHERE s.id::text = products.store_id::text AND s.status = ''approved'' AND %s));',
      v_pub_cond,
      v_store_active_cond
    );

    -- Store owner can read all products belonging to their own store (including drafts/archived & INSERT RETURNING)
    CREATE POLICY "products_owner_select"
      ON public.products FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id::text = products.store_id::text
            AND s.owner_user_id = auth.uid()
        )
      );

    -- Store owner can INSERT only for an approved, active store they own via auth.uid()
    EXECUTE format(
      'CREATE POLICY "products_owner_insert_approved_store" ON public.products FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL AND store_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.stores s WHERE s.id::text = products.store_id::text AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s));',
      v_store_active_cond
    );

    -- Store owner can UPDATE only products in their approved, active store and cannot move store_id to another store
    EXECUTE format(
      'CREATE POLICY "products_owner_update_approved_store" ON public.products FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.stores s WHERE s.id::text = products.store_id::text AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s)) WITH CHECK (auth.uid() IS NOT NULL AND store_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.stores s WHERE s.id::text = products.store_id::text AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s));',
      v_store_active_cond,
      v_store_active_cond
    );
  END IF;
END $$;

-- 4. Matching tenant-isolated RLS & grants for product_images, product_variants, and inventory
DO $$
DECLARE
  v_has_is_active BOOLEAN := FALSE;
  v_store_active_cond TEXT := 'true';
  v_has_is_published BOOLEAN := FALSE;
  v_has_is_archived BOOLEAN := FALSE;
  v_has_status BOOLEAN := FALSE;
  v_has_is_demo BOOLEAN := FALSE;
  v_has_is_mock BOOLEAN := FALSE;
  v_p_pub_cond TEXT := 'true';
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'is_active'
  ) INTO v_has_is_active;

  IF v_has_is_active THEN
    v_store_active_cond := 'COALESCE(s.is_active, true) = true';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_published'
  ) INTO v_has_is_published;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_archived'
  ) INTO v_has_is_archived;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'status'
  ) INTO v_has_status;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_demo'
  ) INTO v_has_is_demo;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_mock'
  ) INTO v_has_is_mock;

  IF v_has_is_published THEN
    v_p_pub_cond := v_p_pub_cond || ' AND COALESCE(p.is_published, true) = true';
  END IF;
  IF v_has_is_archived THEN
    v_p_pub_cond := v_p_pub_cond || ' AND COALESCE(p.is_archived, false) = false';
  END IF;
  IF v_has_status THEN
    v_p_pub_cond := v_p_pub_cond || ' AND COALESCE(p.status, ''active'') NOT IN (''draft'', ''archived'')';
  END IF;
  IF v_has_is_demo THEN
    v_p_pub_cond := v_p_pub_cond || ' AND COALESCE(p.is_demo, false) = false';
  END IF;
  IF v_has_is_mock THEN
    v_p_pub_cond := v_p_pub_cond || ' AND COALESCE(p.is_mock, false) = false';
  END IF;

  -- product_images
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'product_images') THEN
    GRANT SELECT ON TABLE public.product_images TO anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.product_images TO authenticated;

    DROP POLICY IF EXISTS "product_images_public_select" ON public.product_images;
    DROP POLICY IF EXISTS "product_images_owner_manage" ON public.product_images;

    EXECUTE format(
      'CREATE POLICY "product_images_public_select" ON public.product_images FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = product_images.product_id AND %s AND s.status = ''approved'' AND %s));',
      v_p_pub_cond,
      v_store_active_cond
    );

    EXECUTE format(
      'CREATE POLICY "product_images_owner_manage" ON public.product_images FOR ALL TO authenticated USING (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = product_images.product_id AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s)) WITH CHECK (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = product_images.product_id AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s));',
      v_store_active_cond,
      v_store_active_cond
    );
  END IF;

  -- product_variants
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'product_variants') THEN
    GRANT SELECT ON TABLE public.product_variants TO anon;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.product_variants TO authenticated;
    REVOKE DELETE, TRUNCATE ON TABLE public.product_variants FROM authenticated;

    DROP POLICY IF EXISTS "product_variants_public_select" ON public.product_variants;
    DROP POLICY IF EXISTS "product_variants_owner_manage" ON public.product_variants;

    EXECUTE format(
      'CREATE POLICY "product_variants_public_select" ON public.product_variants FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = product_variants.product_id AND %s AND s.status = ''approved'' AND %s));',
      v_p_pub_cond,
      v_store_active_cond
    );

    EXECUTE format(
      'CREATE POLICY "product_variants_owner_manage" ON public.product_variants FOR ALL TO authenticated USING (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = product_variants.product_id AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s)) WITH CHECK (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = product_variants.product_id AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s));',
      v_store_active_cond,
      v_store_active_cond
    );
  END IF;

  -- inventory
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'inventory' AND column_name = 'product_id'
  ) THEN
    GRANT SELECT ON TABLE public.inventory TO anon;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.inventory TO authenticated;
    REVOKE DELETE, TRUNCATE ON TABLE public.inventory FROM authenticated;

    DROP POLICY IF EXISTS "inventory_public_select" ON public.inventory;
    DROP POLICY IF EXISTS "inventory_owner_manage" ON public.inventory;

    EXECUTE format(
      'CREATE POLICY "inventory_public_select" ON public.inventory FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = inventory.product_id AND %s AND s.status = ''approved'' AND %s));',
      v_p_pub_cond,
      v_store_active_cond
    );

    EXECUTE format(
      'CREATE POLICY "inventory_owner_manage" ON public.inventory FOR ALL TO authenticated USING (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = inventory.product_id AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s)) WITH CHECK (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.products p JOIN public.stores s ON s.id::text = p.store_id::text WHERE p.id = inventory.product_id AND s.owner_user_id = auth.uid() AND s.status = ''approved'' AND %s));',
      v_store_active_cond,
      v_store_active_cond
    );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
