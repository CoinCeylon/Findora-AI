-- =========================================================================
-- Findora AI: Safe Master Admin Approvals & Non-Customer Gate Migration
-- Migration: 20261109040000_master_admin_approvals.sql
-- Strictly additive and fail-closed: preserves all existing data.
-- =========================================================================

BEGIN;

-- 1. ADD AUDIT AND REJECTION COLUMNS TO public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- 2. ADD COLUMNS TO public.service_providers IF PRESENT
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_providers') THEN
    ALTER TABLE public.service_providers
      ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
      ADD COLUMN IF NOT EXISTS reviewed_by TEXT,
      ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
  END IF;
END $$;

-- 3. ADD COLUMNS TO public.stores IF PRESENT
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'stores') THEN
    ALTER TABLE public.stores
      ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
      ADD COLUMN IF NOT EXISTS reviewed_by TEXT,
      ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
  END IF;
END $$;

-- 4. UPDATE handle_new_user TRIGGER FUNCTION:
-- Zero-privilege default: Non-customer accounts start with role = 'customer'
-- and approval_status = 'pending' until explicitly authorized by Master Admin.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := 'customer';
  v_account_type TEXT;
  v_approval_status TEXT := 'approved';
  v_full_name TEXT;
  v_display_name TEXT;
  v_is_master BOOLEAN := false;
BEGIN
  v_account_type := COALESCE(NEW.raw_user_meta_data->>'account_type', 'customer');
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'display_name',
    split_part(NEW.email, '@', 1)
  );
  v_display_name := v_full_name;

  -- Strictly prevent privilege escalation: check trusted master email list
  v_is_master := (lower(NEW.email) IN ('ffahamra@gmail.com', 'fahhamfaha@gmail.com', 'aigemini049@gmail.com'));

  IF v_is_master THEN
    v_role := 'master_admin';
    v_approval_status := 'approved';
  ELSIF v_account_type IN ('store_admin', 'service_provider', 'educational_provider', 'employer') THEN
    -- Non-customer accounts start as customer with pending approval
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

  -- Synchronize with user_roles
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, v_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 5. FUNCTION: platform_review_application (Supports Master Admin Review + Rejection Reason)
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
  v_decision TEXT := lower(p_decision);
  v_reviewer_email TEXT;
BEGIN
  IF v_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected.' USING ERRCODE = '22023';
  END IF;

  -- Verify caller is Master Admin or Platform Approver
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (is_platform_approver = true OR role IN ('super_admin', 'master_admin'))
  ) AND NOT (lower(auth.jwt()->>'email') IN ('ffahamra@gmail.com', 'fahhamfaha@gmail.com', 'aigemini049@gmail.com')) THEN
    RAISE EXCEPTION 'Access denied. Master Admin or Platform Approver authorization required.' USING ERRCODE = '42501';
  END IF;

  v_reviewer_email := COALESCE(auth.jwt()->>'email', 'Master Admin');

  -- Locate applicant by profile ID or provider ID
  SELECT id, account_type INTO v_user_id, v_account_type
  FROM public.profiles
  WHERE id::TEXT = p_applicant_id OR provider_id = p_applicant_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Applicant profile not found.' USING ERRCODE = 'P0002';
  END IF;

  -- Update profile with decision and audit details
  UPDATE public.profiles
  SET 
    approval_status = v_decision,
    role = CASE WHEN v_decision = 'approved' THEN 'admin' ELSE 'customer' END,
    rejection_reason = CASE WHEN v_decision = 'rejected' THEN p_rejection_reason ELSE NULL END,
    reviewed_by = v_reviewer_email,
    reviewed_at = now(),
    updated_at = now()
  WHERE id = v_user_id;

  -- Update user_roles
  IF v_decision = 'approved' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_user_id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles
    WHERE user_id = v_user_id AND role = 'admin';
  END IF;

  -- Update service_providers if linked
  UPDATE public.service_providers
  SET 
    status = v_decision,
    is_approved = (v_decision = 'approved'),
    rejection_reason = CASE WHEN v_decision = 'rejected' THEN p_rejection_reason ELSE NULL END,
    reviewed_by = v_reviewer_email,
    reviewed_at = now(),
    updated_at = now()
  WHERE user_id = v_user_id OR id = p_applicant_id;

  -- Update stores if linked
  UPDATE public.stores
  SET 
    status = v_decision,
    rejection_reason = CASE WHEN v_decision = 'rejected' THEN p_rejection_reason ELSE NULL END,
    reviewed_by = v_reviewer_email,
    reviewed_at = now(),
    updated_at = now()
  WHERE owner_id = v_user_id OR id IN (SELECT store_id FROM public.profiles WHERE id = v_user_id);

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

NOTIFY pgrst, 'reload schema';

COMMIT;
