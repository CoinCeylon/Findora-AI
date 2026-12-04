-- =========================================================================
-- Findora AI: Narrow Least-Privilege Discovery Grants & RLS for
--             public.service_listings and public.service_providers
-- Migration: 20261115010000_service_listings_discovery_least_privilege.sql
--
-- Scope & Security Guarantees:
--   1. Narrowly scoped ONLY to `public.service_listings` and
--      `public.service_providers` (plus schema USAGE on `public`).
--      Does NOT modify grants on ALL TABLES, routines, orders, profiles,
--      or unrelated tables.
--   2. Grants server-side `service_role` SELECT, INSERT, UPDATE, DELETE
--      (plus sequence USAGE, SELECT if applicable) and enables RLS with
--      `service_role` policies so trusted server endpoints (/api/search/voice,
--      /api/services, /api/providers, /api/discovery, and provider portal)
--      execute cleanly without PostgreSQL 42501 permission denials.
--   3. Revokes write privileges (`INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`)
--      from `anon` and `PUBLIC` on both tables, and does NOT grant writes
--      to `anon` or bypass tenant RLS.
--   4. Protects private provider fields (`email`, `contact_email`,
--      `id_document_url`, `business_registration_url`) by granting
--      `anon, authenticated` column-scoped SELECT ONLY on confirmed public
--      discovery columns of `public.service_providers`, paired with RLS
--      policies exposing ONLY approved, active providers and published,
--      available, non-archived service listings.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Strip any unintended write grants from anon/PUBLIC & grant server-side service_role
DO $$
DECLARE
  t TEXT;
  seq_name TEXT;
  col_rec RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY['service_providers', 'service_listings']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM anon, PUBLIC;', t);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;', t);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);

      EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_all" ON public.%I;', t, t);
      EXECUTE format(
        'CREATE POLICY "%s_service_role_all" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        t,
        t
      );

      -- Grant sequence usage only on serial/identity sequences owned by this table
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

-- 2. Column-scoped public SELECT & approved-only RLS on public.service_providers
--    Excludes private email, contact_email, id_document_url, business_registration_url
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

    DROP POLICY IF EXISTS "Public can view approved service providers" ON public.service_providers;
    DROP POLICY IF EXISTS "providers_public_approved" ON public.service_providers;
    DROP POLICY IF EXISTS "service_providers_public_approved_select" ON public.service_providers;
    EXECUTE format(
      'CREATE POLICY "service_providers_public_approved_select" ON public.service_providers FOR SELECT TO anon, authenticated USING (%s);',
      v_prov_cond
    );
  END IF;
END $$;

-- 3. Least-privilege discovery SELECT on public.service_listings
--    Exposes ONLY published, active, available listings belonging to approved active providers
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
  v_prov_has_approval_status BOOLEAN := FALSE;
  v_prov_has_is_approved BOOLEAN := FALSE;
  v_prov_has_is_active BOOLEAN := FALSE;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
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

    IF v_prov_has_is_active THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND COALESCE(sp.is_active, true) = true';
    END IF;
    IF v_prov_has_is_approved AND v_prov_has_status AND v_prov_has_approval_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND (COALESCE(sp.is_approved, false) = true OR sp.status = ''approved'' OR sp.approval_status = ''approved'') AND COALESCE(sp.status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'') AND COALESCE(sp.approval_status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    ELSIF v_prov_has_status AND v_prov_has_approval_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND (sp.status = ''approved'' OR sp.approval_status = ''approved'') AND COALESCE(sp.status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    ELSIF v_prov_has_is_approved AND v_prov_has_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND (COALESCE(sp.is_approved, false) = true OR sp.status = ''approved'') AND COALESCE(sp.status, ''approved'') NOT IN (''rejected'', ''suspended'', ''pending'')';
    ELSIF v_prov_has_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND sp.status = ''approved''';
    ELSIF v_prov_has_approval_status THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND sp.approval_status = ''approved''';
    ELSIF v_prov_has_is_approved THEN
      v_prov_exists_cond := v_prov_exists_cond || ' AND COALESCE(sp.is_approved, false) = true';
    END IF;

    DROP POLICY IF EXISTS "Public can view published service listings" ON public.service_listings;
    DROP POLICY IF EXISTS "listings_public_published" ON public.service_listings;
    DROP POLICY IF EXISTS "service_listings_public_discovery_select" ON public.service_listings;
    EXECUTE format(
      'CREATE POLICY "service_listings_public_discovery_select" ON public.service_listings FOR SELECT TO anon, authenticated USING (%s AND EXISTS (SELECT 1 FROM public.service_providers sp WHERE sp.id::text = service_listings.provider_id::text AND %s));',
      v_list_cond,
      v_prov_exists_cond
    );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
