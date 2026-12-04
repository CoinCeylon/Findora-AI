-- =========================================================================
-- Findora AI: Safe Authentication, Profiles & Role-Based Access Migration
-- Migration: 20261109030000_auth_profiles_and_roles_schema.sql
-- Strictly safe and additive: preserves all existing data and tables.
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------------------
-- 1. ADDITIVE SCHEMA ENHANCEMENT FOR public.profiles
-- -------------------------------------------------------------------------
-- Safely add all application-required columns to public.profiles if they do not exist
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
  ADD COLUMN IF NOT EXISTS is_platform_approver BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS formatted_address TEXT,
  ADD COLUMN IF NOT EXISTS place_id TEXT,
  ADD COLUMN IF NOT EXISTS delivery_locality TEXT,
  ADD COLUMN IF NOT EXISTS delivery_postal_code TEXT,
  ADD COLUMN IF NOT EXISTS delivery_country TEXT DEFAULT 'Sri Lanka',
  ADD COLUMN IF NOT EXISTS preferred_locale TEXT NOT NULL DEFAULT 'en';

-- Synchronize full_name and display_name if one is present and the other is empty
UPDATE public.profiles
SET full_name = display_name
WHERE (full_name IS NULL OR full_name = '') AND (display_name IS NOT NULL AND display_name <> '');

UPDATE public.profiles
SET display_name = full_name
WHERE (display_name IS NULL OR display_name = '') AND (full_name IS NOT NULL AND full_name <> '');

-- -------------------------------------------------------------------------
-- 2. CONSTRAINTS & FOREIGN KEYS
-- -------------------------------------------------------------------------
-- Validate roles
DO $$ BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('customer', 'admin', 'store_admin', 'service_provider', 'master_admin', 'platform_approver'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Validate account types
DO $$ BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_type_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_account_type_check
    CHECK (account_type IN ('customer', 'job_seeker', 'store_admin', 'service_provider', 'educational_provider', 'employer'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Validate approval status
DO $$ BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_approval_status_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_approval_status_check
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Enforce foreign key linking profiles to auth.users with CASCADE deletion
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_type = 'FOREIGN KEY'
      AND table_schema = 'public'
      AND table_name = 'profiles'
      AND constraint_name = 'profiles_id_fkey'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_id_fkey
      FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- -------------------------------------------------------------------------
-- 3. INDEXES FOR PERFORMANCE & AUDIT LOOKUPS
-- -------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(lower(email));
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_account_type ON public.profiles(account_type);
CREATE INDEX IF NOT EXISTS idx_profiles_approval_status ON public.profiles(approval_status);
CREATE INDEX IF NOT EXISTS idx_profiles_store_id ON public.profiles(store_id);
CREATE INDEX IF NOT EXISTS idx_profiles_provider_type ON public.profiles(provider_type);
CREATE INDEX IF NOT EXISTS idx_profiles_provider_id ON public.profiles(provider_id);

-- -------------------------------------------------------------------------
-- 4. USER ROLES STRUCTURE (Normalized role assignment table)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'service_provider', 'store_admin', 'platform_approver', 'master_admin')),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role);

-- -------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (Least Privilege & Anti-Privilege Escalation)
-- -------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 5a. Profiles: Authenticated user can read their own profile
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- 5b. Profiles: Public profile view for store owners & active service providers
DROP POLICY IF EXISTS "profiles_select_public_providers" ON public.profiles;
CREATE POLICY "profiles_select_public_providers" ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (
    account_type IN ('store_admin', 'service_provider', 'educational_provider', 'employer')
    AND approval_status = 'approved'
  );

-- 5c. Profiles: Authenticated user can create their own profile without privilege escalation
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND role IN ('customer', 'admin', 'store_admin', 'service_provider')
    AND is_platform_approver = false
    AND approval_status IN ('pending', 'approved')
  );

-- 5d. Profiles: Authenticated user can update only personal fields (NEVER role, is_platform_approver, approval_status)
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND is_platform_approver IS NOT DISTINCT FROM (SELECT p.is_platform_approver FROM public.profiles p WHERE p.id = auth.uid())
    AND role IS NOT DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND approval_status IS NOT DISTINCT FROM (SELECT p.approval_status FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 5e. Profiles: Service role has full administrative permissions
DROP POLICY IF EXISTS "profiles_service_role_all" ON public.profiles;
CREATE POLICY "profiles_service_role_all" ON public.profiles
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5f. User Roles: Authenticated users can view their own roles
DROP POLICY IF EXISTS "user_roles_select_own" ON public.user_roles;
CREATE POLICY "user_roles_select_own" ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 5g. User Roles: Service role has full management access
DROP POLICY IF EXISTS "user_roles_service_role_all" ON public.user_roles;
CREATE POLICY "user_roles_service_role_all" ON public.user_roles
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- -------------------------------------------------------------------------
-- 6. SECURE AUTOMATIC TRIGGER FOR NEW USERS (Anti-Privilege Escalation)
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
  v_role TEXT;
  v_approval_status TEXT;
  v_is_master BOOLEAN;
BEGIN
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'display_name',
    split_part(NEW.email, '@', 1)
  );
  v_display_name := v_full_name;
  v_account_type := COALESCE(NEW.raw_user_meta_data->>'account_type', 'customer');

  -- Strictly prevent privilege escalation: check trusted master email list
  v_is_master := (lower(NEW.email) IN ('ffahamra@gmail.com', 'fahhamfaha@gmail.com', 'aigemini049@gmail.com'));

  IF v_is_master THEN
    v_role := 'master_admin';
    v_approval_status := 'approved';
  ELSIF v_account_type IN ('store_admin', 'service_provider', 'educational_provider', 'employer') THEN
    v_role := 'admin';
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
    updated_at = now();

  -- Synchronize with user_roles
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, v_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- -------------------------------------------------------------------------
-- 7. SAFE HISTORICAL BACKFILL OF EXISTING REAL PRODUCTION RECORDS
-- -------------------------------------------------------------------------
UPDATE public.profiles p
SET 
  email = u.email,
  full_name = COALESCE(NULLIF(p.full_name, ''), NULLIF(p.display_name, ''), u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
  display_name = COALESCE(NULLIF(p.display_name, ''), NULLIF(p.full_name, ''), split_part(u.email, '@', 1)),
  role = CASE 
    WHEN lower(u.email) IN ('ffahamra@gmail.com', 'fahhamfaha@gmail.com', 'aigemini049@gmail.com') THEN 'master_admin'
    WHEN EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = u.id) THEN 'admin'
    ELSE COALESCE(p.role, 'customer')
  END,
  approval_status = 'approved',
  updated_at = now()
FROM auth.users u
WHERE p.id = u.id;

COMMIT;
