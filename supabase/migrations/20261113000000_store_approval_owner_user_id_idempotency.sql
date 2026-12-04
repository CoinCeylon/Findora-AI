-- =========================================================================
-- Findora AI: Idempotent Store Approval, Owner Linking & Tenant Isolation
-- Migration: 20261113000000_store_approval_owner_user_id_idempotency.sql
-- Strictly additive & idempotent: preserves existing data, enforces
-- stores.owner_user_id -> auth.users(id), and prevents duplicate stores.
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------------------
-- 1. ENSURE public.stores EXISTS WITH TRUSTED OWNER COLUMN & NO FAKE DEFAULTS
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  contact_email text,
  contact_phone text,
  tax_id text,
  native_currency text NOT NULL DEFAULT 'LKR',
  currency char(3) NOT NULL DEFAULT 'LKR',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','suspended','rejected')),
  physical_address text,
  address text,
  city text,
  district text,
  province text,
  postal_code text,
  country text NOT NULL DEFAULT 'Sri Lanka',
  country_code char(2) NOT NULL DEFAULT 'LK',
  formatted_address text,
  place_id text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  geo_lat numeric(10,7),
  geo_lng numeric(10,7),
  service_radius_km numeric(7,2) DEFAULT 15,
  opening_hours text,
  base_delivery_fee numeric(12,2) NOT NULL DEFAULT 0,
  min_order numeric(12,2) NOT NULL DEFAULT 0,
  free_delivery_threshold numeric(12,2) NOT NULL DEFAULT 0,
  pickup_enabled boolean NOT NULL DEFAULT true,
  rejection_reason text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS owner_user_id uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS tax_id text,
  ADD COLUMN IF NOT EXISTS native_currency text DEFAULT 'LKR',
  ADD COLUMN IF NOT EXISTS currency char(3) DEFAULT 'LKR',
  ADD COLUMN IF NOT EXISTS physical_address text,
  ADD COLUMN IF NOT EXISTS district text,
  ADD COLUMN IF NOT EXISTS province text,
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS country text DEFAULT 'Sri Lanka',
  ADD COLUMN IF NOT EXISTS formatted_address text,
  ADD COLUMN IF NOT EXISTS place_id text,
  ADD COLUMN IF NOT EXISTS latitude numeric(10,7),
  ADD COLUMN IF NOT EXISTS longitude numeric(10,7),
  ADD COLUMN IF NOT EXISTS geo_lat numeric(10,7),
  ADD COLUMN IF NOT EXISTS geo_lng numeric(10,7),
  ADD COLUMN IF NOT EXISTS service_radius_km numeric(7,2) DEFAULT 15,
  ADD COLUMN IF NOT EXISTS opening_hours text,
  ADD COLUMN IF NOT EXISTS base_delivery_fee numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS min_order numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS free_delivery_threshold numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pickup_enabled boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS reviewed_by text,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

-- Backfill owner_user_id from legacy owner_id column if it exists
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'owner_id'
  ) THEN
    UPDATE public.stores
    SET owner_user_id = owner_id
    WHERE owner_user_id IS NULL AND owner_id IS NOT NULL;
  END IF;
END $$;

-- Ensure one store per merchant owner (prevents duplicate stores on retry)
CREATE INDEX IF NOT EXISTS idx_stores_owner_user_id ON public.stores(owner_user_id);
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'uidx_stores_owner_user_id'
  ) THEN
    CREATE UNIQUE INDEX uidx_stores_owner_user_id
      ON public.stores(owner_user_id)
      WHERE owner_user_id IS NOT NULL;
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- -------------------------------------------------------------------------
-- 2. ALIGN public.profiles & store_admin_profiles LINK COLUMNS
-- -------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS store_id text,
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS requested_store_name text,
  ADD COLUMN IF NOT EXISTS requested_store_city text,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS formatted_address text,
  ADD COLUMN IF NOT EXISTS place_id text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS reviewed_by text,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'store_admin_profiles'
  ) THEN
    ALTER TABLE public.store_admin_profiles
      ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
      ADD COLUMN IF NOT EXISTS store_id text;
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 3. LEAST-PRIVILEGE RLS FOR stores
-- -------------------------------------------------------------------------
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stores_public_approved" ON public.stores;
CREATE POLICY "stores_public_approved" ON public.stores
  FOR SELECT TO anon, authenticated
  USING (status = 'approved');

DROP POLICY IF EXISTS "stores_owner_read" ON public.stores;
CREATE POLICY "stores_owner_read" ON public.stores
  FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "stores_service_role_all" ON public.stores;
CREATE POLICY "stores_service_role_all" ON public.stores
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

-- -------------------------------------------------------------------------
-- 4. IDEMPOTENT TRANSACTIONAL STORE APPROVAL FUNCTION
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

  -- Authorize caller unless invoked directly with service_role
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND (is_platform_approver = true OR role IN ('super_admin', 'master_admin'))
    ) AND NOT (lower(COALESCE(auth.jwt()->>'email', '')) IN ('ffahamra@gmail.com', 'fahhamfaha@gmail.com', 'aigemini049@gmail.com')) THEN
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

  -- Reuse existing store owned by this applicant if present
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

  -- Link profile cleanly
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

  -- Link store_admin_profiles if table exists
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

  -- Ensure role row exists
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'user_roles'
  ) THEN
    BEGIN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (p_applicant_id, 'admin')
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
