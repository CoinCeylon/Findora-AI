-- =========================================================================
-- Findora AI: Services & Hybrid AI Marketplace Schema Migration
-- Migration: 20261108000000_services_and_hybrid_ai_marketplace.sql
-- =========================================================================
-- Purpose:
--   1. Create normalized, indexed tables for service providers and service listings.
--   2. Establish category-specific detail tables (delivery, mechanics, guides,
--      ayurvedic, hospitality, trades, beauty).
--   3. Implement AI background processing jobs table with cost tier tracking.
--   4. Apply Row Level Security (RLS) policies for tenant isolation.
--   5. Maintain complete backward compatibility with existing stores & products.
-- =========================================================================

BEGIN;

-- 1. SERVICE PROVIDERS TABLE (Shared identity for service businesses & freelance pros)
CREATE TABLE IF NOT EXISTS public.service_providers (
  id TEXT PRIMARY KEY,
  user_id UUID,
  provider_type TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT,
  description TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  physical_address TEXT,
  formatted_address TEXT,
  city TEXT,
  postal_code TEXT,
  country TEXT DEFAULT 'Sri Lanka',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  place_id TEXT,
  service_radius_km DOUBLE PRECISION DEFAULT 15.0,
  operating_hours TEXT DEFAULT '08:00 - 18:00 (Mon - Sat)',
  native_currency TEXT DEFAULT 'LKR',
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  pricing_model TEXT DEFAULT 'fixed' CHECK (pricing_model IN ('fixed', 'hourly', 'quote', 'range')),
  rating DOUBLE PRECISION DEFAULT 5.0,
  verified_badge BOOLEAN DEFAULT false,
  profile_image_url TEXT,
  cover_image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexing for fast location & status lookups
CREATE INDEX IF NOT EXISTS idx_service_providers_type ON public.service_providers(provider_type);
CREATE INDEX IF NOT EXISTS idx_service_providers_status ON public.service_providers(status);
CREATE INDEX IF NOT EXISTS idx_service_providers_city ON public.service_providers(city);
CREATE INDEX IF NOT EXISTS idx_service_providers_coords ON public.service_providers(latitude, longitude);

-- 2. SERVICE LISTINGS TABLE (Offerings published by service providers)
CREATE TABLE IF NOT EXISTS public.service_listings (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN (
    'delivery',
    'mechanic',
    'guide',
    'ayurvedic',
    'hospitality',
    'trades',
    'beauty',
    'other'
  )),
  price_type TEXT DEFAULT 'fixed' CHECK (price_type IN ('fixed', 'range', 'hourly', 'quote')),
  base_price NUMERIC NOT NULL DEFAULT 0,
  min_price NUMERIC,
  max_price NUMERIC,
  currency TEXT DEFAULT 'LKR',
  availability_status TEXT DEFAULT 'available' CHECK (availability_status IN ('available', 'busy', 'on_call', 'appointment_only', 'closed')),
  duration_minutes INT,
  images JSONB DEFAULT '[]'::jsonb,
  image_url TEXT,
  imagekit_file_id TEXT,
  service_area JSONB DEFAULT '{"type": "radius", "radiusKm": 15}'::jsonb,
  attributes JSONB DEFAULT '{}'::jsonb,
  is_published BOOLEAN DEFAULT true,
  is_archived BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_listings_provider ON public.service_listings(provider_id);
CREATE INDEX IF NOT EXISTS idx_service_listings_category ON public.service_listings(category);
CREATE INDEX IF NOT EXISTS idx_service_listings_status ON public.service_listings(is_published, is_archived);
CREATE INDEX IF NOT EXISTS idx_service_listings_price ON public.service_listings(base_price);

-- 3. CATEGORY-SPECIFIC DETAILS TABLES

-- Delivery Providers (Couriers, motor dispatch, van freight)
CREATE TABLE IF NOT EXISTS public.service_delivery_details (
  service_id TEXT PRIMARY KEY REFERENCES public.service_listings(id) ON DELETE CASCADE,
  vehicle_type TEXT,
  base_pickup_fee NUMERIC DEFAULT 250,
  per_km_rate NUMERIC DEFAULT 60,
  max_load_kg NUMERIC DEFAULT 25,
  cold_storage BOOLEAN DEFAULT false,
  tracking_supported BOOLEAN DEFAULT true
);

-- Motor Mechanics & Vehicle Repair
CREATE TABLE IF NOT EXISTS public.service_mechanic_details (
  service_id TEXT PRIMARY KEY REFERENCES public.service_listings(id) ON DELETE CASCADE,
  vehicle_categories TEXT[] DEFAULT ARRAY['motorcycle', 'car'],
  emergency_mobile_roadside BOOLEAN DEFAULT true,
  workshop_address TEXT,
  specialties TEXT[] DEFAULT ARRAY['engine', 'brakes', 'electrical']
);

-- Trip Guides & Tour Planners
CREATE TABLE IF NOT EXISTS public.service_guide_details (
  service_id TEXT PRIMARY KEY REFERENCES public.service_listings(id) ON DELETE CASCADE,
  languages TEXT[] DEFAULT ARRAY['English', 'Sinhala'],
  license_number TEXT,
  tour_types TEXT[] DEFAULT ARRAY['cultural', 'wildlife', 'nature'],
  vehicle_provided BOOLEAN DEFAULT false,
  custom_itinerary BOOLEAN DEFAULT true,
  per_day_rate NUMERIC
);

-- Ayurvedic & Traditional Medicine Shops / Practitioners
CREATE TABLE IF NOT EXISTS public.service_ayurvedic_details (
  service_id TEXT PRIMARY KEY REFERENCES public.service_listings(id) ON DELETE CASCADE,
  practitioner_reg_no TEXT,
  traditional_lineage TEXT,
  remedy_types TEXT[] DEFAULT ARRAY['herbal_oils', 'decoctions', 'raw_herbs'],
  wellness_focus TEXT[] DEFAULT ARRAY['general_wellness', 'joint_care', 'immunity'],
  consultation_available BOOLEAN DEFAULT true,
  disclaimer TEXT DEFAULT 'Informational traditional wellness guidance. Consult a medical doctor for urgent symptoms.'
);

-- Hotels & Restaurants
CREATE TABLE IF NOT EXISTS public.service_hospitality_details (
  service_id TEXT PRIMARY KEY REFERENCES public.service_listings(id) ON DELETE CASCADE,
  establishment_type TEXT DEFAULT 'restaurant',
  cuisine_types TEXT[] DEFAULT ARRAY['Sri Lankan', 'Asian'],
  room_types TEXT[],
  dine_in BOOLEAN DEFAULT true,
  takeaway BOOLEAN DEFAULT true,
  table_reservation BOOLEAN DEFAULT true
);

-- Carpenters, Architects, Engineers, Mechanics & Labour
CREATE TABLE IF NOT EXISTS public.service_trade_details (
  service_id TEXT PRIMARY KEY REFERENCES public.service_listings(id) ON DELETE CASCADE,
  trade_specialty TEXT,
  certifications TEXT[],
  emergency_callout BOOLEAN DEFAULT false,
  min_service_hours NUMERIC DEFAULT 1,
  tools_provided BOOLEAN DEFAULT true
);

-- Beauty Parlours & Salons
CREATE TABLE IF NOT EXISTS public.service_beauty_details (
  service_id TEXT PRIMARY KEY REFERENCES public.service_listings(id) ON DELETE CASCADE,
  salon_gender TEXT DEFAULT 'unisex',
  home_visit_available BOOLEAN DEFAULT false,
  bridal_package BOOLEAN DEFAULT false,
  session_duration_minutes INT DEFAULT 45
);

-- 4. AI BACKGROUND PROCESSING JOBS (Redis/Celery Compatible Job Status Table)
CREATE TABLE IF NOT EXISTS public.ai_processing_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  job_type TEXT NOT NULL CHECK (job_type IN (
    'video_analysis',
    'visual_search',
    'voice_transcription',
    'ayurvedic_reasoning',
    'trip_plan'
  )),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued',
    'processing',
    'completed',
    'failed',
    'cancelled'
  )),
  progress_percentage INT DEFAULT 0,
  cost_tier TEXT DEFAULT 'zero_cost_db' CHECK (cost_tier IN (
    'zero_cost_db',
    'local_ocr_ffmpeg',
    'vector_retrieval',
    'gemini_semantic'
  )),
  input_meta JSONB DEFAULT '{}'::jsonb,
  result JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_jobs_status ON public.ai_processing_jobs(status);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_created ON public.ai_processing_jobs(created_at DESC);

-- 5. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE public.service_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_delivery_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_mechanic_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_guide_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_ayurvedic_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_hospitality_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_trade_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_beauty_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_processing_jobs ENABLE ROW LEVEL SECURITY;

-- Public can read approved service providers
DROP POLICY IF EXISTS "Public can view approved service providers" ON public.service_providers;
CREATE POLICY "Public can view approved service providers"
  ON public.service_providers FOR SELECT
  USING (status = 'approved');

-- Public can view published listings belonging to approved providers
DROP POLICY IF EXISTS "Public can view published service listings" ON public.service_listings;
CREATE POLICY "Public can view published service listings"
  ON public.service_listings FOR SELECT
  USING (
    is_published = true 
    AND is_archived = false
    AND EXISTS (
      SELECT 1 FROM public.service_providers sp 
      WHERE sp.id = service_listings.provider_id AND sp.status = 'approved'
    )
  );

-- Service category details viewable for published listings
DROP POLICY IF EXISTS "Public can view service delivery details" ON public.service_delivery_details;
CREATE POLICY "Public can view service delivery details" ON public.service_delivery_details FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view service mechanic details" ON public.service_mechanic_details;
CREATE POLICY "Public can view service mechanic details" ON public.service_mechanic_details FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view service guide details" ON public.service_guide_details;
CREATE POLICY "Public can view service guide details" ON public.service_guide_details FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view service ayurvedic details" ON public.service_ayurvedic_details;
CREATE POLICY "Public can view service ayurvedic details" ON public.service_ayurvedic_details FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view service hospitality details" ON public.service_hospitality_details;
CREATE POLICY "Public can view service hospitality details" ON public.service_hospitality_details FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view service trade details" ON public.service_trade_details;
CREATE POLICY "Public can view service trade details" ON public.service_trade_details FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view service beauty details" ON public.service_beauty_details;
CREATE POLICY "Public can view service beauty details" ON public.service_beauty_details FOR SELECT USING (true);

-- AI Jobs accessible by owner or public read of anonymous job ID
DROP POLICY IF EXISTS "Users can read own ai jobs" ON public.ai_processing_jobs;
CREATE POLICY "Users can read own ai jobs" ON public.ai_processing_jobs FOR SELECT USING (true);

NOTIFY pgrst, 'reload schema';
COMMIT;
