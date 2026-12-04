-- =========================================================================
-- FINDORA AI: REAL-TIME RIDE TRACKING & APP-LIKE DRIVER MODE MIGRATION
-- Migration: 20261111020000_ride_realtime_tracking_and_driver_mode.sql
-- Description: Additive schema enhancements for real-time customer GPS sharing,
--              driver bearing/speed tracking, decline filtering, and privacy controls.
-- =========================================================================

BEGIN;

-- 1. Add real-time customer tracking and driver vector columns to ride_bookings
ALTER TABLE public.ride_bookings
  ADD COLUMN IF NOT EXISTS customer_live_lat NUMERIC(10, 7),
  ADD COLUMN IF NOT EXISTS customer_live_lng NUMERIC(10, 7),
  ADD COLUMN IF NOT EXISTS customer_share_location BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS customer_location_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS driver_bearing NUMERIC(6, 2),
  ADD COLUMN IF NOT EXISTS driver_speed NUMERIC(6, 2),
  ADD COLUMN IF NOT EXISTS declined_driver_ids TEXT[] DEFAULT '{}'::text[];

-- 2. Add driver bearing and speed columns to driver_profiles
ALTER TABLE public.driver_profiles
  ADD COLUMN IF NOT EXISTS current_bearing NUMERIC(6, 2),
  ADD COLUMN IF NOT EXISTS current_speed NUMERIC(6, 2);

-- 3. Create index for fast status and driver lookups
CREATE INDEX IF NOT EXISTS idx_ride_bookings_driver_active
  ON public.ride_bookings (driver_id, status)
  WHERE status IN ('accepted', 'driver_arriving', 'arrived', 'in_progress');

CREATE INDEX IF NOT EXISTS idx_ride_bookings_customer_active
  ON public.ride_bookings (customer_id, status)
  WHERE status IN ('requested', 'accepted', 'driver_arriving', 'arrived', 'in_progress');

COMMIT;
