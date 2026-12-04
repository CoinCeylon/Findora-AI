-- =========================================================================
-- FINDORA AI RIDE-HAILING SERVICE SCHEMA MIGRATION
-- Migration: 20261111000000_ride_hailing_system.sql
-- Description: Creates normalized tables for driver profiles, vehicle eligibility,
--              online availability, live trip matching, and ride request state tracking.
-- =========================================================================

-- 1. DRIVER PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.driver_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_online BOOLEAN NOT NULL DEFAULT false,
  is_available BOOLEAN NOT NULL DEFAULT true,
  vehicle_category TEXT NOT NULL CHECK (vehicle_category IN ('tuktuk', 'bike', 'compact', 'sedan', 'van')),
  vehicle_make TEXT,
  vehicle_model TEXT,
  vehicle_plate TEXT,
  vehicle_color TEXT,
  current_lat NUMERIC(10, 7),
  current_lng NUMERIC(10, 7),
  last_location_update TIMESTAMPTZ DEFAULT now(),
  rating NUMERIC(3, 2) NOT NULL DEFAULT 5.0,
  total_trips INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_driver_profiles_driver_id UNIQUE (driver_id)
);

CREATE INDEX IF NOT EXISTS idx_driver_profiles_driver_id ON public.driver_profiles(driver_id);
CREATE INDEX IF NOT EXISTS idx_driver_profiles_online_available ON public.driver_profiles(is_online, is_available);
CREATE INDEX IF NOT EXISTS idx_driver_profiles_category ON public.driver_profiles(vehicle_category);

-- 2. RIDE BOOKINGS TABLE
CREATE TABLE IF NOT EXISTS public.ride_bookings (
  id TEXT PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  driver_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  driver_name TEXT,
  driver_phone TEXT,
  vehicle_category TEXT NOT NULL CHECK (vehicle_category IN ('tuktuk', 'bike', 'compact', 'sedan', 'van')),
  vehicle_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  pickup_lat NUMERIC(10, 7) NOT NULL,
  pickup_lng NUMERIC(10, 7) NOT NULL,
  pickup_address TEXT NOT NULL,
  dropoff_lat NUMERIC(10, 7) NOT NULL,
  dropoff_lng NUMERIC(10, 7) NOT NULL,
  dropoff_address TEXT NOT NULL,
  estimated_distance_km NUMERIC(8, 2) NOT NULL DEFAULT 0.0,
  estimated_duration_mins INTEGER NOT NULL DEFAULT 0,
  estimated_fare NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  actual_fare NUMERIC(10, 2),
  currency TEXT NOT NULL DEFAULT 'LKR',
  payment_method TEXT NOT NULL DEFAULT 'cash',
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'cancelled')),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'driver_arriving', 'arrived', 'in_progress', 'completed', 'cancelled')),
  driver_lat NUMERIC(10, 7),
  driver_lng NUMERIC(10, 7),
  driver_location_updated_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  cancelled_by TEXT CHECK (cancelled_by IN ('customer', 'driver', 'system')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ride_bookings_customer_id ON public.ride_bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_ride_bookings_driver_id ON public.ride_bookings(driver_id);
CREATE INDEX IF NOT EXISTS idx_ride_bookings_status ON public.ride_bookings(status);
CREATE INDEX IF NOT EXISTS idx_ride_bookings_created_at ON public.ride_bookings(created_at DESC);

-- 3. ENABLE ROW LEVEL SECURITY
ALTER TABLE public.driver_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ride_bookings ENABLE ROW LEVEL SECURITY;

-- Driver profiles RLS:
-- Driver can view and update their own driver profile
DROP POLICY IF EXISTS "Drivers can manage own profile" ON public.driver_profiles;
CREATE POLICY "Drivers can manage own profile"
  ON public.driver_profiles
  FOR ALL
  TO authenticated
  USING (driver_id = auth.uid())
  WITH CHECK (driver_id = auth.uid());

-- Customers can view basic driver profile of assigned driver for active ride
DROP POLICY IF EXISTS "Customers can view assigned driver details" ON public.driver_profiles;
CREATE POLICY "Customers can view assigned driver details"
  ON public.driver_profiles
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.ride_bookings r
      WHERE r.driver_id = driver_profiles.driver_id
        AND r.customer_id = auth.uid()
        AND r.status IN ('accepted', 'driver_arriving', 'arrived', 'in_progress')
    )
  );

-- Ride bookings RLS:
-- Customers can view their own rides
DROP POLICY IF EXISTS "Customers can view own rides" ON public.ride_bookings;
CREATE POLICY "Customers can view own rides"
  ON public.ride_bookings
  FOR SELECT
  TO authenticated
  USING (customer_id = auth.uid());

-- Customers can insert their own ride requests
DROP POLICY IF EXISTS "Customers can insert own ride requests" ON public.ride_bookings;
CREATE POLICY "Customers can insert own ride requests"
  ON public.ride_bookings
  FOR INSERT
  TO authenticated
  WITH CHECK (customer_id = auth.uid());

-- Customers can cancel their own open ride requests
DROP POLICY IF EXISTS "Customers can cancel own rides" ON public.ride_bookings;
CREATE POLICY "Customers can cancel own rides"
  ON public.ride_bookings
  FOR UPDATE
  TO authenticated
  USING (customer_id = auth.uid())
  WITH CHECK (customer_id = auth.uid());

-- Drivers can view rides assigned to them or unassigned open requests matching their vehicle category while online
DROP POLICY IF EXISTS "Drivers can view assigned or open rides" ON public.ride_bookings;
CREATE POLICY "Drivers can view assigned or open rides"
  ON public.ride_bookings
  FOR SELECT
  TO authenticated
  USING (
    driver_id = auth.uid()
    OR (
      status = 'requested'
      AND EXISTS (
        SELECT 1 FROM public.driver_profiles dp
        WHERE dp.driver_id = auth.uid()
          AND dp.is_online = true
          AND dp.is_available = true
          AND dp.vehicle_category = ride_bookings.vehicle_category
      )
    )
  );

-- Drivers can update rides assigned to them
DROP POLICY IF EXISTS "Drivers can update assigned rides" ON public.ride_bookings;
CREATE POLICY "Drivers can update assigned rides"
  ON public.ride_bookings
  FOR UPDATE
  TO authenticated
  USING (driver_id = auth.uid())
  WITH CHECK (driver_id = auth.uid());
