-- =========================================================================
-- Findora AI: Fix Approval Sync, Role Constraints, User Trigger & Linking
-- Migration: 20261125000000_fix_approval_linking_roles_and_constraints.sql
-- Additive & idempotent migration for project osrtxxchcwyscmhzxxve.
-- Fixes:
--   1. public.profiles.user_id alignment + provider_id / provider_type / retail_category columns
--   2. profiles_account_type_check, profiles_role_check, user_roles_role_check including driver/educator/employer
--   3. handle_new_user() trigger preserving full provider/driver/educator/employer metadata safely
--   4. stores.owner_user_id backfill from legacy owner_id + optional nullable lat/lng in platform_approve_store_application
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------------------
-- 1. ENSURE public.profiles COLUMNS EXIST & UPDATE CHECK CONSTRAINTS SAFELY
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

UPDATE public.profiles
SET user_id = id
WHERE user_id IS NULL AND id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uidx_profiles_user_id ON public.profiles(user_id) WHERE user_id IS NOT NULL;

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

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('customer', 'driver', 'admin', 'platform_approver', 'master_admin', 'super_admin'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_approval_status_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_approval_status_check
  CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended'));

-- -------------------------------------------------------------------------
-- 2. ALIGN public.user_roles CONSTRAINTS FOR ALL SUPPORTED ROLES
-- -------------------------------------------------------------------------
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'user_roles'
  ) THEN
    ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
    ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_role_check
      CHECK (role IN (
        'customer',
        'job_seeker',
        'store_admin',
        'service_provider',
        'driver',
        'educational_provider',
        'employer',
        'admin',
        'platform_approver',
        'master_admin',
        'super_admin'
      ));
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 3. BACKFILL public.stores.owner_user_id & CHECK CONSTRAINTS IF PRESENT
-- -------------------------------------------------------------------------
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'owner_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'owner_user_id'
  ) THEN
    UPDATE public.stores
    SET owner_user_id = owner_id
    WHERE owner_user_id IS NULL AND owner_id IS NOT NULL;
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 4. SAFE TRIGGER handle_new_user() FOR ALL ACCOUNT TYPES INCLUDING DRIVER
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_acct text := COALESCE(NULLIF(trim(new.raw_user_meta_data->>'account_type'), ''), 'customer');
  v_prov_type text := NULLIF(trim(new.raw_user_meta_data->>'provider_type'), '');
  v_acct text;
  v_approval text;
  v_name text := COALESCE(
    NULLIF(trim(new.raw_user_meta_data->>'display_name'), ''),
    NULLIF(trim(new.raw_user_meta_data->>'full_name'), ''),
    split_part(COALESCE(new.email, ''), '@', 1),
    'User'
  );
BEGIN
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

  v_approval := CASE
    WHEN v_acct IN ('store_admin', 'service_provider', 'driver', 'educational_provider', 'employer') THEN 'pending'
    ELSE 'approved'
  END;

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
    'customer',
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
    updated_at = now();

  RETURN new;
END;
$$;

-- -------------------------------------------------------------------------
-- 5. ALLOW LEGACY STORE APPLICATIONS WITHOUT LAT/LNG IN RPC APPROVAL FUNCTION
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.platform_approve_store_application(
  p_applicant_id uuid,
  p_reviewer_email text DEFAULT 'Master Admin'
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
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND (is_platform_approver = true OR role IN ('super_admin', 'master_admin'))
    ) AND NOT (lower(COALESCE(auth.jwt()->>'email', '')) IN ('ffahamra@gmail.com')) THEN
      RAISE EXCEPTION 'Access denied. Master Admin or Platform Approver authorization required.' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT id, email, raw_user_meta_data INTO v_user
  FROM auth.users
  WHERE id = p_applicant_id;

  IF v_user.id IS NULL THEN
    RAISE EXCEPTION 'Applicant Auth user not found.' USING ERRCODE = 'P0002';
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

  UPDATE public.profiles
  SET
    store_id = v_store_id_text,
    role = 'admin',
    account_type = 'store_admin',
    approval_status = 'approved',
    rejection_reason = NULL,
    reviewed_by = p_reviewer_email,
    reviewed_at = v_now,
    updated_at = v_now
  WHERE id = p_applicant_id;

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

NOTIFY pgrst, 'reload schema';

COMMIT;
