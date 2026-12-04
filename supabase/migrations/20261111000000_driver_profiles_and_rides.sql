-- Additive schema migration for Driver Profiles and Ride Bookings
-- Provides real-time persistence and authorization for Findora Mobility

-- 1. Create driver_profiles table
CREATE TABLE IF NOT EXISTS public.driver_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_online BOOLEAN NOT NULL DEFAULT false,
  is_available BOOLEAN NOT NULL DEFAULT true,
  vehicle_category TEXT NOT NULL DEFAULT 'tuktuk',
  vehicle_make TEXT,
  vehicle_model TEXT,
  vehicle_plate TEXT,
  vehicle_color TEXT,
  driving_license_no TEXT,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  current_bearing DOUBLE PRECISION,
  current_speed DOUBLE PRECISION,
  last_location_update TIMESTAMPTZ DEFAULT now(),
  rating DOUBLE PRECISION DEFAULT 5.0,
  total_trips INTEGER DEFAULT 0,
  approval_status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected' | 'suspended'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_driver_profiles_driver_id UNIQUE (driver_id)
);

-- 2. Create ride_bookings table
CREATE TABLE IF NOT EXISTS public.ride_bookings (
  id TEXT PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  driver_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  driver_name TEXT,
  driver_phone TEXT,
  vehicle_category TEXT NOT NULL DEFAULT 'tuktuk',
  vehicle_details JSONB DEFAULT '{}'::jsonb,
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  pickup_address TEXT NOT NULL,
  dropoff_lat DOUBLE PRECISION NOT NULL,
  dropoff_lng DOUBLE PRECISION NOT NULL,
  dropoff_address TEXT NOT NULL,
  estimated_distance_km DOUBLE PRECISION NOT NULL,
  estimated_duration_mins INTEGER NOT NULL,
  estimated_fare NUMERIC NOT NULL,
  actual_fare NUMERIC,
  currency TEXT NOT NULL DEFAULT 'LKR',
  payment_method TEXT NOT NULL DEFAULT 'cash',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  status TEXT NOT NULL DEFAULT 'requested', -- 'requested' | 'accepted' | 'driver_arriving' | 'arrived' | 'in_progress' | 'completed' | 'cancelled'
  driver_lat DOUBLE PRECISION,
  driver_lng DOUBLE PRECISION,
  driver_bearing DOUBLE PRECISION,
  driver_speed DOUBLE PRECISION,
  driver_location_updated_at TIMESTAMPTZ,
  customer_live_lat DOUBLE PRECISION,
  customer_live_lng DOUBLE PRECISION,
  customer_share_location BOOLEAN DEFAULT false,
  customer_location_updated_at TIMESTAMPTZ,
  declined_driver_ids TEXT[] DEFAULT ARRAY[]::TEXT[],
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Indexes for fast geospatial and status lookup
CREATE INDEX IF NOT EXISTS idx_driver_profiles_online ON public.driver_profiles(is_online, is_available);
CREATE INDEX IF NOT EXISTS idx_ride_bookings_status ON public.ride_bookings(status);
CREATE INDEX IF NOT EXISTS idx_ride_bookings_customer ON public.ride_bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_ride_bookings_driver ON public.ride_bookings(driver_id);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.driver_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ride_bookings ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies for driver_profiles
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'driver_profiles' AND policyname = 'Public read active online drivers') THEN
    CREATE POLICY "Public read active online drivers" ON public.driver_profiles
      FOR SELECT USING (is_online = true OR auth.uid() = driver_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'driver_profiles' AND policyname = 'Drivers can update own profile') THEN
    CREATE POLICY "Drivers can update own profile" ON public.driver_profiles
      FOR UPDATE USING (auth.uid() = driver_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'driver_profiles' AND policyname = 'Drivers can insert own profile') THEN
    CREATE POLICY "Drivers can insert own profile" ON public.driver_profiles
      FOR INSERT WITH CHECK (auth.uid() = driver_id);
  END IF;
END $$;

-- 6. RLS Policies for ride_bookings
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ride_bookings' AND policyname = 'Participants can view rides') THEN
    CREATE POLICY "Participants can view rides" ON public.ride_bookings
      FOR SELECT USING (
        auth.uid() = customer_id OR 
        auth.uid() = driver_id OR 
        (status = 'requested' AND driver_id IS NULL)
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ride_bookings' AND policyname = 'Customers can insert rides') THEN
    CREATE POLICY "Customers can insert rides" ON public.ride_bookings
      FOR INSERT WITH CHECK (auth.uid() = customer_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ride_bookings' AND policyname = 'Participants can update rides') THEN
    CREATE POLICY "Participants can update rides" ON public.ride_bookings
      FOR UPDATE USING (auth.uid() = customer_id OR auth.uid() = driver_id);
  END IF;
END $$;
