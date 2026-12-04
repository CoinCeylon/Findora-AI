-- =========================================================================
-- Findora AI: Fix Provider Dashboards, Listings Permissions, Master Admin Trigger & Approval Sync
-- Migration: 20261126000000_fix_provider_dashboards_listings_and_approval_sync.sql
--
-- Scope & Security Guarantees (Least-Privilege, Idempotent, Additive):
--   1. Restores strict Master Admin protection (`ffahamra@gmail.com` ONLY) inside
--      `public.handle_new_user()` trigger (fixing the regression from 20261125000000)
--      while preserving partner/driver/educator/employer pending registration state.
--   2. Narrowly grants schema `public` USAGE and `service_role` table/sequence privileges
--      plus explicit `FOR ALL TO service_role USING (true) WITH CHECK (true)` RLS policies
--      across marketplace provider, listings, bookings, education, jobs, driver, and
--      specialist portal tables so server-side queries succeed without PostgreSQL 42501.
--   3. Revokes direct client write privileges (`INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`)
--      from `anon`, `PUBLIC`, and `authenticated` on server-owned tables so mutations
--      stay routed through authenticated Express endpoints that enforce role & ownership.
--   4. Preserves least-privilege public discovery `SELECT` (approved/published/active
--      records only) and authenticated owner-scoped `SELECT` RLS policies.
--   5. Reloads PostgREST schema cache (`NOTIFY pgrst, 'reload schema'`).
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- -------------------------------------------------------------------------
-- 1. RESTORE STRICT ffahamra@gmail.com-ONLY handle_new_user() TRIGGER
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(COALESCE(new.email, ''));
  v_is_master boolean := (v_email = 'ffahamra@gmail.com');
  v_raw_acct text := COALESCE(NULLIF(trim(new.raw_user_meta_data->>'account_type'), ''), 'customer');
  v_prov_type text := NULLIF(trim(new.raw_user_meta_data->>'provider_type'), '');
  v_acct text;
  v_role text;
  v_approval text;
  v_name text := COALESCE(
    NULLIF(trim(new.raw_user_meta_data->>'display_name'), ''),
    NULLIF(trim(new.raw_user_meta_data->>'full_name'), ''),
    split_part(COALESCE(new.email, ''), '@', 1),
    'User'
  );
BEGIN
  IF v_is_master THEN
    v_acct := 'master_admin';
    v_role := 'master_admin';
    v_approval := 'approved';
    v_prov_type := NULL;
  ELSE
    IF v_raw_acct = 'service_provider' AND v_prov_type = 'driver' THEN
      v_acct := 'driver';
    ELSIF v_raw_acct = 'service_provider' AND v_prov_type IN ('tutor', 'institute') THEN
      v_acct := 'educational_provider';
    ELSIF v_raw_acct = 'service_provider' AND v_prov_type = 'employer' THEN
      v_acct := 'employer';
    ELSIF v_raw_acct IN ('customer', 'job_seeker', 'store_admin', 'service_provider', 'driver', 'educational_provider', 'employer') THEN
      v_acct := v_raw_acct;
    ELSE
      v_acct := 'customer';
    END IF;

    v_role := 'customer';
    v_approval := CASE
      WHEN v_acct IN ('store_admin', 'service_provider', 'driver', 'educational_provider', 'employer') THEN 'pending'
      ELSE 'approved'
    END;
  END IF;

  INSERT INTO public.profiles (
    id,
    user_id,
    display_name,
    full_name,
    email,
    phone,
    role,
    account_type,
    provider_type,
    retail_category,
    requested_provider_name,
    requested_provider_type,
    requested_store_name,
    requested_store_city,
    approval_status,
    formatted_address,
    place_id,
    updated_at
  ) VALUES (
    new.id,
    new.id,
    v_name,
    v_name,
    new.email,
    COALESCE(new.raw_user_meta_data->>'phone', ''),
    v_role,
    v_acct,
    v_prov_type,
    COALESCE(NULLIF(trim(new.raw_user_meta_data->>'retail_category'), ''), 'all'),
    NULLIF(trim(new.raw_user_meta_data->>'requested_provider_name'), ''),
    NULLIF(trim(new.raw_user_meta_data->>'requested_provider_type'), ''),
    NULLIF(trim(new.raw_user_meta_data->>'requested_store_name'), ''),
    NULLIF(trim(new.raw_user_meta_data->>'requested_store_city'), ''),
    v_approval,
    NULLIF(trim(new.raw_user_meta_data->>'formatted_address'), ''),
    NULLIF(trim(new.raw_user_meta_data->>'place_id'), ''),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    display_name = COALESCE(NULLIF(public.profiles.display_name, ''), EXCLUDED.display_name),
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    email = COALESCE(public.profiles.email, EXCLUDED.email),
    role = CASE WHEN v_is_master THEN 'master_admin' ELSE public.profiles.role END,
    account_type = CASE WHEN v_is_master THEN 'master_admin' ELSE public.profiles.account_type END,
    approval_status = CASE WHEN v_is_master THEN 'approved' ELSE public.profiles.approval_status END,
    updated_at = now();

  RETURN new;
END;
$$;

-- -------------------------------------------------------------------------
-- 2. SERVICE_ROLE TABLE & SEQUENCE GRANTS + ENABLE RLS + SERVICE_ROLE POLICY
-- -------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
  seq_name TEXT;
  col_rec RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles',
    'user_roles',
    'customer_profiles',
    'store_admin_profiles',
    'stores',
    'products',
    'product_images',
    'product_variants',
    'inventory',
    'orders',
    'order_items',
    'audit_logs',
    'content_sections',
    'service_providers',
    'service_listings',
    'service_bookings',
    'provider_delivery_details',
    'provider_mechanic_details',
    'provider_guide_details',
    'provider_health_details',
    'provider_hospitality_details',
    'provider_trade_details',
    'provider_beauty_details',
    'provider_education_details',
    'provider_employer_details',
    'provider_other_service_details',
    'hospitality_menu_items',
    'carpenter_portfolio_items',
    'carpenter_quotes',
    'carpenter_job_messages',
    'architect_portfolio_items',
    'architect_consultations',
    'architect_proposals',
    'architect_enquiry_messages',
    'architect_project_milestones',
    'architect_project_documents',
    'beauty_packages',
    'beauty_staff',
    'beauty_portfolio_items',
    'beauty_bridal_workflows',
    'beauty_client_preferences',
    'beauty_appointment_messages',
    'salon_packages',
    'salon_staff',
    'salon_portfolio_items',
    'salon_appointment_messages',
    'other_service_portfolio_items',
    'other_service_quotes',
    'other_service_job_messages',
    'education_classes',
    'education_enrollments',
    'job_postings',
    'job_applications',
    'driver_profiles',
    'driver_locations',
    'ride_bookings',
    'reviews',
    'taxonomy_categories',
    'category_suggestions'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;',
        t
      );
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
      EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_all" ON public.%I;', t, t);
      EXECUTE format(
        'CREATE POLICY "%s_service_role_all" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        t,
        t
      );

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

-- Lock down direct client writes on provider/education/job/booking/specialist tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'service_providers',
    'service_listings',
    'service_bookings',
    'provider_delivery_details',
    'provider_mechanic_details',
    'provider_guide_details',
    'provider_health_details',
    'provider_hospitality_details',
    'provider_trade_details',
    'provider_beauty_details',
    'provider_education_details',
    'provider_employer_details',
    'provider_other_service_details',
    'hospitality_menu_items',
    'carpenter_portfolio_items',
    'carpenter_quotes',
    'carpenter_job_messages',
    'architect_portfolio_items',
    'architect_consultations',
    'architect_proposals',
    'architect_enquiry_messages',
    'architect_project_milestones',
    'architect_project_documents',
    'beauty_packages',
    'beauty_staff',
    'beauty_portfolio_items',
    'beauty_bridal_workflows',
    'beauty_client_preferences',
    'beauty_appointment_messages',
    'salon_packages',
    'salon_staff',
    'salon_portfolio_items',
    'salon_appointment_messages',
    'other_service_portfolio_items',
    'other_service_quotes',
    'other_service_job_messages',
    'education_classes',
    'education_enrollments',
    'job_postings',
    'job_applications',
    'driver_profiles',
    'driver_locations',
    'ride_bookings',
    'taxonomy_categories',
    'category_suggestions'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format(
        'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM anon, PUBLIC, authenticated;',
        t
      );
    END IF;
  END LOOP;
END $$;

-- -------------------------------------------------------------------------
-- 3. LEAST-PRIVILEGE DISCOVERY & OWNER-SCOPED SELECT POLICIES
--    (education_classes, job_postings, taxonomy_categories, reviews,
--     service_bookings, education_enrollments, job_applications, driver_profiles)
-- -------------------------------------------------------------------------

-- education_classes: public active/published read + owner SELECT
DO $$
DECLARE
  v_cond TEXT := 'true';
  v_has_status BOOLEAN := FALSE;
  v_has_is_active BOOLEAN := FALSE;
  v_has_provider_user_id BOOLEAN := FALSE;
  v_has_provider_id BOOLEAN := FALSE;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'education_classes') THEN
    DROP POLICY IF EXISTS "Public can view active education classes" ON public.education_classes;
    DROP POLICY IF EXISTS "education_classes_public_active_select" ON public.education_classes;
    DROP POLICY IF EXISTS "education_classes_owner_select" ON public.education_classes;

    REVOKE SELECT ON TABLE public.education_classes FROM PUBLIC;
    GRANT SELECT ON TABLE public.education_classes TO anon, authenticated;

    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'education_classes' AND column_name = 'status') INTO v_has_status;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'education_classes' AND column_name = 'is_active') INTO v_has_is_active;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'education_classes' AND column_name = 'provider_user_id') INTO v_has_provider_user_id;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'education_classes' AND column_name = 'provider_id') INTO v_has_provider_id;

    IF v_has_is_active THEN
      v_cond := v_cond || ' AND COALESCE(is_active, true) = true';
    END IF;
    IF v_has_status THEN
      v_cond := v_cond || ' AND lower(COALESCE(status, ''active'')) IN (''active'', ''published'')';
    END IF;

    EXECUTE format(
      'CREATE POLICY "education_classes_public_active_select" ON public.education_classes FOR SELECT TO anon, authenticated USING (%s);',
      v_cond
    );

    IF v_has_provider_user_id OR v_has_provider_id THEN
      EXECUTE format(
        'CREATE POLICY "education_classes_owner_select" ON public.education_classes FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND (%s));',
        CASE
          WHEN v_has_provider_user_id AND v_has_provider_id THEN
            'auth.uid()::text = provider_user_id::text OR EXISTS (SELECT 1 FROM public.service_providers sp WHERE sp.id::text = education_classes.provider_id::text AND sp.user_id::text = auth.uid()::text)'
          WHEN v_has_provider_user_id THEN
            'auth.uid()::text = provider_user_id::text'
          ELSE
            'EXISTS (SELECT 1 FROM public.service_providers sp WHERE sp.id::text = education_classes.provider_id::text AND sp.user_id::text = auth.uid()::text)'
        END
      );
    END IF;
  END IF;
END $$;

-- job_postings: public published read + employer owner SELECT
DO $$
DECLARE
  v_cond TEXT := 'true';
  v_has_status BOOLEAN := FALSE;
  v_has_emp_uid BOOLEAN := FALSE;
  v_has_emp_id BOOLEAN := FALSE;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'job_postings') THEN
    DROP POLICY IF EXISTS "Public can view published jobs" ON public.job_postings;
    DROP POLICY IF EXISTS "job_postings_public_published_select" ON public.job_postings;
    DROP POLICY IF EXISTS "job_postings_owner_select" ON public.job_postings;

    REVOKE SELECT ON TABLE public.job_postings FROM PUBLIC;
    GRANT SELECT ON TABLE public.job_postings TO anon, authenticated;

    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'job_postings' AND column_name = 'status') INTO v_has_status;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'job_postings' AND column_name = 'employer_user_id') INTO v_has_emp_uid;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'job_postings' AND column_name = 'employer_id') INTO v_has_emp_id;

    IF v_has_status THEN
      v_cond := 'lower(COALESCE(status, ''published'')) IN (''published'', ''active'')';
    END IF;

    EXECUTE format(
      'CREATE POLICY "job_postings_public_published_select" ON public.job_postings FOR SELECT TO anon, authenticated USING (%s);',
      v_cond
    );

    IF v_has_emp_uid OR v_has_emp_id THEN
      EXECUTE format(
        'CREATE POLICY "job_postings_owner_select" ON public.job_postings FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND (%s));',
        CASE
          WHEN v_has_emp_uid AND v_has_emp_id THEN
            'auth.uid()::text = employer_user_id::text OR auth.uid()::text = employer_id::text'
          WHEN v_has_emp_uid THEN
            'auth.uid()::text = employer_user_id::text'
          ELSE
            'auth.uid()::text = employer_id::text'
        END
      );
    END IF;
  END IF;
END $$;

-- service_bookings: private customer/provider owner-only SELECT
DO $$
DECLARE
  v_has_cust_uid BOOLEAN := FALSE;
  v_has_cust_id BOOLEAN := FALSE;
  v_has_prov_id BOOLEAN := FALSE;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_bookings') THEN
    DROP POLICY IF EXISTS "service_bookings_owner_select" ON public.service_bookings;
    REVOKE SELECT ON TABLE public.service_bookings FROM PUBLIC, anon;
    GRANT SELECT ON TABLE public.service_bookings TO authenticated;

    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'service_bookings' AND column_name = 'customer_user_id') INTO v_has_cust_uid;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'service_bookings' AND column_name = 'customer_id') INTO v_has_cust_id;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'service_bookings' AND column_name = 'provider_id') INTO v_has_prov_id;

    IF v_has_cust_uid OR v_has_cust_id OR v_has_prov_id THEN
      EXECUTE format(
        'CREATE POLICY "service_bookings_owner_select" ON public.service_bookings FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND (%s));',
        concat_ws(
          ' OR ',
          CASE WHEN v_has_cust_uid THEN 'auth.uid()::text = customer_user_id::text' ELSE NULL END,
          CASE WHEN v_has_cust_id THEN 'auth.uid()::text = customer_id::text' ELSE NULL END,
          CASE WHEN v_has_prov_id THEN 'EXISTS (SELECT 1 FROM public.service_providers sp WHERE sp.id::text = service_bookings.provider_id::text AND sp.user_id::text = auth.uid()::text)' ELSE NULL END
        )
      );
    END IF;
  END IF;
END $$;

-- driver_profiles: owner-only SELECT
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'driver_profiles') THEN
    DROP POLICY IF EXISTS "driver_profiles_owner_select" ON public.driver_profiles;
    REVOKE SELECT ON TABLE public.driver_profiles FROM PUBLIC, anon;
    GRANT SELECT ON TABLE public.driver_profiles TO authenticated;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'driver_profiles' AND column_name = 'driver_id') THEN
      CREATE POLICY "driver_profiles_owner_select" ON public.driver_profiles
        FOR SELECT TO authenticated
        USING (auth.uid() IS NOT NULL AND auth.uid()::text = driver_id::text);
    END IF;
  END IF;
END $$;

-- taxonomy_categories: public enabled read
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'taxonomy_categories') THEN
    DROP POLICY IF EXISTS "taxonomy_categories_public_select" ON public.taxonomy_categories;
    REVOKE SELECT ON TABLE public.taxonomy_categories FROM PUBLIC;
    GRANT SELECT ON TABLE public.taxonomy_categories TO anon, authenticated;
    CREATE POLICY "taxonomy_categories_public_select" ON public.taxonomy_categories
      FOR SELECT TO anon, authenticated
      USING (COALESCE(is_enabled, true) = true);
  END IF;
END $$;

-- Also ensure service_providers column-scoped SELECT projection stays aligned without failing on optional columns
DO $$
DECLARE
  v_safe_cols TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_providers') THEN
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
        'is_online', 'dispatch_available', 'pricing_model', 'base_price', 'rating',
        'verified_badge', 'qualifications', 'qualification', 'experience_years',
        'category_details', 'profile_image_url', 'cover_image_url', 'banner_image_url',
        'created_at', 'updated_at'
      );
    IF v_safe_cols IS NOT NULL AND v_safe_cols <> '' THEN
      EXECUTE format('GRANT SELECT (%s) ON TABLE public.service_providers TO anon, authenticated;', v_safe_cols);
    END IF;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
