-- =========================================================================
-- Findora AI: Safe Additive Registration, Profiles & Roles Alignment Migration
-- Migration: 20261111000000_safe_profiles_registration_alignment.sql
-- Strictly safe and additive: preserves all existing data and tables.
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------------------
-- 1. ADDITIVE SCHEMA ENHANCEMENT FOR public.profiles
-- -------------------------------------------------------------------------
-- Add all columns needed for full customer, store, and service-provider profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS provider_type TEXT,
  ADD COLUMN IF NOT EXISTS provider_id TEXT,
  ADD COLUMN IF NOT EXISTS requested_store_name TEXT,
  ADD COLUMN IF NOT EXISTS requested_store_city TEXT,
  ADD COLUMN IF NOT EXISTS requested_provider_name TEXT,
  ADD COLUMN IF NOT EXISTS requested_provider_type TEXT,
  ADD COLUMN IF NOT EXISTS service_radius_km DOUBLE PRECISION DEFAULT 15.0,
  ADD COLUMN IF NOT EXISTS qualifications TEXT,
  ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS pricing_model TEXT DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS base_price NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS operating_hours TEXT DEFAULT '08:00 - 18:00 (Mon - Sat)',
  ADD COLUMN IF NOT EXISTS profile_image_url TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS store_id TEXT,
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_platform_approver BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS formatted_address TEXT,
  ADD COLUMN IF NOT EXISTS place_id TEXT,
  ADD COLUMN IF NOT EXISTS delivery_locality TEXT,
  ADD COLUMN IF NOT EXISTS delivery_postal_code TEXT,
  ADD COLUMN IF NOT EXISTS delivery_country TEXT DEFAULT 'Sri Lanka',
  ADD COLUMN IF NOT EXISTS preferred_locale TEXT NOT NULL DEFAULT 'en';

-- Synchronize display_name and full_name
UPDATE public.profiles
SET full_name = display_name
WHERE (full_name IS NULL OR full_name = '') AND (display_name IS NOT NULL AND display_name <> '');

UPDATE public.profiles
SET display_name = full_name
WHERE (display_name IS NULL OR display_name = '') AND (full_name IS NOT NULL AND full_name <> '');

-- -------------------------------------------------------------------------
-- 2. VALIDATION CONSTRAINTS (EXCEPTION-SAFE)
-- -------------------------------------------------------------------------
DO $$ BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('customer', 'admin', 'store_admin', 'service_provider', 'master_admin', 'platform_approver'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_type_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_account_type_check
    CHECK (account_type IN ('customer', 'job_seeker', 'store_admin', 'service_provider', 'educational_provider', 'employer'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_approval_status_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_approval_status_check
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- -------------------------------------------------------------------------
-- 3. PROVISION APPLICATION TABLES IF NOT EXISTS
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT,
  physical_address TEXT,
  formatted_address TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  rejection_reason TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.service_providers (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  provider_type TEXT NOT NULL,
  contact_person TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  city TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  service_radius_km DOUBLE PRECISION DEFAULT 15.0,
  description TEXT,
  is_approved BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  rejection_reason TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  category_details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'service_provider', 'store_admin', 'platform_approver', 'master_admin', 'admin')),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

-- -------------------------------------------------------------------------
-- 4. PERFORMANCE & LOOKUP INDEXES
-- -------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(lower(email));
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_account_type ON public.profiles(account_type);
CREATE INDEX IF NOT EXISTS idx_profiles_approval_status ON public.profiles(approval_status);
CREATE INDEX IF NOT EXISTS idx_stores_owner_id ON public.stores(owner_id);
CREATE INDEX IF NOT EXISTS idx_stores_status ON public.stores(status);
CREATE INDEX IF NOT EXISTS idx_service_providers_user_id ON public.service_providers(user_id);
CREATE INDEX IF NOT EXISTS idx_service_providers_status ON public.service_providers(status);

-- -------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (Zero Privilege Escalation)
-- -------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 5a. Profiles policies
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_select_public_approved" ON public.profiles;
CREATE POLICY "profiles_select_public_approved" ON public.profiles
  FOR SELECT TO anon, authenticated
  USING (
    approval_status = 'approved' AND account_type IN ('store_admin', 'service_provider', 'educational_provider', 'employer')
  );

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND role IN ('customer', 'store_admin', 'service_provider')
    AND is_platform_approver = false
  );

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND is_platform_approver IS NOT DISTINCT FROM (SELECT p.is_platform_approver FROM public.profiles p WHERE p.id = auth.uid())
    AND role IS NOT DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND approval_status IS NOT DISTINCT FROM (SELECT p.approval_status FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "profiles_service_role_all" ON public.profiles;
CREATE POLICY "profiles_service_role_all" ON public.profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 5b. Stores policies
DROP POLICY IF EXISTS "stores_select_approved" ON public.stores;
CREATE POLICY "stores_select_approved" ON public.stores
  FOR SELECT TO anon, authenticated
  USING (status = 'approved' OR auth.uid() = owner_id);

DROP POLICY IF EXISTS "stores_service_role_all" ON public.stores;
CREATE POLICY "stores_service_role_all" ON public.stores
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 5c. Service providers policies
DROP POLICY IF EXISTS "service_providers_select_approved" ON public.service_providers;
CREATE POLICY "service_providers_select_approved" ON public.service_providers
  FOR SELECT TO anon, authenticated
  USING (status = 'approved' OR auth.uid() = user_id);

DROP POLICY IF EXISTS "service_providers_service_role_all" ON public.service_providers;
CREATE POLICY "service_providers_service_role_all" ON public.service_providers
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 5d. User roles policies
DROP POLICY IF EXISTS "user_roles_select_own" ON public.user_roles;
CREATE POLICY "user_roles_select_own" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_roles_service_role_all" ON public.user_roles;
CREATE POLICY "user_roles_service_role_all" ON public.user_roles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- -------------------------------------------------------------------------
-- 6. TRIGGER ON AUTH.USERS (Safely creates customer or pending provider profile)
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

  -- Master Admin check based on trusted email list
  v_is_master := (lower(NEW.email) IN ('ffahamra@gmail.com', 'fahhamfaha@gmail.com', 'aigemini049@gmail.com'));

  IF v_is_master THEN
    v_role := 'master_admin';
    v_approval_status := 'approved';
  ELSIF v_account_type IN ('store_admin', 'service_provider', 'educational_provider', 'employer') THEN
    v_role := 'customer';
    v_approval_status := 'pending';
  ELSE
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
    account_type = EXCLUDED.account_type,
    updated_at = now();

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, v_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never abort user creation in auth.users if optional profile columns fail
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

COMMIT;
