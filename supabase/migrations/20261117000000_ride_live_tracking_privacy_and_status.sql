-- =========================================================================
-- FINDORA AI: LIVE RIDE TRACKING PRIVACY, STATUS & PARTICIPANT RLS
-- Migration: 20261117000000_ride_live_tracking_privacy_and_status.sql
-- Additive schema enhancements and least-privilege RLS tightening
-- =========================================================================

BEGIN;

-- 1. Additive status & cancellation audit columns on ride_bookings
ALTER TABLE public.ride_bookings
  ADD COLUMN IF NOT EXISTS cancelled_by TEXT,
  ADD COLUMN IF NOT EXISTS driver_location_status TEXT DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS driver_location_error TEXT;

-- 2. Tighten driver_profiles SELECT RLS so arbitrary users cannot read
--    precise GPS coordinates of unrelated drivers directly via client SDK
DROP POLICY IF EXISTS "Public read active online drivers" ON public.driver_profiles;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'driver_profiles' AND policyname = 'Drivers can view own profile'
  ) THEN
    CREATE POLICY "Drivers can view own profile" ON public.driver_profiles
      FOR SELECT USING (auth.uid() = driver_id);
  END IF;
END $$;

-- 3. Tighten ride_bookings SELECT RLS strictly to ride participants
--    (Open ride dispatching to approved drivers is handled server-side)
DROP POLICY IF EXISTS "Participants can view rides" ON public.ride_bookings;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ride_bookings' AND policyname = 'Participants can view assigned rides'
  ) THEN
    CREATE POLICY "Participants can view assigned rides" ON public.ride_bookings
      FOR SELECT USING (auth.uid() = customer_id OR auth.uid() = driver_id);
  END IF;
END $$;

-- 4. Explicit least-privilege grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.driver_profiles, public.ride_bookings TO service_role;
GRANT SELECT ON public.driver_profiles, public.ride_bookings TO authenticated;

COMMIT;
