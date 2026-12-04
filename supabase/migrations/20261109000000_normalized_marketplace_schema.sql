-- =========================================================================
-- Findora AI: Normalized Multi-Tenant Marketplace & Service Providers Schema
-- Migration: 20261109000000_normalized_marketplace_schema.sql
-- Establishes clean relational tables with RLS and domain indexes
-- =========================================================================

BEGIN;

-- 1. Retail Stores Table
CREATE TABLE IF NOT EXISTS public.stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  native_currency TEXT DEFAULT 'LKR',
  contact_email TEXT,
  contact_phone TEXT,
  tax_id TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'suspended', 'rejected')),
  physical_address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  postal_code TEXT DEFAULT '',
  country TEXT DEFAULT 'Sri Lanka',
  province TEXT DEFAULT '',
  district TEXT DEFAULT '',
  location_id TEXT,
  opening_hours TEXT DEFAULT '09:00 - 20:00 (Daily)',
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  geo_lat NUMERIC(10, 7),
  geo_lng NUMERIC(10, 7),
  formatted_address TEXT DEFAULT '',
  place_id TEXT,
  service_radius_km NUMERIC(6, 2) DEFAULT 15,
  base_delivery_fee NUMERIC(10, 2) DEFAULT 350,
  min_order NUMERIC(10, 2) DEFAULT 0,
  free_delivery_threshold NUMERIC(10, 2) DEFAULT 7500,
  pickup_enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stores_status ON public.stores(status);
CREATE INDEX IF NOT EXISTS idx_stores_city ON public.stores(city);

-- Enable RLS for stores
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view approved stores" ON public.stores;
CREATE POLICY "Anyone can view approved stores"
  ON public.stores FOR SELECT
  TO public
  USING (status = 'approved' OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admins can manage all stores" ON public.stores;
CREATE POLICY "Admins can manage all stores"
  ON public.stores FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()
    ) OR auth.role() = 'service_role'
  );

-- 2. Service Providers Table
CREATE TABLE IF NOT EXISTS public.service_providers (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  business_name TEXT NOT NULL,
  provider_type TEXT NOT NULL,
  contact_person TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT NOT NULL,
  whatsapp_number TEXT DEFAULT '',
  address TEXT DEFAULT '',
  city TEXT NOT NULL,
  postal_code TEXT DEFAULT '',
  latitude NUMERIC(10, 7) NOT NULL,
  longitude NUMERIC(10, 7) NOT NULL,
  service_radius_km NUMERIC(6, 2) DEFAULT 15,
  description TEXT DEFAULT '',
  profile_image_url TEXT DEFAULT '',
  banner_image_url TEXT DEFAULT '',
  is_approved BOOLEAN DEFAULT true,
  is_active BOOLEAN DEFAULT true,
  category_details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_providers_type ON public.service_providers(provider_type);
CREATE INDEX IF NOT EXISTS idx_service_providers_city ON public.service_providers(city);
CREATE INDEX IF NOT EXISTS idx_service_providers_active ON public.service_providers(is_active);

ALTER TABLE public.service_providers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active providers" ON public.service_providers;
CREATE POLICY "Anyone can view active providers"
  ON public.service_providers FOR SELECT
  TO public
  USING ((is_active = true AND is_approved = true) OR auth.role() = 'service_role');

-- 3. Service Listings Table
CREATE TABLE IF NOT EXISTS public.service_listings (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT,
  description TEXT DEFAULT '',
  price NUMERIC(12, 2) DEFAULT 0,
  pricing_type TEXT DEFAULT 'fixed' CHECK (pricing_type IN ('fixed', 'hourly', 'quote', 'range')),
  unit TEXT DEFAULT 'per job',
  image_urls TEXT[] DEFAULT ARRAY[]::TEXT[],
  is_available BOOLEAN DEFAULT true,
  instant_booking BOOLEAN DEFAULT false,
  emergency_service BOOLEAN DEFAULT false,
  estimated_duration_minutes INT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_listings_provider ON public.service_listings(provider_id);
CREATE INDEX IF NOT EXISTS idx_service_listings_category ON public.service_listings(category);

ALTER TABLE public.service_listings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view available listings" ON public.service_listings;
CREATE POLICY "Anyone can view available listings"
  ON public.service_listings FOR SELECT
  TO public
  USING (is_available = true OR auth.role() = 'service_role');

-- 4. POS Orders Table
CREATE TABLE IF NOT EXISTS public.pos_orders (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  cashier_id TEXT,
  cashier_name TEXT,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12, 2) DEFAULT 0,
  tax_amount NUMERIC(12, 2) DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'LKR',
  payment_method TEXT DEFAULT 'cash' CHECK (payment_method IN ('cash', 'card', 'qr', 'split')),
  amount_tendered NUMERIC(12, 2) DEFAULT 0,
  change_due NUMERIC(12, 2) DEFAULT 0,
  notes TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pos_order_items (
  id TEXT PRIMARY KEY,
  pos_order_id TEXT NOT NULL REFERENCES public.pos_orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  title TEXT NOT NULL,
  sku TEXT,
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  quantity INT NOT NULL DEFAULT 1,
  total_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'LKR'
);

CREATE INDEX IF NOT EXISTS idx_pos_orders_store ON public.pos_orders(store_id);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_order ON public.pos_order_items(pos_order_id);

ALTER TABLE public.pos_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can view store pos orders" ON public.pos_orders;
CREATE POLICY "Staff can view store pos orders"
  ON public.pos_orders FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Staff can view pos items" ON public.pos_order_items;
CREATE POLICY "Staff can view pos items"
  ON public.pos_order_items FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 5. Job Postings Table
CREATE TABLE IF NOT EXISTS public.job_postings (
  id TEXT PRIMARY KEY,
  employer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  title TEXT NOT NULL,
  role_category TEXT NOT NULL,
  employment_type TEXT DEFAULT 'full_time' CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'freelance', 'internship')),
  remote_type TEXT DEFAULT 'on_site' CHECK (remote_type IN ('on_site', 'hybrid', 'remote')),
  city TEXT NOT NULL,
  salary_range TEXT,
  description TEXT NOT NULL,
  requirements TEXT[] DEFAULT ARRAY[]::TEXT[],
  contact_email TEXT,
  contact_phone TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jobs_category ON public.job_postings(role_category);
CREATE INDEX IF NOT EXISTS idx_jobs_active ON public.job_postings(is_active);

ALTER TABLE public.job_postings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active jobs" ON public.job_postings;
CREATE POLICY "Anyone can view active jobs"
  ON public.job_postings FOR SELECT
  TO public
  USING (is_active = true OR auth.role() = 'service_role');

-- 6. Education Classes Table
CREATE TABLE IF NOT EXISTS public.education_classes (
  id TEXT PRIMARY KEY,
  provider_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  institution_name TEXT DEFAULT '',
  teacher_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  level TEXT NOT NULL,
  format TEXT DEFAULT 'in_person' CHECK (format IN ('in_person', 'online', 'hybrid')),
  city TEXT NOT NULL,
  schedule TEXT,
  fee_per_month NUMERIC(10, 2) DEFAULT 0,
  syllabus TEXT DEFAULT '',
  contact_phone TEXT NOT NULL,
  contact_email TEXT DEFAULT '',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_classes_subject ON public.education_classes(subject);
CREATE INDEX IF NOT EXISTS idx_classes_active ON public.education_classes(is_active);

ALTER TABLE public.education_classes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active classes" ON public.education_classes;
CREATE POLICY "Anyone can view active classes"
  ON public.education_classes FOR SELECT
  TO public
  USING (is_active = true OR auth.role() = 'service_role');

COMMIT;
