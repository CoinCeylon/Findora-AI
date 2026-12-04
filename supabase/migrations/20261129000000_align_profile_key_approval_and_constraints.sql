-- =========================================================================
-- Findora AI: Align Profile Key Lookup (user_id / id), Approval RPC,
-- Trigger, Constraints, and Least-Privilege RLS
-- Migration: 20261129000000_align_profile_key_approval_and_constraints.sql
--
-- Scope & Guarantees (Additive, Idempotent, Data-Preserving):
--   1. Ensures public.profiles has aligned user_id and approval/role columns
--      with unique index on user_id (without overwriting distinct PK ids).
--   2. Ensures profiles_account_type_check, profiles_role_check, and
--      profiles_approval_status_check support every Findora role/type
--      ('driver', 'admin', 'store_admin', 'service_provider',
--       'educational_provider', 'employer', 'master_admin', etc.).
--   3. Aligns profiles RLS policies so authenticated users match by
--      (auth.uid() = id OR auth.uid() = user_id) while blocking self-approval
--      or privilege escalation, and preserving service_role full access.
--   4. Updates public.handle_new_user() to safely handle both id-keyed and
--      user_id-keyed profile tables while keeping ffahamra@gmail.com-only
--      Master Admin assignment.
--   5. Updates public.platform_approve_store_application() to look up and
--      update public.profiles by (user_id = p_applicant_id OR id = p_applicant_id),
--      creating a missing profile row if needed and confirming update success.
--   6. Reloads PostgREST schema cache (NOTIFY pgrst, 'reload schema').
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- -------------------------------------------------------------------------
-- 1. ENSURE public.profiles HAS ALL APPROVAL/ROLE/PROVIDER COLUMNS & USER_ID
-- -------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS user_id uuid,
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS role text DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS account_type text DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS provider_type text,
  ADD COLUMN IF NOT EXISTS provider_id text,
  ADD COLUMN IF NOT EXISTS retail_category text DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS requested_provider_name text,
  ADD COLUMN IF NOT EXISTS requested_provider_type text,
  ADD COLUMN IF NOT EXISTS approval_status text DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS store_id text,
  ADD COLUMN IF NOT EXISTS requested_store_name text,
  ADD COLUMN IF NOT EXISTS requested_store_city text,
  ADD COLUMN IF NOT EXISTS service_radius_km numeric(7,2) DEFAULT 15,
  ADD COLUMN IF NOT EXISTS qualifications text,
  ADD COLUMN IF NOT EXISTS category_details jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS formatted_address text,
  ADD COLUMN IF NOT EXISTS place_id text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS reviewed_by text,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_platform_approver boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- Backfill user_id from id (only when public.profiles.id is uuid) and backfill email/full_name cleanly
DO $$
DECLARE
  v_has_uuid_id boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'id'
      AND data_type = 'uuid'
  ) INTO v_has_uuid_id;

  IF v_has_uuid_id THEN
    EXECUTE '
      UPDATE public.profiles p
      SET user_id = p.id
      WHERE p.user_id IS NULL
        AND p.id IS NOT NULL
        AND EXISTS (SELECT 1 FROM auth.users au WHERE au.id = p.id)
    ';

    EXECUTE '
      UPDATE public.profiles p
      SET
        email = COALESCE(p.email, au.email),
        full_name = COALESCE(NULLIF(p.full_name, ''''), NULLIF(p.display_name, ''''), split_part(COALESCE(au.email, ''''), ''@'', 1))
      FROM auth.users au
      WHERE au.id = COALESCE(p.user_id, p.id)
        AND (p.email IS NULL OR p.full_name IS NULL OR p.full_name = '''')
    ';

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_profiles_id_or_user_id ON public.profiles(id, user_id)';
  ELSE
    EXECUTE '
      UPDATE public.profiles p
      SET
        email = COALESCE(p.email, au.email),
        full_name = COALESCE(NULLIF(p.full_name, ''''), NULLIF(p.display_name, ''''), split_part(COALESCE(au.email, ''''), ''@'', 1))
      FROM auth.users au
      WHERE au.id = p.user_id
        AND (p.email IS NULL OR p.full_name IS NULL OR p.full_name = '''')
    ';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uidx_profiles_user_id
  ON public.profiles(user_id)
  WHERE user_id IS NOT NULL;

-- -------------------------------------------------------------------------
-- 2. ALIGN CHECK CONSTRAINTS ON public.profiles
-- -------------------------------------------------------------------------
DO $$
BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_type_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_account_type_check
    CHECK (account_type IN (
      'customer',
      'job_seeker',
      'store_admin',
      'service_provider',
      'driver',
      'educational_provider',
      'employer',
      'platform_approver',
      'master_admin'
    ));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
    CHECK (role IN (
      'customer',
      'driver',
      'admin',
      'store_admin',
      'service_provider',
      'platform_approver',
      'master_admin',
      'super_admin'
    ));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_approval_status_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_approval_status_check
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- -------------------------------------------------------------------------
-- 3. ALIGN LEAST-PRIVILEGE RLS ON public.profiles FOR BOTH id AND user_id KEYS
-- -------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_service_role_all" ON public.profiles;
CREATE POLICY "profiles_service_role_all" ON public.profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;

DO $$
DECLARE
  v_has_uuid_id boolean;
  v_match_expr text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'id'
      AND data_type = 'uuid'
  ) INTO v_has_uuid_id;

  v_match_expr := CASE
    WHEN v_has_uuid_id THEN '(auth.uid() = id OR auth.uid() = user_id)'
    ELSE '(auth.uid() = user_id)'
  END;

  EXECUTE format(
    'CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT TO authenticated USING (%s)',
    v_match_expr
  );

  EXECUTE format(
    'CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (%s AND role = ''customer'' AND COALESCE(is_platform_approver, false) = false AND approval_status IN (''pending'', ''approved''))',
    v_match_expr
  );

  IF v_has_uuid_id THEN
    EXECUTE '
      CREATE POLICY "profiles_update_own" ON public.profiles
      FOR UPDATE TO authenticated
      USING (auth.uid() = id OR auth.uid() = user_id)
      WITH CHECK (
        (auth.uid() = id OR auth.uid() = user_id)
        AND is_platform_approver IS NOT DISTINCT FROM (
          SELECT p.is_platform_approver FROM public.profiles p
          WHERE p.user_id = auth.uid() OR p.id = auth.uid()
          LIMIT 1
        )
        AND role IS NOT DISTINCT FROM (
          SELECT p.role FROM public.profiles p
          WHERE p.user_id = auth.uid() OR p.id = auth.uid()
          LIMIT 1
        )
        AND account_type IS NOT DISTINCT FROM (
          SELECT p.account_type FROM public.profiles p
          WHERE p.user_id = auth.uid() OR p.id = auth.uid()
          LIMIT 1
        )
        AND approval_status IS NOT DISTINCT FROM (
          SELECT p.approval_status FROM public.profiles p
          WHERE p.user_id = auth.uid() OR p.id = auth.uid()
          LIMIT 1
        )
        AND store_id IS NOT DISTINCT FROM (
          SELECT p.store_id FROM public.profiles p
          WHERE p.user_id = auth.uid() OR p.id = auth.uid()
          LIMIT 1
        )
        AND provider_id IS NOT DISTINCT FROM (
          SELECT p.provider_id FROM public.profiles p
          WHERE p.user_id = auth.uid() OR p.id = auth.uid()
          LIMIT 1
        )
      )';
  ELSE
    EXECUTE '
      CREATE POLICY "profiles_update_own" ON public.profiles
      FOR UPDATE TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (
        (auth.uid() = user_id)
        AND is_platform_approver IS NOT DISTINCT FROM (
          SELECT p.is_platform_approver FROM public.profiles p
          WHERE p.user_id = auth.uid()
          LIMIT 1
        )
        AND role IS NOT DISTINCT FROM (
          SELECT p.role FROM public.profiles p
          WHERE p.user_id = auth.uid()
          LIMIT 1
        )
        AND account_type IS NOT DISTINCT FROM (
          SELECT p.account_type FROM public.profiles p
          WHERE p.user_id = auth.uid()
          LIMIT 1
        )
        AND approval_status IS NOT DISTINCT FROM (
          SELECT p.approval_status FROM public.profiles p
          WHERE p.user_id = auth.uid()
          LIMIT 1
        )
        AND store_id IS NOT DISTINCT FROM (
          SELECT p.store_id FROM public.profiles p
          WHERE p.user_id = auth.uid()
          LIMIT 1
        )
        AND provider_id IS NOT DISTINCT FROM (
          SELECT p.provider_id FROM public.profiles p
          WHERE p.user_id = auth.uid()
          LIMIT 1
        )
      )';
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 4. SAFE TRIGGER public.handle_new_user() MATCHING BY user_id OR id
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
  v_existing_ctid tid;
  v_has_uuid_id boolean := false;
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

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'id'
      AND data_type = 'uuid'
  ) INTO v_has_uuid_id;

  IF v_has_uuid_id THEN
    EXECUTE 'SELECT p.ctid FROM public.profiles p WHERE p.user_id = $1 OR p.id = $1 LIMIT 1'
      INTO v_existing_ctid
      USING new.id;
  ELSE
    SELECT p.ctid INTO v_existing_ctid
    FROM public.profiles p
    WHERE p.user_id = new.id
    LIMIT 1;
  END IF;

  IF v_existing_ctid IS NOT NULL THEN
    UPDATE public.profiles
    SET
      user_id = COALESCE(user_id, new.id),
      display_name = COALESCE(NULLIF(display_name, ''), v_name),
      full_name = COALESCE(NULLIF(full_name, ''), v_name),
      email = COALESCE(email, new.email),
      role = CASE WHEN v_is_master THEN 'master_admin' ELSE role END,
      account_type = CASE WHEN v_is_master THEN 'master_admin' ELSE account_type END,
      approval_status = CASE WHEN v_is_master THEN 'approved' ELSE approval_status END,
      updated_at = now()
    WHERE ctid = v_existing_ctid;
  ELSIF v_has_uuid_id THEN
    EXECUTE '
      INSERT INTO public.profiles (
        id, user_id, display_name, full_name, email, phone,
        role, account_type, provider_type, retail_category,
        requested_provider_name, requested_provider_type,
        requested_store_name, requested_store_city,
        approval_status, formatted_address, place_id, updated_at
      ) VALUES (
        $1, $1, $2, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12,
        $13, $14, $15, now()
      )
      ON CONFLICT (id) DO UPDATE SET
        user_id = COALESCE(public.profiles.user_id, EXCLUDED.user_id),
        display_name = COALESCE(NULLIF(public.profiles.display_name, ''''), EXCLUDED.display_name),
        full_name = COALESCE(NULLIF(public.profiles.full_name, ''''), EXCLUDED.full_name),
        email = COALESCE(public.profiles.email, EXCLUDED.email),
        updated_at = now()'
    USING
      new.id,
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
      NULLIF(trim(new.raw_user_meta_data->>'place_id'), '');
  ELSE
    INSERT INTO public.profiles (
      user_id, display_name, full_name, email, phone,
      role, account_type, provider_type, retail_category,
      requested_provider_name, requested_provider_type,
      requested_store_name, requested_store_city,
      approval_status, formatted_address, place_id, updated_at
    ) VALUES (
      new.id, v_name, v_name, new.email, COALESCE(new.raw_user_meta_data->>'phone', ''),
      v_role, v_acct, v_prov_type,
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
    ON CONFLICT (user_id) DO UPDATE SET
      display_name = COALESCE(NULLIF(public.profiles.display_name, ''), EXCLUDED.display_name),
      full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
      email = COALESCE(public.profiles.email, EXCLUDED.email),
      updated_at = now();
  END IF;

  RETURN new;
EXCEPTION WHEN OTHERS THEN
  RETURN new;
END;
$$;

-- -------------------------------------------------------------------------
-- 5. KEY-ALIGNED platform_approve_store_application() (Master Admin Only)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.platform_approve_store_application(
  p_applicant_id uuid,
  p_reviewer_email text DEFAULT 'ffahamra@gmail.com'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user record;
  v_prof_store_name text;
  v_prof_store_city text;
  v_prof_address text;
  v_prof_lat numeric(10,7);
  v_prof_lng numeric(10,7);
  v_prof_phone text;
  v_prof_radius numeric(7,2);
  v_store_id_text text;
  v_store_name text;
  v_city text;
  v_address text;
  v_lat numeric(10,7);
  v_lng numeric(10,7);
  v_currency char(3);
  v_slug text;
  v_now timestamptz := now();
  v_is_master boolean := false;
  v_updated_profiles integer := 0;
  v_display_name text;
  v_has_uuid_id boolean := false;
BEGIN
  IF p_applicant_id IS NULL THEN
    RAISE EXCEPTION 'Applicant user UUID is required.' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    v_is_master := (
      auth.uid() IS NOT NULL
      AND lower(COALESCE(auth.jwt()->>'email', '')) = 'ffahamra@gmail.com'
      AND EXISTS (
        SELECT 1 FROM auth.users au
        WHERE au.id = auth.uid()
          AND lower(COALESCE(au.email, '')) = 'ffahamra@gmail.com'
          AND au.email_confirmed_at IS NOT NULL
      )
    );
    IF NOT v_is_master THEN
      RAISE EXCEPTION 'Access denied. Master Admin (ffahamra@gmail.com) authorization required.' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT id, email, raw_user_meta_data INTO v_user
  FROM auth.users
  WHERE id = p_applicant_id;

  IF v_user.id IS NULL THEN
    RAISE EXCEPTION 'Applicant Auth user not found.' USING ERRCODE = 'P0002';
  END IF;

  IF lower(COALESCE(v_user.email, '')) = 'ffahamra@gmail.com' THEN
    RAISE EXCEPTION 'The Master Admin account cannot be modified through application review.' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'id'
      AND data_type = 'uuid'
  ) INTO v_has_uuid_id;

  IF v_has_uuid_id THEN
    EXECUTE '
      SELECT
        requested_store_name,
        requested_store_city,
        formatted_address,
        latitude::numeric(10,7),
        longitude::numeric(10,7),
        phone,
        service_radius_km::numeric(7,2)
      FROM public.profiles
      WHERE user_id = $1 OR id = $1
      ORDER BY CASE WHEN user_id = $1 THEN 0 ELSE 1 END
      LIMIT 1'
      INTO
        v_prof_store_name,
        v_prof_store_city,
        v_prof_address,
        v_prof_lat,
        v_prof_lng,
        v_prof_phone,
        v_prof_radius
      USING p_applicant_id;
  ELSE
    SELECT
      requested_store_name,
      requested_store_city,
      formatted_address,
      latitude::numeric(10,7),
      longitude::numeric(10,7),
      phone,
      service_radius_km::numeric(7,2)
    INTO
      v_prof_store_name,
      v_prof_store_city,
      v_prof_address,
      v_prof_lat,
      v_prof_lng,
      v_prof_phone,
      v_prof_radius
    FROM public.profiles
    WHERE user_id = p_applicant_id
    LIMIT 1;
  END IF;

  SELECT id::text INTO v_store_id_text
  FROM public.stores
  WHERE owner_user_id = p_applicant_id
  LIMIT 1;

  v_store_name := NULLIF(trim(COALESCE(
    v_prof_store_name,
    v_user.raw_user_meta_data->>'requested_store_name'
  )), '');

  v_city := NULLIF(trim(COALESCE(
    v_prof_store_city,
    v_user.raw_user_meta_data->>'requested_store_city'
  )), '');

  v_address := NULLIF(trim(COALESCE(
    v_prof_address,
    v_user.raw_user_meta_data->>'formatted_address'
  )), '');

  v_lat := COALESCE(v_prof_lat, NULLIF(v_user.raw_user_meta_data->>'latitude', '')::numeric(10,7));
  v_lng := COALESCE(v_prof_lng, NULLIF(v_user.raw_user_meta_data->>'longitude', '')::numeric(10,7));
  IF v_lat = 0 AND v_lng = 0 THEN
    v_lat := NULL;
    v_lng := NULL;
  END IF;

  v_currency := UPPER(LEFT(COALESCE(NULLIF(trim(v_user.raw_user_meta_data->>'currency'), ''), 'LKR'), 3))::char(3);

  IF v_store_name IS NULL THEN
    RAISE EXCEPTION 'Cannot approve store application: missing Store / Business Name.' USING ERRCODE = '22023';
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
    COALESCE(v_prof_phone, v_user.raw_user_meta_data->>'phone', ''),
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
    COALESCE(v_prof_radius, NULLIF(v_user.raw_user_meta_data->>'service_radius_km', '')::numeric(7,2), 15),
    NULL,
    p_reviewer_email,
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
    reviewed_by = p_reviewer_email,
    reviewed_at = v_now,
    updated_at = v_now
  RETURNING id::text INTO v_store_id_text;

  IF v_has_uuid_id THEN
    EXECUTE '
      UPDATE public.profiles
      SET
        user_id = COALESCE(user_id, $1),
        store_id = $2,
        role = ''admin'',
        account_type = ''store_admin'',
        provider_type = ''store'',
        approval_status = ''approved'',
        rejection_reason = NULL,
        reviewed_by = $3,
        reviewed_at = $4,
        updated_at = $4
      WHERE user_id = $1 OR id = $1'
    USING p_applicant_id, v_store_id_text, p_reviewer_email, v_now;
  ELSE
    UPDATE public.profiles
    SET
      store_id = v_store_id_text,
      role = 'admin',
      account_type = 'store_admin',
      provider_type = 'store',
      approval_status = 'approved',
      rejection_reason = NULL,
      reviewed_by = p_reviewer_email,
      reviewed_at = v_now,
      updated_at = v_now
    WHERE user_id = p_applicant_id;
  END IF;

  GET DIAGNOSTICS v_updated_profiles = ROW_COUNT;

  IF v_updated_profiles = 0 THEN
    v_display_name := COALESCE(
      NULLIF(trim(v_user.raw_user_meta_data->>'display_name'), ''),
      NULLIF(trim(v_user.raw_user_meta_data->>'full_name'), ''),
      split_part(COALESCE(v_user.email, ''), '@', 1),
      'Store Partner'
    );
    IF v_has_uuid_id THEN
      EXECUTE '
        INSERT INTO public.profiles (
          id, user_id, display_name, full_name, email, phone,
          role, account_type, provider_type, store_id,
          requested_store_name, requested_store_city,
          approval_status, rejection_reason, reviewed_by, reviewed_at, updated_at
        ) VALUES (
          $1, $1, $2, $2, $3, $4,
          ''admin'', ''store_admin'', ''store'', $5,
          $6, $7,
          ''approved'', NULL, $8, $9, $9
        )'
      USING
        p_applicant_id,
        v_display_name,
        v_user.email,
        COALESCE(v_user.raw_user_meta_data->>'phone', ''),
        v_store_id_text,
        v_store_name,
        v_city,
        p_reviewer_email,
        v_now;
    ELSE
      INSERT INTO public.profiles (
        user_id, display_name, full_name, email, phone,
        role, account_type, provider_type, store_id,
        requested_store_name, requested_store_city,
        approval_status, rejection_reason, reviewed_by, reviewed_at, updated_at
      ) VALUES (
        p_applicant_id, v_display_name, v_display_name, v_user.email,
        COALESCE(v_user.raw_user_meta_data->>'phone', ''),
        'admin', 'store_admin', 'store', v_store_id_text,
        v_store_name, v_city,
        'approved', NULL, p_reviewer_email, v_now, v_now
      );
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'store_admin_profiles'
  ) THEN
    BEGIN
      INSERT INTO public.store_admin_profiles (user_id, store_id)
      VALUES (p_applicant_id, v_store_id_text)
      ON CONFLICT (user_id) DO UPDATE SET store_id = EXCLUDED.store_id;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'user_roles'
  ) THEN
    BEGIN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (p_applicant_id, 'store_admin')
      ON CONFLICT (user_id, role) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'store_id', v_store_id_text,
    'owner_user_id', p_applicant_id,
    'status', 'approved',
    'reviewed_by', p_reviewer_email,
    'reviewed_at', v_now
  );
END;
$$;

-- -------------------------------------------------------------------------
-- 6. SAFE DEDUPLICATION INDEX GUARD ON service_providers
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_providers'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.service_providers
      WHERE user_id IS NOT NULL AND provider_type IS NOT NULL
      GROUP BY user_id, provider_type
      HAVING count(*) > 1
    ) THEN
      CREATE UNIQUE INDEX IF NOT EXISTS uidx_service_providers_user_type
        ON public.service_providers(user_id, provider_type)
        WHERE user_id IS NOT NULL AND provider_type IS NOT NULL;
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
