-- =============================================================================
-- Findora AI: Smart Rental Hub (Home, Land & Vehicle)
-- Tables: public.rental_listings, public.rental_bookings_agreements
-- Security: Strict Row-Level Security (RLS) + Column & Privilege Hardening
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. public.rental_listings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rental_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rental_category text NOT NULL CHECK (rental_category IN ('home', 'land', 'vehicle')),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'rented', 'maintenance')),
  title text NOT NULL CHECK (char_length(trim(title)) >= 3 AND char_length(title) <= 180),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  images text[] NOT NULL DEFAULT '{}'::text[],
  video_tour_url text CHECK (video_tour_url IS NULL OR char_length(video_tour_url) <= 1000),
  ai_extracted_specs jsonb NOT NULL DEFAULT '{}'::jsonb,
  district text NOT NULL DEFAULT '' CHECK (char_length(district) <= 100),
  city text NOT NULL DEFAULT '' CHECK (char_length(city) <= 120),
  latitude double precision NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude double precision NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  land_boundary_polygon jsonb NOT NULL DEFAULT '[]'::jsonb,
  price_lkr numeric(14, 2) NOT NULL CHECK (price_lkr > 0 AND price_lkr <= 1000000000),
  billing_unit text NOT NULL CHECK (billing_unit IN ('hour', 'day', 'month', 'year')),
  security_deposit_lkr numeric(14, 2) NOT NULL DEFAULT 0 CHECK (security_deposit_lkr >= 0 AND security_deposit_lkr <= 1000000000),
  min_duration integer NOT NULL DEFAULT 1 CHECK (min_duration >= 1 AND min_duration <= 3650),
  specifications jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rental_listings_category_status
  ON public.rental_listings (rental_category, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rental_listings_district_city
  ON public.rental_listings (district, city, status);

CREATE INDEX IF NOT EXISTS idx_rental_listings_owner
  ON public.rental_listings (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rental_listings_coords
  ON public.rental_listings (latitude, longitude);

CREATE INDEX IF NOT EXISTS idx_rental_listings_specs_gin
  ON public.rental_listings USING GIN (specifications);

-- -----------------------------------------------------------------------------
-- 2. public.rental_bookings_agreements
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rental_bookings_agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.rental_listings(id) ON DELETE CASCADE,
  renter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_date timestamptz NOT NULL,
  end_date timestamptz NOT NULL,
  selected_options jsonb NOT NULL DEFAULT '{}'::jsonb,
  calculated_total_lkr numeric(14, 2) NOT NULL CHECK (calculated_total_lkr >= 0 AND calculated_total_lkr <= 5000000000),
  deposit_lkr numeric(14, 2) NOT NULL DEFAULT 0 CHECK (deposit_lkr >= 0 AND deposit_lkr <= 1000000000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'active', 'completed', 'cancelled')),
  digital_agreement_hash text NOT NULL CHECK (char_length(digital_agreement_hash) >= 32 AND char_length(digital_agreement_hash) <= 128),
  blockchain_tx_hash text CHECK (blockchain_tx_hash IS NULL OR char_length(blockchain_tx_hash) <= 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rental_bookings_valid_dates CHECK (end_date > start_date)
);

CREATE INDEX IF NOT EXISTS idx_rental_bookings_listing_dates
  ON public.rental_bookings_agreements (listing_id, status, start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_rental_bookings_renter
  ON public.rental_bookings_agreements (renter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rental_bookings_owner
  ON public.rental_bookings_agreements (owner_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- Updated_at trigger helper
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_rental_hub_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rental_listings_updated_at ON public.rental_listings;
CREATE TRIGGER trg_rental_listings_updated_at
  BEFORE UPDATE ON public.rental_listings
  FOR EACH ROW EXECUTE FUNCTION public.set_rental_hub_updated_at();

DROP TRIGGER IF EXISTS trg_rental_bookings_updated_at ON public.rental_bookings_agreements;
CREATE TRIGGER trg_rental_bookings_updated_at
  BEFORE UPDATE ON public.rental_bookings_agreements
  FOR EACH ROW EXECUTE FUNCTION public.set_rental_hub_updated_at();

-- -----------------------------------------------------------------------------
-- Strict Row-Level Security (RLS) & Privileges
-- -----------------------------------------------------------------------------
ALTER TABLE public.rental_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_bookings_agreements ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.rental_listings FROM anon, authenticated;
REVOKE ALL ON TABLE public.rental_bookings_agreements FROM anon, authenticated;

GRANT SELECT ON TABLE public.rental_listings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.rental_listings TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.rental_bookings_agreements TO authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON TABLE public.rental_listings TO service_role;
GRANT ALL ON TABLE public.rental_bookings_agreements TO service_role;

-- Policies for rental_listings
DROP POLICY IF EXISTS "rental_listings_public_read" ON public.rental_listings;
CREATE POLICY "rental_listings_public_read"
  ON public.rental_listings
  FOR SELECT
  TO anon, authenticated
  USING (status IN ('available', 'reserved', 'rented') OR auth.uid() = owner_id);

DROP POLICY IF EXISTS "rental_listings_owner_insert" ON public.rental_listings;
CREATE POLICY "rental_listings_owner_insert"
  ON public.rental_listings
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "rental_listings_owner_update" ON public.rental_listings;
CREATE POLICY "rental_listings_owner_update"
  ON public.rental_listings
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "rental_listings_owner_delete" ON public.rental_listings;
CREATE POLICY "rental_listings_owner_delete"
  ON public.rental_listings
  FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);

-- Policies for rental_bookings_agreements
DROP POLICY IF EXISTS "rental_bookings_participant_read" ON public.rental_bookings_agreements;
CREATE POLICY "rental_bookings_participant_read"
  ON public.rental_bookings_agreements
  FOR SELECT
  TO authenticated
  USING (auth.uid() = renter_id OR auth.uid() = owner_id);

DROP POLICY IF EXISTS "rental_bookings_renter_insert" ON public.rental_bookings_agreements;
CREATE POLICY "rental_bookings_renter_insert"
  ON public.rental_bookings_agreements
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = renter_id
    AND auth.uid() <> owner_id
  );

DROP POLICY IF EXISTS "rental_bookings_participant_update" ON public.rental_bookings_agreements;
CREATE POLICY "rental_bookings_participant_update"
  ON public.rental_bookings_agreements
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = renter_id OR auth.uid() = owner_id)
  WITH CHECK (auth.uid() = renter_id OR auth.uid() = owner_id);

COMMIT;
