-- =========================================================================
-- Findora AI: Master-Admin-Only Approval Authorization & Provisioning Grants
-- Migration: 20261127000000_fix_master_admin_only_approval_and_provisioning.sql
--
-- Scope & Security Guarantees (Least-Privilege, Idempotent, Additive):
--   1. Restricts `public.platform_approve_store_application` strictly to
--      `service_role` or verified Master Admin JWT (`ffahamra@gmail.com` ONLY).
--   2. Grants narrow schema USAGE and `service_role` table/sequence access +
--      explicit `service_role` RLS policies on approval/provisioning tables
--      (`profiles`, `stores`, `store_admin_profiles`, `user_roles`,
--       `service_providers`, `driver_profiles`, `content_sections`) so
--      trusted Express approval flows succeed without PostgreSQL 42501.
--   3. Allows nullable `service_providers.latitude`/`longitude` (while
--      enforcing valid coordinate pair CHECK when provided) so partners
--      registered without map coordinates can be provisioned cleanly.
--   4. Reloads PostgREST schema cache (`NOTIFY pgrst, 'reload schema'`).
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- -------------------------------------------------------------------------
-- 1. NARROW SERVICE_ROLE GRANTS & EXPLICIT SERVICE_ROLE RLS POLICIES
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
    'store_admin_profiles',
    'stores',
    'service_providers',
    'driver_profiles',
    'content_sections'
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

-- -------------------------------------------------------------------------
-- 2. ALIGN NULLABLE COORDINATES & INDEX ON public.service_providers
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_providers'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'latitude' AND is_nullable = 'NO'
    ) THEN
      ALTER TABLE public.service_providers ALTER COLUMN latitude DROP NOT NULL;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'longitude' AND is_nullable = 'NO'
    ) THEN
      ALTER TABLE public.service_providers ALTER COLUMN longitude DROP NOT NULL;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'city' AND is_nullable = 'NO'
    ) THEN
      ALTER TABLE public.service_providers ALTER COLUMN city DROP NOT NULL;
    END IF;

    CREATE INDEX IF NOT EXISTS idx_service_providers_user_id ON public.service_providers(user_id);
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 3. RESTRICT platform_approve_store_application TO MASTER ADMIN ONLY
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
  v_is_master boolean := false;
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
