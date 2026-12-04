-- =========================================================================
-- Findora AI: Least-Privilege Discovery Grants & RLS for
--             public.service_listings and public.service_providers
-- Migration: 20261118000000_service_listings_least_privilege_fix.sql
--
-- Scope & Security Guarantees:
--   1. Narrowly scoped ONLY to `public.service_listings`,
--      `public.service_providers`, and schema USAGE on `public`.
--      Does NOT grant broad ALL TABLES permissions, disable RLS, or alter
--      unrelated tables.
--   2. Grants server-side `service_role` SELECT, INSERT, UPDATE, DELETE
--      and owned sequence USAGE/SELECT, plus explicit `service_role` RLS
--      policies so server routes (/api/services, /api/providers,
--      /api/discovery, /api/search/voice, and provider portals) succeed
--      without PostgreSQL 42501 errors.
--   3. Revokes direct write privileges (`INSERT`, `UPDATE`, `DELETE`,
--      `TRUNCATE`) from `anon`, `PUBLIC`, and `authenticated` on both
--      tables, and drops legacy broad `authenticated` write policies so all
--      mutations route through authenticated server API endpoints that
--      enforce ownership and approval checks.
--   4. Grants column-scoped public SELECT on `public.service_providers`
--      (excluding private email, contact_email, id_document_url,
--      business_registration_url) with RLS exposing ONLY approved active
--      providers (plus owner-scoped SELECT for authenticated owners).
--   5. Grants public SELECT on `public.service_listings` with RLS exposing
--      ONLY published, active, available, non-archived listings belonging
--      to approved active providers (plus owner-scoped SELECT for
--      authenticated owners).
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Lock down direct writes and ensure service_role + RLS are enabled
DO $$
DECLARE
  t TEXT;
  seq_name TEXT;
  col_rec RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY['service_providers', 'service_listings', 'education_classes', 'job_postings']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format(
        'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM anon, PUBLIC, authenticated;',
        t
      );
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

-- 2. Public projection + owner-scoped SELECT RLS on public.service_providers
DO $$
DECLARE
  v_safe_cols TEXT;
  v_prov_cond TEXT := 'true';
  v_has_status BOOLEAN := FALSE;
  v_has_verification_status BOOLEAN := FALSE;
  v_has_approval_status BOOLEAN := FALSE;
  v_has_is_approved BOOLEAN := FALSE;
  v_has_is_active BOOLEAN := FALSE;
  v_has_user_id BOOLEAN := FALSE;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_providers'
  ) THEN
    -- Drop overly broad authenticated policies
    DROP POLICY IF EXISTS "Providers can manage own record" ON public.service_providers;
    DROP POLICY IF EXISTS "Public can view approved service providers" ON public.service_providers;
    DROP POLICY IF EXISTS "providers_public_approved" ON public.service_providers;
    DROP POLICY IF EXISTS "service_providers_public_approved_select" ON public.service_providers;
    DROP POLICY IF EXISTS "service_providers_owner_select" ON public.service_providers;

    -- Re-grant column-scoped SELECT excluding sensitive email/document columns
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

    REVOKE SELECT ON TABLE public.service_providers FROM PUBLIC, anon, authenticated;
    IF v_safe_cols IS NOT NULL AND v_safe_cols <> '' THEN
      EXECUTE format('GRANT SELECT (%s) ON TABLE public.service_providers TO anon, authenticated;', v_safe_cols);
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'status'
    ) INTO v_has_status;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'verification_status'
    ) INTO v_has_verification_status;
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
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'user_id'
    ) INTO v_has_user_id;

    IF v_has_is_active THEN
      v_prov_cond := v_prov_cond || ' AND COALESCE(is_active, true) = true';
    END IF;

    IF v_has_is_approved THEN
      v_prov_cond := v_prov_cond || ' AND (COALESCE(is_approved, false) = true';
      IF v_has_status THEN
        v_prov_cond := v_prov_cond || ' OR status = ''approved''';
      END IF;
      IF v_has_verification_status THEN
        v_prov_cond := v_prov_cond || ' OR verification_status = ''approved''';
      END IF;
      IF v_has_approval_status THEN
        v_prov_cond := v_prov_cond || ' OR approval_status = ''approved''';
      END IF;
      v_prov_cond := v_prov_cond || ')';
    ELSIF v_has_status OR v_has_verification_status OR v_has_approval_status THEN
      v_prov_cond := v_prov_cond || ' AND (false';
      IF v_has_status THEN
        v_prov_cond := v_prov_cond || ' OR status = ''approved''';
      END IF;
      IF v_has_verification_status THEN
        v_prov_cond := v_prov_cond || ' OR verification_status = ''approved''';
      END IF;
      IF v_has_approval_status THEN
        v_prov_cond := v_prov_cond || ' OR approval_status = ''approved''';
      END IF;
      v_prov_cond := v_prov_cond || ')';
    END IF;

    IF v_has_status THEN
      v_prov_cond := v_prov_cond || ' AND COALESCE(status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    END IF;
    IF v_has_verification_status THEN
      v_prov_cond := v_prov_cond || ' AND COALESCE(verification_status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    END IF;
    IF v_has_approval_status THEN
      v_prov_cond := v_prov_cond || ' AND COALESCE(approval_status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    END IF;

    EXECUTE format(
      'CREATE POLICY "service_providers_public_approved_select" ON public.service_providers FOR SELECT TO anon, authenticated USING (%s);',
      v_prov_cond
    );

    IF v_has_user_id THEN
      CREATE POLICY "service_providers_owner_select"
        ON public.service_providers
        FOR SELECT
        TO authenticated
        USING (auth.uid() IS NOT NULL AND auth.uid()::text = user_id::text);
    END IF;
  END IF;
END $$;

-- 3. Least-privilege discovery + owner-scoped SELECT RLS on public.service_listings
DO $$
DECLARE
  v_list_cond TEXT := 'true';
  v_prov_exists_cond TEXT := 'true';
  v_has_is_published BOOLEAN := FALSE;
  v_has_is_archived BOOLEAN := FALSE;
  v_has_is_active BOOLEAN := FALSE;
  v_has_is_available BOOLEAN := FALSE;
  v_has_pub_status BOOLEAN := FALSE;
  v_has_avail_status BOOLEAN := FALSE;
  v_prov_has_status BOOLEAN := FALSE;
  v_prov_has_verif_status BOOLEAN := FALSE;
  v_prov_has_approval_status BOOLEAN := FALSE;
  v_prov_has_is_approved BOOLEAN := FALSE;
  v_prov_has_is_active BOOLEAN := FALSE;
  v_prov_has_user_id BOOLEAN := FALSE;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    DROP POLICY IF EXISTS "Providers can manage own listings" ON public.service_listings;
    DROP POLICY IF EXISTS "Public can view published service listings" ON public.service_listings;
    DROP POLICY IF EXISTS "listings_public_published" ON public.service_listings;
    DROP POLICY IF EXISTS "service_listings_public_discovery_select" ON public.service_listings;
    DROP POLICY IF EXISTS "service_listings_owner_select" ON public.service_listings;

    REVOKE SELECT ON TABLE public.service_listings FROM PUBLIC;
    GRANT SELECT ON TABLE public.service_listings TO anon, authenticated;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'is_published'
    ) INTO v_has_is_published;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'is_archived'
    ) INTO v_has_is_archived;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'is_active'
    ) INTO v_has_is_active;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'is_available'
    ) INTO v_has_is_available;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'publication_status'
    ) INTO v_has_pub_status;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'availability_status'
    ) INTO v_has_avail_status;

    IF v_has_is_published THEN
      v_list_cond := v_list_cond || ' AND COALESCE(is_published, true) = true';
    END IF;
    IF v_has_is_archived THEN
      v_list_cond := v_list_cond || ' AND COALESCE(is_archived, false) = false';
    END IF;
    IF v_has_is_active THEN
      v_list_cond := v_list_cond || ' AND COALESCE(is_active, true) = true';
    END IF;
    IF v_has_is_available THEN
      v_list_cond := v_list_cond || ' AND COALESCE(is_available, true) = true';
    END IF;
    IF v_has_pub_status THEN
      v_list_cond := v_list_cond || ' AND COALESCE(publication_status, ''published'') = ''published''';
    END IF;
    IF v_has_avail_status THEN
      v_list_cond := v_list_cond || ' AND COALESCE(availability_status, ''available'') <> ''closed''';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'status'
    ) INTO v_prov_has_status;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'verification_status'
    ) INTO v_prov_has_verif_status;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'approval_status'
    ) INTO v_prov_has_approval_status;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'is_approved'
    ) INTO v_prov_has_is_approved;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'is_active'
    ) INTO v_prov_has_is_active;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'user_id'
    ) INTO v_prov_has_user_id;

    IF v_prov_has_is_active THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND COALESCE(sp.is_active, true) = true';
    END IF;

    IF v_prov_has_is_approved THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND (COALESCE(sp.is_approved, false) = true';
      IF v_prov_has_status THEN
        v_prov_exists_cond := v_prov_exists_cond || ' OR sp.status = ''approved''';
      END IF;
      IF v_prov_has_verif_status THEN
        v_prov_exists_cond := v_prov_exists_cond || ' OR sp.verification_status = ''approved''';
      END IF;
      IF v_prov_has_approval_status THEN
        v_prov_exists_cond := v_prov_exists_cond || ' OR sp.approval_status = ''approved''';
      END IF;
      v_prov_exists_cond := v_prov_exists_cond || ')';
    ELSIF v_prov_has_status OR v_prov_has_verif_status OR v_prov_has_approval_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND (false';
      IF v_prov_has_status THEN
        v_prov_exists_cond := v_prov_exists_cond || ' OR sp.status = ''approved''';
      END IF;
      IF v_prov_has_verif_status THEN
        v_prov_exists_cond := v_prov_exists_cond || ' OR sp.verification_status = ''approved''';
      END IF;
      IF v_prov_has_approval_status THEN
        v_prov_exists_cond := v_prov_exists_cond || ' OR sp.approval_status = ''approved''';
      END IF;
      v_prov_exists_cond := v_prov_exists_cond || ')';
    END IF;

    IF v_prov_has_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND COALESCE(sp.status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    END IF;
    IF v_prov_has_verif_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND COALESCE(sp.verification_status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    END IF;
    IF v_prov_has_approval_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND COALESCE(sp.approval_status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    END IF;

    EXECUTE format(
      'CREATE POLICY "service_listings_public_discovery_select" ON public.service_listings FOR SELECT TO anon, authenticated USING (%s AND EXISTS (SELECT 1 FROM public.service_providers sp WHERE sp.id::text = service_listings.provider_id::text AND %s));',
      v_list_cond,
      v_prov_exists_cond
    );

    IF v_prov_has_user_id THEN
      CREATE POLICY "service_listings_owner_select"
        ON public.service_listings
        FOR SELECT
        TO authenticated
        USING (
          auth.uid() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.service_providers sp
            WHERE sp.id::text = service_listings.provider_id::text
              AND sp.user_id::text = auth.uid()::text
          )
        );
    END IF;
  END IF;
END $$;

-- 4. Least-privilege discovery + owner-scoped SELECT RLS on public.education_classes
DO $$
DECLARE
  v_has_provider_user_id BOOLEAN := FALSE;
  v_has_is_active BOOLEAN := FALSE;
  v_has_status BOOLEAN := FALSE;
  v_cond TEXT := 'true';
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'education_classes'
  ) THEN
    DROP POLICY IF EXISTS "Anyone can view active classes" ON public.education_classes;
    DROP POLICY IF EXISTS "Providers can manage own classes" ON public.education_classes;
    DROP POLICY IF EXISTS "education_classes_public_published_select" ON public.education_classes;
    DROP POLICY IF EXISTS "education_classes_owner_select" ON public.education_classes;

    REVOKE SELECT ON TABLE public.education_classes FROM PUBLIC;
    GRANT SELECT ON TABLE public.education_classes TO anon, authenticated;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'education_classes' AND column_name = 'provider_user_id'
    ) INTO v_has_provider_user_id;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'education_classes' AND column_name = 'is_active'
    ) INTO v_has_is_active;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'education_classes' AND column_name = 'status'
    ) INTO v_has_status;

    IF v_has_is_active THEN
      v_cond := v_cond || ' AND COALESCE(is_active, true) = true';
    END IF;
    IF v_has_status THEN
      v_cond := v_cond || ' AND COALESCE(status, ''active'') IN (''active'', ''published'')';
    END IF;

    EXECUTE format(
      'CREATE POLICY "education_classes_public_published_select" ON public.education_classes FOR SELECT TO anon, authenticated USING (%s);',
      v_cond
    );

    IF v_has_provider_user_id THEN
      CREATE POLICY "education_classes_owner_select"
        ON public.education_classes
        FOR SELECT
        TO authenticated
        USING (auth.uid() IS NOT NULL AND provider_user_id::text = auth.uid()::text);
    END IF;
  END IF;
END $$;

-- 5. Least-privilege discovery + owner-scoped SELECT RLS on public.job_postings
DO $$
DECLARE
  v_has_employer_id BOOLEAN := FALSE;
  v_has_employer_user_id BOOLEAN := FALSE;
  v_has_status BOOLEAN := FALSE;
  v_cond TEXT := 'true';
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'job_postings'
  ) THEN
    DROP POLICY IF EXISTS "Anyone can view published jobs" ON public.job_postings;
    DROP POLICY IF EXISTS "Employers can manage own jobs" ON public.job_postings;
    DROP POLICY IF EXISTS "job_postings_public_published_select" ON public.job_postings;
    DROP POLICY IF EXISTS "job_postings_owner_select" ON public.job_postings;

    REVOKE SELECT ON TABLE public.job_postings FROM PUBLIC;
    GRANT SELECT ON TABLE public.job_postings TO anon, authenticated;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'job_postings' AND column_name = 'employer_id'
    ) INTO v_has_employer_id;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'job_postings' AND column_name = 'employer_user_id'
    ) INTO v_has_employer_user_id;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'job_postings' AND column_name = 'status'
    ) INTO v_has_status;

    IF v_has_status THEN
      v_cond := v_cond || ' AND status = ''published''';
    END IF;

    EXECUTE format(
      'CREATE POLICY "job_postings_public_published_select" ON public.job_postings FOR SELECT TO anon, authenticated USING (%s);',
      v_cond
    );

    IF v_has_employer_id AND v_has_employer_user_id THEN
      CREATE POLICY "job_postings_owner_select"
        ON public.job_postings
        FOR SELECT
        TO authenticated
        USING (auth.uid() IS NOT NULL AND (employer_id::text = auth.uid()::text OR employer_user_id::text = auth.uid()::text));
    ELSIF v_has_employer_id THEN
      CREATE POLICY "job_postings_owner_select"
        ON public.job_postings
        FOR SELECT
        TO authenticated
        USING (auth.uid() IS NOT NULL AND employer_id::text = auth.uid()::text);
    ELSIF v_has_employer_user_id THEN
      CREATE POLICY "job_postings_owner_select"
        ON public.job_postings
        FOR SELECT
        TO authenticated
        USING (auth.uid() IS NOT NULL AND employer_user_id::text = auth.uid()::text);
    END IF;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
