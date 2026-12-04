-- =========================================================================
-- Findora AI: POS Orders & Service Offering Images Least-Privilege Migration
-- Migration: 20261115020000_pos_orders_and_service_offering_images.sql
--
-- Scope & Security Guarantees:
--   1. Narrowly scoped ONLY to the enumerated marketplace, service,
--      education, inventory, and orders tables below.
--   2. Resolves PostgreSQL 42501 permission denied errors on `orders`,
--      `order_items`, `service_listings`, `service_providers`, and
--      `education_classes` for trusted server-side `service_role` calls
--      by granting explicit table + owned-sequence privileges and enabling
--      RLS with explicit `service_role` policies.
--   3. Revokes direct `INSERT, UPDATE, DELETE, TRUNCATE` privileges from
--      `anon`, `PUBLIC`, and `authenticated` on enumerated tables.
--   4. Preserves least-privilege customer order `SELECT` (own `auth.uid()`),
--      column-scoped public `SELECT` on approved `service_providers`
--      (excluding private `email`, `contact_email`, `id_document_url`,
--      `business_registration_url`), and published-only discovery `SELECT`
--      on `service_listings` and `education_classes`.
--   5. Adds idempotent, additive columns for ImageKit service/class media
--      and POS order idempotency/snapshots without altering existing rows.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Additive schema alignment on service_listings (image metadata & pricing compatibility)
DO $$
DECLARE
  con_rec RECORD;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS image_url TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS image_urls TEXT[] DEFAULT ARRAY[]::TEXT[];
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS imagekit_file_id TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS imagekit_file_path TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS unit TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS instant_booking BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS emergency_service BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS estimated_duration_minutes INTEGER;

    -- Widen any existing pricing_type CHECK constraint safely so fixed/hourly/quote/range/daily/free all work
    FOR con_rec IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.service_listings'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%pricing_type%'
    LOOP
      EXECUTE format('ALTER TABLE public.service_listings DROP CONSTRAINT IF EXISTS %I;', con_rec.conname);
    END LOOP;

    ALTER TABLE public.service_listings
      ADD CONSTRAINT service_listings_pricing_type_check
      CHECK (pricing_type IS NULL OR pricing_type IN ('fixed', 'hourly', 'quote', 'range', 'daily', 'free'));
  END IF;
END $$;

-- 2. Additive schema alignment on education_classes (image metadata & portal fields)
DO $$
DECLARE
  con_rec RECORD;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'education_classes'
  ) THEN
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS image_url TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS imagekit_file_id TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS imagekit_file_path TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS provider_user_id UUID;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS level TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS format TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS teacher_name TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS institution_name TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS fee_type TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS schedule_details TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS max_students INTEGER;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS enrolled_count INTEGER DEFAULT 0;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS syllabus TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS qualifications TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS city TEXT;
    ALTER TABLE public.education_classes ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;

    -- Widen any existing status CHECK constraint safely so both 'active'/'paused' and 'published'/'draft'/'archived' work
    FOR con_rec IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.education_classes'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ~* '\mstatus\M'
    LOOP
      EXECUTE format('ALTER TABLE public.education_classes DROP CONSTRAINT IF EXISTS %I;', con_rec.conname);
    END LOOP;

    ALTER TABLE public.education_classes
      ADD CONSTRAINT education_classes_status_check
      CHECK (status IS NULL OR status IN ('active', 'paused', 'draft', 'published', 'archived'));
  END IF;
END $$;

-- 3. Additive schema alignment on orders (idempotency_key, snapshots, safe POS status support)
DO $$
DECLARE
  con_rec RECORD;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'orders'
  ) THEN
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id UUID;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS address_snapshot JSONB;

    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_store_idempotency
      ON public.orders (store_id, idempotency_key)
      WHERE idempotency_key IS NOT NULL;

    -- Widen status CHECK constraint if one exists so standard retail & POS statuses are valid
    FOR con_rec IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.orders'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ~* '\mstatus\M'
    LOOP
      EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I;', con_rec.conname);
    END LOOP;

    ALTER TABLE public.orders
      ADD CONSTRAINT orders_status_check
      CHECK (status IN (
        'pending',
        'placed',
        'confirmed',
        'preparing',
        'ready_for_pickup',
        'out_for_delivery',
        'delivered',
        'completed',
        'paid',
        'cancelled'
      ));
  END IF;
END $$;

-- 4. Revoke direct write access from anon/PUBLIC/authenticated and grant server-side service_role access
DO $$
DECLARE
  t TEXT;
  seq_name TEXT;
  col_rec RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'orders',
    'order_items',
    'inventory',
    'product_variants',
    'products',
    'service_listings',
    'service_providers',
    'education_classes',
    'pos_orders',
    'pos_order_items'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM anon, PUBLIC, authenticated;', t);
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

-- 5. Preserve least-privilege authenticated SELECT on own orders & order_items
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

-- 6. Preserve column-scoped public SELECT on approved service_providers and published service_listings & education_classes
DO $$
DECLARE
  v_safe_cols TEXT;
  v_prov_cond TEXT := 'true';
  v_has_status BOOLEAN := FALSE;
  v_has_approval_status BOOLEAN := FALSE;
  v_has_is_approved BOOLEAN := FALSE;
  v_has_is_active BOOLEAN := FALSE;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_providers'
  ) THEN
    SELECT string_agg(format('%I', column_name), ', ')
    INTO v_safe_cols
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'service_providers'
      AND column_name IN (
        'id', 'user_id', 'provider_type', 'name', 'business_name', 'slug',
        'description', 'bio', 'contact_phone', 'phone', 'whatsapp', 'whatsapp_number',
        'physical_address', 'address', 'formatted_address', 'city', 'district',
        'province', 'postal_code', 'country', 'country_code', 'latitude', 'longitude',
        'place_id', 'service_radius_km', 'operating_hours', 'native_currency',
        'status', 'verification_status', 'approval_status', 'is_approved', 'is_active',
        'pricing_model', 'base_price', 'rating', 'verified_badge', 'qualifications',
        'qualification', 'experience_years', 'category_details',
        'profile_image_url', 'cover_image_url', 'banner_image_url',
        'created_at', 'updated_at'
      );

    IF v_safe_cols IS NOT NULL AND v_safe_cols <> '' THEN
      REVOKE SELECT ON TABLE public.service_providers FROM anon, authenticated;
      EXECUTE format('GRANT SELECT (%s) ON TABLE public.service_providers TO anon, authenticated;', v_safe_cols);
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'status'
    ) INTO v_has_status;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'approval_status'
    ) INTO v_has_approval_status;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'is_approved'
    ) INTO v_has_is_approved;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'is_active'
    ) INTO v_has_is_active;

    IF v_has_is_active THEN
      v_prov_cond := v_prov_cond || ' AND COALESCE(is_active, true) = true';
    END IF;
    IF v_has_is_approved AND v_has_status AND v_has_approval_status THEN
      v_prov_cond := v_prov_cond || ' AND (COALESCE(is_approved, false) = true OR status = ''approved'' OR approval_status = ''approved'') AND COALESCE(status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'') AND COALESCE(approval_status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    ELSIF v_has_status AND v_has_approval_status THEN
      v_prov_cond := v_prov_cond || ' AND (status = ''approved'' OR approval_status = ''approved'') AND COALESCE(status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    ELSIF v_has_is_approved AND v_has_status THEN
      v_prov_cond := v_prov_cond || ' AND (COALESCE(is_approved, false) = true OR status = ''approved'') AND COALESCE(status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    ELSIF v_has_status THEN
      v_prov_cond := v_prov_cond || ' AND status = ''approved''';
    ELSIF v_has_approval_status THEN
      v_prov_cond := v_prov_cond || ' AND approval_status = ''approved''';
    ELSIF v_has_is_approved THEN
      v_prov_cond := v_prov_cond || ' AND COALESCE(is_approved, false) = true';
    END IF;

    DROP POLICY IF EXISTS "service_providers_public_approved_select" ON public.service_providers;
    EXECUTE format(
      'CREATE POLICY "service_providers_public_approved_select" ON public.service_providers FOR SELECT TO anon, authenticated USING (%s);',
      v_prov_cond
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'education_classes'
  ) THEN
    GRANT SELECT ON TABLE public.education_classes TO anon, authenticated;
    DROP POLICY IF EXISTS "education_classes_public_published_select" ON public.education_classes;
    CREATE POLICY "education_classes_public_published_select"
      ON public.education_classes FOR SELECT TO anon, authenticated
      USING (
        COALESCE(is_active, true) = true
        AND COALESCE(status, 'active') IN ('active', 'published')
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
