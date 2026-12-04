-- =========================================================================
-- Findora AI: Multi-Service Provider Accounts & Governance Migration
-- Migration: 20261108010000_multiservice_provider_accounts.sql
-- =========================================================================

BEGIN;

-- 1. EXTEND PROFILES TABLE FOR MULTI-SERVICE ROLES & ONBOARDING DATA
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS provider_type TEXT,
  ADD COLUMN IF NOT EXISTS provider_id TEXT,
  ADD COLUMN IF NOT EXISTS requested_provider_name TEXT,
  ADD COLUMN IF NOT EXISTS requested_provider_type TEXT,
  ADD COLUMN IF NOT EXISTS service_radius_km DOUBLE PRECISION DEFAULT 15.0,
  ADD COLUMN IF NOT EXISTS pricing_model TEXT DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS base_price NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS qualifications TEXT,
  ADD COLUMN IF NOT EXISTS operating_hours TEXT DEFAULT '08:00 - 18:00 (Mon - Sat)',
  ADD COLUMN IF NOT EXISTS profile_image_url TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
  ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb;

-- Indexing for profile lookups by account_type and provider_type
CREATE INDEX IF NOT EXISTS idx_profiles_account_type ON public.profiles(account_type);
CREATE INDEX IF NOT EXISTS idx_profiles_provider_type ON public.profiles(provider_type);
CREATE INDEX IF NOT EXISTS idx_profiles_provider_id ON public.profiles(provider_id);

-- 2. WIDEN CATEGORY CONSTRAINTS ON SERVICE LISTINGS & PROVIDERS
ALTER TABLE public.service_listings DROP CONSTRAINT IF EXISTS service_listings_category_check;
ALTER TABLE public.service_listings ADD CONSTRAINT service_listings_category_check CHECK (
  category IN (
    'delivery',
    'mechanic',
    'guide',
    'ayurvedic',
    'pharmacy',
    'hospitality',
    'trades',
    'carpenter',
    'architect',
    'engineer',
    'labour',
    'beauty',
    'beauty_parlour',
    'salon',
    'other'
  )
);

-- Ensure service_providers has category_details column
ALTER TABLE public.service_providers
  ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS qualifications TEXT,
  ADD COLUMN IF NOT EXISTS base_price NUMERIC DEFAULT 0;

-- 3. SERVICE BOOKINGS & TASKS TABLE (For all non-retail provider workflows)
CREATE TABLE IF NOT EXISTS public.service_bookings (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  service_id TEXT REFERENCES public.service_listings(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  customer_email TEXT,
  booking_type TEXT NOT NULL DEFAULT 'service_booking' CHECK (booking_type IN (
    'service_booking',
    'delivery_task',
    'quote_request',
    'reservation',
    'appointment'
  )),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',
    'confirmed',
    'in_progress',
    'completed',
    'cancelled'
  )),
  scheduled_date TEXT,
  scheduled_time TEXT,
  pickup_address TEXT,
  dropoff_address TEXT,
  pickup_latitude DOUBLE PRECISION,
  pickup_longitude DOUBLE PRECISION,
  dropoff_latitude DOUBLE PRECISION,
  dropoff_longitude DOUBLE PRECISION,
  total_amount NUMERIC DEFAULT 0,
  currency TEXT DEFAULT 'LKR',
  notes TEXT,
  proof_of_delivery TEXT,
  vehicle_details TEXT,
  category_details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_bookings_provider ON public.service_bookings(provider_id);
CREATE INDEX IF NOT EXISTS idx_service_bookings_customer ON public.service_bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_service_bookings_status ON public.service_bookings(status);
CREATE INDEX IF NOT EXISTS idx_service_bookings_type ON public.service_bookings(booking_type);
CREATE INDEX IF NOT EXISTS idx_service_bookings_created ON public.service_bookings(created_at DESC);

-- 4. ROW LEVEL SECURITY POLICIES FOR SERVICE PROVIDERS & BOOKINGS
ALTER TABLE public.service_bookings ENABLE ROW LEVEL SECURITY;

-- Service providers can manage their own profile
DROP POLICY IF EXISTS "Providers can manage own record" ON public.service_providers;
CREATE POLICY "Providers can manage own record"
  ON public.service_providers FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Service providers can manage their own listings
DROP POLICY IF EXISTS "Providers can manage own listings" ON public.service_listings;
CREATE POLICY "Providers can manage own listings"
  ON public.service_listings FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.service_providers sp 
      WHERE sp.id = service_listings.provider_id AND sp.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.service_providers sp 
      WHERE sp.id = service_listings.provider_id AND sp.user_id = auth.uid()
    )
  );

-- Providers can view and update their own tasks & bookings
DROP POLICY IF EXISTS "Providers can manage own bookings" ON public.service_bookings;
CREATE POLICY "Providers can manage own bookings"
  ON public.service_bookings FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.service_providers sp 
      WHERE sp.id = service_bookings.provider_id AND sp.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.service_providers sp 
      WHERE sp.id = service_bookings.provider_id AND sp.user_id = auth.uid()
    )
  );

-- Customers can view their own bookings
DROP POLICY IF EXISTS "Customers can view own bookings" ON public.service_bookings;
CREATE POLICY "Customers can view own bookings"
  ON public.service_bookings FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Customers can create booking requests
DROP POLICY IF EXISTS "Customers can create bookings" ON public.service_bookings;
CREATE POLICY "Customers can create bookings"
  ON public.service_bookings FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = customer_id);

-- 5. PLATFORM APPROVER RPC FUNCTIONS
-- Lists all pending store and multi-service provider applications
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
  -- Verify caller has platform approval authority
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (is_platform_approver = true OR role IN ('super_admin', 'master_admin'))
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
    COALESCE(sp.name, p.requested_store_name, p.requested_provider_name, 'Business') AS requested_name,
    COALESCE(sp.city, p.requested_store_city, p.delivery_locality, '') AS requested_city,
    COALESCE(sp.qualifications, p.qualifications, '') AS qualifications,
    COALESCE(sp.service_radius_km, p.service_radius_km, 15.0) AS service_radius_km,
    COALESCE(sp.created_at, p.created_at) AS submitted_at
  FROM public.profiles p
  LEFT JOIN public.service_providers sp ON sp.user_id = p.id
  WHERE p.approval_status = 'pending'
    AND (p.account_type IN ('store_admin', 'service_provider') OR p.role = 'admin')
  ORDER BY COALESCE(sp.created_at, p.created_at) DESC;
END;
$$;

-- Review and approve/reject provider application
CREATE OR REPLACE FUNCTION public.platform_review_provider_application(
  p_applicant_id TEXT,
  p_decision TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_account_type TEXT;
  v_provider_type TEXT;
  v_decision TEXT := lower(p_decision);
BEGIN
  IF v_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (is_platform_approver = true OR role IN ('super_admin', 'master_admin'))
  ) THEN
    RAISE EXCEPTION 'Access denied. Platform approval role required.' USING ERRCODE = '42501';
  END IF;

  -- Locate by profile ID or service_provider ID
  SELECT id, account_type, provider_type INTO v_user_id, v_account_type, v_provider_type
  FROM public.profiles
  WHERE id::TEXT = p_applicant_id OR provider_id = p_applicant_id;

  IF v_user_id IS NULL THEN
    -- Try locating via service_providers
    SELECT user_id, provider_type INTO v_user_id, v_provider_type
    FROM public.service_providers
    WHERE id = p_applicant_id;
  END IF;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Applicant not found.' USING ERRCODE = 'P0002';
  END IF;

  -- Update profiles table
  UPDATE public.profiles
  SET 
    approval_status = v_decision,
    role = CASE WHEN v_decision = 'approved' THEN 'admin' ELSE 'customer' END,
    updated_at = NOW()
  WHERE id = v_user_id;

  -- Update service_providers table if linked
  UPDATE public.service_providers
  SET 
    status = v_decision,
    updated_at = NOW()
  WHERE user_id = v_user_id OR id = p_applicant_id;

  -- Update stores table if store_admin
  UPDATE public.stores
  SET 
    status = v_decision,
    updated_at = NOW()
  WHERE id IN (SELECT store_id FROM public.profiles WHERE id = v_user_id);

  RETURN jsonb_build_object(
    'success', true,
    'decision', v_decision,
    'user_id', v_user_id
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
