-- =========================================================================
-- Findora AI: Strict Master Admin Allowlist, Tenant Ownership & Role RLS
-- Migration: 20261115000000_strict_master_admin_and_tenant_rls.sql
--
-- Security Enforcements:
--   1. Only ffahamra@gmail.com (verified via Auth JWT) is Master Admin.
--      Removes fahhamfaha@gmail.com, aigemini049@gmail.com, and legacy
--      'super_admin' role aliases across functions, triggers, and tables.
--   2. Preserves all genuine user, store, product, and order records while
--      safely demoting any unauthorized master_admin / super_admin grants.
--   3. Locks profiles self-updates against role, account_type, approval_status,
--      store_id, provider_id, and is_platform_approver tampering.
--   4. Restricts taxonomy_categories & category_suggestions management strictly
--      to Master Admin (ffahamra@gmail.com).
--   5. Enforces strict store ownership (owner_user_id = auth.uid(), approved,
--      active, account_type = 'store_admin') on products and related tables.
--   6. Enforces approved driver / service provider / educator / employer RLS
--      on driver_profiles, ride_bookings, service_providers, service_listings,
--      education_classes, and job_postings.
-- =========================================================================

BEGIN;

-- -------------------------------------------------------------------------
-- 1. TRUSTED JWT & PROFILE HELPER FUNCTIONS
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_master_admin_jwt()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND lower(COALESCE(auth.jwt()->>'email', '')) = 'ffahamra@gmail.com';
$$;

CREATE OR REPLACE FUNCTION public.is_approved_driver_uid(p_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_uid
      AND p.approval_status = 'approved'
      AND COALESCE(p.is_platform_approver, false) = false
      AND COALESCE(p.role, '') NOT IN ('master_admin', 'super_admin')
      AND (
        p.account_type = 'driver'
        OR (p.account_type = 'service_provider' AND lower(COALESCE(p.provider_type, '')) = 'driver')
      )
  );
$$;

-- -------------------------------------------------------------------------
-- 2. SAFELY CLEAN UP UNAUTHORIZED MASTER ADMIN / SUPER ADMIN GRANTS
--    (Preserves all user accounts, stores, products, and orders)
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    UPDATE public.profiles
    SET
      role = CASE
        WHEN is_platform_approver = true THEN 'platform_approver'
        WHEN approval_status = 'approved' AND account_type IN ('store_admin', 'service_provider', 'educational_provider', 'employer') THEN 'admin'
        ELSE 'customer'
      END,
      updated_at = now()
    WHERE role IN ('master_admin', 'super_admin')
      AND lower(COALESCE(email, '')) <> 'ffahamra@gmail.com';

    UPDATE public.profiles
    SET
      role = 'master_admin',
      approval_status = 'approved',
      is_platform_approver = false,
      updated_at = now()
    WHERE lower(COALESCE(email, '')) = 'ffahamra@gmail.com';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_roles') THEN
    DELETE FROM public.user_roles ur
    USING auth.users u
    WHERE ur.user_id = u.id
      AND ur.role IN ('master_admin', 'super_admin')
      AND lower(COALESCE(u.email, '')) <> 'ffahamra@gmail.com';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_users') THEN
    DELETE FROM public.admin_users au
    USING auth.users u
    WHERE au.user_id = u.id
      AND lower(COALESCE(u.email, '')) <> 'ffahamra@gmail.com';
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 3. REPLACE handle_new_user() TRIGGER FUNCTION
--    Only ffahamra@gmail.com receives master_admin; drivers & partners start pending
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_display_name TEXT;
  v_account_type TEXT;
  v_role TEXT := 'customer';
  v_approval_status TEXT := 'approved';
  v_is_master BOOLEAN := false;
BEGIN
  v_account_type := COALESCE(NEW.raw_user_meta_data->>'account_type', 'customer');
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'display_name',
    split_part(NEW.email, '@', 1)
  );
  v_display_name := v_full_name;

  -- Strictly ffahamra@gmail.com ONLY
  v_is_master := (lower(COALESCE(NEW.email, '')) = 'ffahamra@gmail.com');

  IF v_is_master THEN
    v_role := 'master_admin';
    v_account_type := 'master_admin';
    v_approval_status := 'approved';
  ELSIF v_account_type IN ('store_admin', 'service_provider', 'driver', 'educational_provider', 'employer') THEN
    v_role := 'customer';
    v_approval_status := 'pending';
  ELSE
    v_account_type := CASE WHEN v_account_type IN ('customer', 'job_seeker') THEN v_account_type ELSE 'customer' END;
    v_role := 'customer';
    v_approval_status := 'approved';
  END IF;

  INSERT INTO public.profiles (
    id,
    full_name,
    display_name,
    email,
    phone,
    role,
    account_type,
    provider_type,
    requested_store_name,
    requested_store_city,
    requested_provider_name,
    requested_provider_type,
    service_radius_km,
    approval_status,
    is_platform_approver,
    created_at,
    updated_at
  ) VALUES (
    NEW.id,
    v_full_name,
    v_display_name,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    v_role,
    v_account_type,
    NEW.raw_user_meta_data->>'provider_type',
    NEW.raw_user_meta_data->>'requested_store_name',
    NEW.raw_user_meta_data->>'requested_store_city',
    NEW.raw_user_meta_data->>'requested_provider_name',
    NEW.raw_user_meta_data->>'requested_provider_type',
    COALESCE((NEW.raw_user_meta_data->>'service_radius_km')::DOUBLE PRECISION, 15.0),
    v_approval_status,
    false,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
    email = COALESCE(EXCLUDED.email, profiles.email),
    phone = CASE WHEN EXCLUDED.phone <> '' THEN EXCLUDED.phone ELSE profiles.phone END,
    updated_at = now();

  IF v_role IN ('customer', 'master_admin') THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, v_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

-- -------------------------------------------------------------------------
-- 4. LOCK PROFILES RLS AGAINST SELF-PRIVILEGE ESCALATION
-- -------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND role = 'customer'
    AND COALESCE(is_platform_approver, false) = false
    AND (
      public.is_master_admin_jwt()
      OR approval_status IN ('pending', 'approved')
    )
    AND account_type IN ('customer', 'job_seeker', 'store_admin', 'service_provider', 'driver', 'educational_provider', 'employer')
  );

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND (
      public.is_master_admin_jwt()
      OR (
        is_platform_approver IS NOT DISTINCT FROM (SELECT p.is_platform_approver FROM public.profiles p WHERE p.id = auth.uid())
        AND role IS NOT DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
        AND account_type IS NOT DISTINCT FROM (SELECT p.account_type FROM public.profiles p WHERE p.id = auth.uid())
        AND provider_type IS NOT DISTINCT FROM (SELECT p.provider_type FROM public.profiles p WHERE p.id = auth.uid())
        AND provider_id IS NOT DISTINCT FROM (SELECT p.provider_id FROM public.profiles p WHERE p.id = auth.uid())
        AND store_id IS NOT DISTINCT FROM (SELECT p.store_id FROM public.profiles p WHERE p.id = auth.uid())
        AND approval_status IS NOT DISTINCT FROM (SELECT p.approval_status FROM public.profiles p WHERE p.id = auth.uid())
        AND reviewed_by IS NOT DISTINCT FROM (SELECT p.reviewed_by FROM public.profiles p WHERE p.id = auth.uid())
        AND reviewed_at IS NOT DISTINCT FROM (SELECT p.reviewed_at FROM public.profiles p WHERE p.id = auth.uid())
        AND rejection_reason IS NOT DISTINCT FROM (SELECT p.rejection_reason FROM public.profiles p WHERE p.id = auth.uid())
      )
    )
  );

-- -------------------------------------------------------------------------
-- 5. HARDEN APPROVAL RPCS (ffahamra@gmail.com Master Admin + Explicit Approver)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.platform_approve_store_application(
  p_applicant_id uuid,
  p_reviewer_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user record;
  v_profile record;
  v_store_id_text text;
  v_store_name text;
  v_city text;
  v_address text;
  v_lat numeric(10,7);
  v_lng numeric(10,7);
  v_currency char(3);
  v_slug text;
  v_now timestamptz := now();
BEGIN
  IF p_applicant_id IS NULL THEN
    RAISE EXCEPTION 'Applicant user UUID is required.' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    IF NOT public.is_master_admin_jwt() AND NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND is_platform_approver = true
    ) THEN
      RAISE EXCEPTION 'Access denied. Master Admin or Platform Approver authorization required.' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT id, email, raw_user_meta_data INTO v_user
  FROM auth.users
  WHERE id = p_applicant_id;

  IF v_user.id IS NULL THEN
    RAISE EXCEPTION 'Applicant Auth user not found.' USING ERRCODE = 'P0002';
  END IF;

  IF lower(COALESCE(v_user.email, '')) = 'ffahamra@gmail.com' AND COALESCE(auth.role(), '') <> 'service_role' AND NOT public.is_master_admin_jwt() THEN
    RAISE EXCEPTION 'Platform approvers cannot modify the Master Admin account.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_applicant_id;

  SELECT id::text INTO v_store_id_text
  FROM public.stores
  WHERE owner_user_id = p_applicant_id
  LIMIT 1;

  v_store_name := NULLIF(trim(COALESCE(
    v_profile.requested_store_name,
    v_user.raw_user_meta_data->>'requested_store_name'
  )), '');

  v_city := NULLIF(trim(COALESCE(
    v_profile.requested_store_city,
    v_user.raw_user_meta_data->>'requested_store_city'
  )), '');

  v_address := NULLIF(trim(COALESCE(
    v_profile.formatted_address,
    v_user.raw_user_meta_data->>'formatted_address'
  )), '');

  v_lat := COALESCE(v_profile.latitude, NULLIF(v_user.raw_user_meta_data->>'latitude', '')::numeric(10,7));
  v_lng := COALESCE(v_profile.longitude, NULLIF(v_user.raw_user_meta_data->>'longitude', '')::numeric(10,7));
  v_currency := UPPER(LEFT(COALESCE(NULLIF(trim(v_user.raw_user_meta_data->>'currency'), ''), 'LKR'), 3))::char(3);

  IF v_store_name IS NULL THEN
    RAISE EXCEPTION 'Cannot approve store application: missing Store / Business Name.' USING ERRCODE = '22023';
  END IF;

  IF v_lat IS NULL OR v_lng IS NULL OR v_lat < -90 OR v_lat > 90 OR v_lng < -180 OR v_lng > 180 THEN
    RAISE EXCEPTION 'Cannot approve store application: missing verified map coordinates (latitude/longitude).' USING ERRCODE = '22023';
  END IF;

  IF v_address IS NULL AND v_city IS NULL THEN
    RAISE EXCEPTION 'Cannot approve store application: missing store physical address or city.' USING ERRCODE = '22023';
  END IF;

  IF v_store_id_text IS NULL THEN
    v_store_id_text := gen_random_uuid()::text;
  END IF;

  v_slug := regexp_replace(lower(v_store_name), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug);
  IF v_slug = '' THEN
    v_slug := 'store';
  END IF;
  v_slug := v_slug || '-' || left(replace(v_store_id_text, '-', ''), 8);

  INSERT INTO public.stores (
    id, owner_user_id, name, slug, contact_email, contact_phone,
    native_currency, currency, status, physical_address, address,
    city, formatted_address, place_id, latitude, longitude, geo_lat, geo_lng,
    service_radius_km, rejection_reason, reviewed_by, reviewed_at, created_at, updated_at
  ) VALUES (
    v_store_id_text::uuid,
    p_applicant_id,
    v_store_name,
    v_slug,
    v_user.email,
    COALESCE(v_profile.phone, v_user.raw_user_meta_data->>'phone', ''),
    v_currency,
    v_currency,
    'approved',
    COALESCE(v_address, v_city),
    COALESCE(v_address, v_city),
    v_city,
    COALESCE(v_address, v_city),
    v_user.raw_user_meta_data->>'place_id',
    v_lat,
    v_lng,
    v_lat,
    v_lng,
    COALESCE(v_profile.service_radius_km, NULLIF(v_user.raw_user_meta_data->>'service_radius_km', '')::numeric(7,2), 15),
    NULL,
    COALESCE(p_reviewer_email, auth.jwt()->>'email', 'Platform Approver'),
    v_now,
    v_now,
    v_now
  )
  ON CONFLICT (owner_user_id) DO UPDATE SET
    name = EXCLUDED.name,
    contact_email = COALESCE(EXCLUDED.contact_email, public.stores.contact_email),
    contact_phone = COALESCE(NULLIF(EXCLUDED.contact_phone, ''), public.stores.contact_phone),
    native_currency = COALESCE(EXCLUDED.native_currency, public.stores.native_currency),
    currency = COALESCE(EXCLUDED.currency, public.stores.currency),
    status = 'approved',
    physical_address = COALESCE(EXCLUDED.physical_address, public.stores.physical_address),
    address = COALESCE(EXCLUDED.address, public.stores.address),
    city = COALESCE(EXCLUDED.city, public.stores.city),
    formatted_address = COALESCE(EXCLUDED.formatted_address, public.stores.formatted_address),
    place_id = COALESCE(EXCLUDED.place_id, public.stores.place_id),
    latitude = COALESCE(EXCLUDED.latitude, public.stores.latitude),
    longitude = COALESCE(EXCLUDED.longitude, public.stores.longitude),
    geo_lat = COALESCE(EXCLUDED.geo_lat, public.stores.geo_lat),
    geo_lng = COALESCE(EXCLUDED.geo_lng, public.stores.geo_lng),
    rejection_reason = NULL,
    reviewed_by = EXCLUDED.reviewed_by,
    reviewed_at = v_now,
    updated_at = v_now
  RETURNING id::text INTO v_store_id_text;

  UPDATE public.profiles
  SET
    store_id = v_store_id_text,
    account_type = 'store_admin',
    role = 'admin',
    approval_status = 'approved',
    rejection_reason = NULL,
    reviewed_by = COALESCE(p_reviewer_email, auth.jwt()->>'email', 'Platform Approver'),
    reviewed_at = v_now,
    updated_at = v_now
  WHERE id = p_applicant_id;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_applicant_id, 'store_admin')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN jsonb_build_object(
    'success', true,
    'store_id', v_store_id_text,
    'owner_user_id', p_applicant_id,
    'status', 'approved',
    'reviewed_at', v_now
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_review_application(
  p_applicant_id TEXT,
  p_decision TEXT,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_account_type TEXT;
  v_email TEXT;
  v_decision TEXT := lower(p_decision);
  v_reviewer_email TEXT;
BEGIN
  IF v_decision NOT IN ('approved', 'rejected', 'suspended', 'pending') THEN
    RAISE EXCEPTION 'Decision must be approved, rejected, suspended, or pending.' USING ERRCODE = '22023';
  END IF;

  IF NOT public.is_master_admin_jwt() AND NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_platform_approver = true
  ) THEN
    RAISE EXCEPTION 'Access denied. Master Admin or Platform Approver authorization required.' USING ERRCODE = '42501';
  END IF;

  v_reviewer_email := COALESCE(auth.jwt()->>'email', 'Platform Approver');

  SELECT id, account_type, email INTO v_user_id, v_account_type, v_email
  FROM public.profiles
  WHERE id::TEXT = p_applicant_id OR provider_id = p_applicant_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Applicant profile not found.' USING ERRCODE = 'P0002';
  END IF;

  IF lower(COALESCE(v_email, '')) = 'ffahamra@gmail.com' AND NOT public.is_master_admin_jwt() THEN
    RAISE EXCEPTION 'Access denied: Cannot modify the Master Admin account.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profiles
  SET
    approval_status = v_decision,
    role = CASE WHEN v_decision = 'approved' THEN 'admin' ELSE 'customer' END,
    rejection_reason = CASE WHEN v_decision IN ('rejected', 'suspended') THEN p_rejection_reason ELSE NULL END,
    reviewed_by = v_reviewer_email,
    reviewed_at = now(),
    updated_at = now()
  WHERE id = v_user_id;

  IF v_decision <> 'approved' THEN
    DELETE FROM public.user_roles
    WHERE user_id = v_user_id AND role IN ('store_admin', 'service_provider');
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_providers') THEN
    UPDATE public.service_providers
    SET
      status = v_decision,
      is_approved = (v_decision = 'approved'),
      is_active = (v_decision = 'approved'),
      updated_at = now()
    WHERE user_id = v_user_id OR id = p_applicant_id;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'stores') THEN
    UPDATE public.stores
    SET
      status = v_decision,
      rejection_reason = CASE WHEN v_decision IN ('rejected', 'suspended') THEN p_rejection_reason ELSE NULL END,
      reviewed_by = v_reviewer_email,
      reviewed_at = now(),
      updated_at = now()
    WHERE owner_user_id = v_user_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'decision', v_decision,
    'applicant_id', v_user_id,
    'rejection_reason', p_rejection_reason,
    'reviewed_by', v_reviewer_email,
    'reviewed_at', now()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_provider_applications()
RETURNS TABLE (
  applicant_id TEXT,
  user_id UUID,
  account_type TEXT,
  provider_type TEXT,
  email TEXT,
  full_name TEXT,
  phone TEXT,
  requested_name TEXT,
  requested_city TEXT,
  qualifications TEXT,
  service_radius_km DOUBLE PRECISION,
  submitted_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_master_admin_jwt() AND NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_platform_approver = true
  ) THEN
    RAISE EXCEPTION 'Access denied. Platform approval role required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE(sp.id, p.id::TEXT) AS applicant_id,
    p.id AS user_id,
    p.account_type,
    COALESCE(sp.provider_type, p.provider_type, 'store') AS provider_type,
    p.email,
    p.full_name,
    p.phone,
    COALESCE(sp.business_name, p.requested_store_name, p.requested_provider_name, 'Business') AS requested_name,
    COALESCE(sp.city, p.requested_store_city, '') AS requested_city,
    COALESCE(sp.qualifications, p.qualifications, '') AS qualifications,
    COALESCE(sp.service_radius_km, p.service_radius_km, 15.0) AS service_radius_km,
    COALESCE(sp.created_at, p.created_at) AS submitted_at
  FROM public.profiles p
  LEFT JOIN public.service_providers sp ON sp.user_id = p.id
  WHERE p.approval_status = 'pending'
    AND p.account_type IN ('store_admin', 'service_provider', 'driver', 'educational_provider', 'employer')
  ORDER BY COALESCE(sp.created_at, p.created_at) DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_review_provider_application(
  p_applicant_id TEXT,
  p_decision TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN public.platform_review_application(p_applicant_id, p_decision, NULL);
END;
$$;

-- -------------------------------------------------------------------------
-- 6. RESTRICT TAXONOMY & CATEGORY SUGGESTIONS TO MASTER ADMIN ONLY
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'taxonomy_categories') THEN
    DROP POLICY IF EXISTS "Admins can manage categories" ON public.taxonomy_categories;
    CREATE POLICY "Admins can manage categories"
      ON public.taxonomy_categories FOR ALL
      TO authenticated
      USING (public.is_master_admin_jwt())
      WITH CHECK (public.is_master_admin_jwt());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'category_suggestions') THEN
    DROP POLICY IF EXISTS "Admins can manage category suggestions" ON public.category_suggestions;
    CREATE POLICY "Admins can manage category suggestions"
      ON public.category_suggestions FOR ALL
      TO authenticated
      USING (public.is_master_admin_jwt())
      WITH CHECK (public.is_master_admin_jwt());
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 7. HARDEN STORE / PRODUCT OWNERSHIP RLS
--    Owner must have approved store AND account_type = 'store_admin' + approved
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'products') THEN
    DROP POLICY IF EXISTS "products_owner_insert_approved_store" ON public.products;
    CREATE POLICY "products_owner_insert_approved_store"
      ON public.products FOR INSERT TO authenticated
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND store_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.stores s
          JOIN public.profiles p ON p.id = auth.uid()
          WHERE s.id::text = products.store_id::text
            AND s.owner_user_id = auth.uid()
            AND s.status = 'approved'
            AND COALESCE(s.is_active, true) = true
            AND p.account_type = 'store_admin'
            AND p.approval_status = 'approved'
        )
      );

    DROP POLICY IF EXISTS "products_owner_update_approved_store" ON public.products;
    CREATE POLICY "products_owner_update_approved_store"
      ON public.products FOR UPDATE TO authenticated
      USING (
        auth.uid() IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.stores s
          JOIN public.profiles p ON p.id = auth.uid()
          WHERE s.id::text = products.store_id::text
            AND s.owner_user_id = auth.uid()
            AND s.status = 'approved'
            AND COALESCE(s.is_active, true) = true
            AND p.account_type = 'store_admin'
            AND p.approval_status = 'approved'
        )
      )
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND store_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.stores s
          JOIN public.profiles p ON p.id = auth.uid()
          WHERE s.id::text = products.store_id::text
            AND s.owner_user_id = auth.uid()
            AND s.status = 'approved'
            AND COALESCE(s.is_active, true) = true
            AND p.account_type = 'store_admin'
            AND p.approval_status = 'approved'
        )
      );
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 8. HARDEN DRIVER, SERVICE PROVIDER, EDUCATION, AND JOB RLS POLICIES
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'driver_profiles') THEN
    DROP POLICY IF EXISTS "Drivers can manage own profile" ON public.driver_profiles;
    CREATE POLICY "Drivers can manage own profile"
      ON public.driver_profiles FOR ALL TO authenticated
      USING (driver_id = auth.uid() AND public.is_approved_driver_uid(auth.uid()))
      WITH CHECK (driver_id = auth.uid() AND public.is_approved_driver_uid(auth.uid()));
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ride_bookings') THEN
    DROP POLICY IF EXISTS "Drivers can view assigned or open rides" ON public.ride_bookings;
    CREATE POLICY "Drivers can view assigned or open rides"
      ON public.ride_bookings FOR SELECT TO authenticated
      USING (
        (driver_id = auth.uid() AND public.is_approved_driver_uid(auth.uid()))
        OR (
          status = 'requested'
          AND public.is_approved_driver_uid(auth.uid())
          AND EXISTS (
            SELECT 1 FROM public.driver_profiles dp
            WHERE dp.driver_id = auth.uid()
              AND dp.is_online = true
              AND dp.is_available = true
              AND dp.vehicle_category = ride_bookings.vehicle_category
          )
        )
      );

    DROP POLICY IF EXISTS "Drivers can update assigned rides" ON public.ride_bookings;
    CREATE POLICY "Drivers can update assigned rides"
      ON public.ride_bookings FOR UPDATE TO authenticated
      USING (driver_id = auth.uid() AND public.is_approved_driver_uid(auth.uid()))
      WITH CHECK (driver_id = auth.uid() AND public.is_approved_driver_uid(auth.uid()));
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_providers') THEN
    DROP POLICY IF EXISTS "Providers can manage own record" ON public.service_providers;
    CREATE POLICY "Providers can manage own record"
      ON public.service_providers FOR ALL TO authenticated
      USING (
        auth.uid() = user_id
        AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.approval_status = 'approved'
            AND p.account_type IN ('service_provider', 'educational_provider')
        )
      )
      WITH CHECK (
        auth.uid() = user_id
        AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.approval_status = 'approved'
            AND p.account_type IN ('service_provider', 'educational_provider')
        )
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_listings') THEN
    DROP POLICY IF EXISTS "Providers can manage own listings" ON public.service_listings;
    CREATE POLICY "Providers can manage own listings"
      ON public.service_listings FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          JOIN public.profiles p ON p.id = auth.uid()
          WHERE sp.id = service_listings.provider_id
            AND sp.user_id = auth.uid()
            AND COALESCE(sp.is_approved, true) = true
            AND COALESCE(sp.is_active, true) = true
            AND p.approval_status = 'approved'
            AND p.account_type = 'service_provider'
            AND lower(COALESCE(p.provider_type, '')) <> 'driver'
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          JOIN public.profiles p ON p.id = auth.uid()
          WHERE sp.id = service_listings.provider_id
            AND sp.user_id = auth.uid()
            AND COALESCE(sp.is_approved, true) = true
            AND COALESCE(sp.is_active, true) = true
            AND p.approval_status = 'approved'
            AND p.account_type = 'service_provider'
            AND lower(COALESCE(p.provider_type, '')) <> 'driver'
        )
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'job_postings') THEN
    DROP POLICY IF EXISTS "Employers can manage own jobs" ON public.job_postings;
    CREATE POLICY "Employers can manage own jobs"
      ON public.job_postings FOR ALL TO authenticated
      USING (
        auth.uid() = employer_id
        AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.approval_status = 'approved'
            AND p.account_type = 'employer'
        )
      )
      WITH CHECK (
        auth.uid() = employer_id
        AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.approval_status = 'approved'
            AND p.account_type = 'employer'
        )
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'education_classes') THEN
    DROP POLICY IF EXISTS "Education providers can manage own classes" ON public.education_classes;
    CREATE POLICY "Education providers can manage own classes"
      ON public.education_classes FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          JOIN public.profiles p ON p.id = auth.uid()
          WHERE sp.id = education_classes.provider_id
            AND sp.user_id = auth.uid()
            AND p.approval_status = 'approved'
            AND p.account_type = 'educational_provider'
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          JOIN public.profiles p ON p.id = auth.uid()
          WHERE sp.id = education_classes.provider_id
            AND sp.user_id = auth.uid()
            AND p.approval_status = 'approved'
            AND p.account_type = 'educational_provider'
        )
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
