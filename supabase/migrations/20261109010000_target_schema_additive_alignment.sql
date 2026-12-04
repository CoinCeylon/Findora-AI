-- =========================================================================
-- Findora AI: Additive Migration for Target Schema Alignment
-- Migration: 20261109010000_target_schema_additive_alignment.sql
-- Strictly ADDITIVE: preserves existing tables, data, and constraints.
-- Bridges existing public schema to normalized target blueprint.
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------
-- 1. Profiles & Roles Alignment
-- -------------------------------------------------------------
-- Alter existing public.profiles table additively
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
    ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_locale text NOT NULL DEFAULT 'en';
  END IF;
END $$;

-- user_roles table for role-based access control
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('customer','service_provider','store_admin','platform_approver','master_admin')),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, role)
);

-- -------------------------------------------------------------
-- 2. Taxonomy & Categories
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.taxonomy_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.taxonomy_categories(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  domain text NOT NULL DEFAULT 'retail' CHECK(domain IN ('retail','service','job','education','health','hospitality','other')),
  is_enabled boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Copy any existing categories into taxonomy_categories additively
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'categories') THEN
    INSERT INTO public.taxonomy_categories (id, slug, name, domain, is_enabled, sort_order, created_at, updated_at)
    SELECT 
      c.id, 
      c.slug, 
      c.name, 
      CASE 
        WHEN c.slug LIKE 'job%' THEN 'job'
        WHEN c.slug LIKE 'tutor%' OR c.slug = 'institute' OR c.slug = 'tech-coding' THEN 'education'
        WHEN c.slug IN ('ayurvedic', 'pharmacy') THEN 'health'
        WHEN c.slug = 'hospitality' THEN 'hospitality'
        WHEN c.slug IN ('delivery', 'mechanic', 'guide', 'carpenter', 'architect', 'engineer', 'labour', 'beauty-parlour', 'salon', 'other') THEN 'service'
        ELSE 'retail'
      END,
      COALESCE(c.is_active, true),
      COALESCE(c.sort_order, 0),
      COALESCE(c.created_at, now()),
      COALESCE(c.updated_at, now())
    FROM public.categories c
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      domain = EXCLUDED.domain,
      is_enabled = EXCLUDED.is_enabled,
      sort_order = EXCLUDED.sort_order,
      updated_at = EXCLUDED.updated_at;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.category_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -------------------------------------------------------------
-- 3. Retail Stores
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  contact_email text,
  contact_phone text,
  currency char(3) NOT NULL DEFAULT 'LKR',
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','suspended','rejected')),
  address text,
  city text,
  district text,
  province text,
  postal_code text,
  country_code char(2) NOT NULL DEFAULT 'LK',
  formatted_address text,
  place_id text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  service_radius_km numeric(7,2) DEFAULT 15,
  base_delivery_fee numeric(12,2) NOT NULL DEFAULT 0,
  pickup_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS stores_owner_idx ON public.stores(owner_user_id);
CREATE INDEX IF NOT EXISTS stores_status_city_idx ON public.stores(status,city);

-- -------------------------------------------------------------
-- 4. Products, Images, Variants, and Inventory Alignment
-- -------------------------------------------------------------
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'products') THEN
    ALTER TABLE public.products ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE CASCADE;
    ALTER TABLE public.products ADD COLUMN IF NOT EXISTS brand text;
    ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sku text;
    ALTER TABLE public.products ADD COLUMN IF NOT EXISTS alternate_names text[] NOT NULL DEFAULT '{}';
    ALTER TABLE public.products ADD COLUMN IF NOT EXISTS unit_specification text;
    ALTER TABLE public.products ADD COLUMN IF NOT EXISTS price numeric(12,2) CHECK(price >= 0);
    ALTER TABLE public.products ADD COLUMN IF NOT EXISTS delivery_available boolean NOT NULL DEFAULT false;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'product_images') THEN
    ALTER TABLE public.product_images ADD COLUMN IF NOT EXISTS imagekit_file_id text;
    ALTER TABLE public.product_images ADD COLUMN IF NOT EXISTS imagekit_file_path text;
    ALTER TABLE public.product_images ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 0;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'product_variants') THEN
    ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS label text;
    ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS attributes jsonb NOT NULL DEFAULT '{}'::jsonb;
    ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS price numeric(12,2) CHECK(price >= 0);
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'inventory') THEN
    ALTER TABLE public.inventory ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id) ON DELETE CASCADE;
    ALTER TABLE public.inventory ADD COLUMN IF NOT EXISTS quantity integer NOT NULL DEFAULT 0 CHECK(quantity >= 0);
  END IF;
END $$;

-- -------------------------------------------------------------
-- 5. Service Providers & Listings
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.service_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  business_name text NOT NULL,
  provider_type text NOT NULL,
  contact_person text,
  email text,
  phone text NOT NULL,
  whatsapp_number text,
  description text,
  profile_image_url text,
  banner_image_url text,
  address text,
  city text,
  postal_code text,
  country_code char(2) NOT NULL DEFAULT 'LK',
  latitude numeric(10,7),
  longitude numeric(10,7),
  service_radius_km numeric(7,2) DEFAULT 15,
  approval_status text NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending','approved','suspended','rejected')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS providers_owner_idx ON public.service_providers(user_id);
CREATE INDEX IF NOT EXISTS providers_type_status_idx ON public.service_providers(provider_type,approval_status,is_active);

CREATE TABLE IF NOT EXISTS public.service_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.taxonomy_categories(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  price numeric(12,2) CHECK(price >= 0),
  currency char(3) NOT NULL DEFAULT 'LKR',
  pricing_type text NOT NULL DEFAULT 'fixed' CHECK(pricing_type IN ('fixed','hourly','daily','quote','free')),
  unit text,
  image_urls text[] NOT NULL DEFAULT '{}',
  is_available boolean NOT NULL DEFAULT true,
  publication_status text NOT NULL DEFAULT 'draft' CHECK(publication_status IN ('draft','published','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS listings_provider_idx ON public.service_listings(provider_id,publication_status);

-- Provider Specialized Detail Tables
CREATE TABLE IF NOT EXISTS public.provider_delivery_details (
  provider_id uuid PRIMARY KEY REFERENCES public.service_providers(id) ON DELETE CASCADE,
  vehicle_type text,
  service_area text,
  max_distance_km numeric(7,2),
  supports_courier boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.provider_mechanic_details (
  provider_id uuid PRIMARY KEY REFERENCES public.service_providers(id) ON DELETE CASCADE,
  specialties text[] NOT NULL DEFAULT '{}',
  vehicle_types text[] NOT NULL DEFAULT '{}',
  mobile_service boolean NOT NULL DEFAULT false,
  emergency_service boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.provider_guide_details (
  provider_id uuid PRIMARY KEY REFERENCES public.service_providers(id) ON DELETE CASCADE,
  languages text[] NOT NULL DEFAULT '{}',
  regions text[] NOT NULL DEFAULT '{}',
  tour_modes text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS public.provider_health_details (
  provider_id uuid PRIMARY KEY REFERENCES public.service_providers(id) ON DELETE CASCADE,
  practitioner_type text,
  qualifications text[] NOT NULL DEFAULT '{}',
  languages text[] NOT NULL DEFAULT '{}',
  disclaimer text,
  verified_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.provider_hospitality_details (
  provider_id uuid PRIMARY KEY REFERENCES public.service_providers(id) ON DELETE CASCADE,
  venue_type text,
  cuisine_types text[] NOT NULL DEFAULT '{}',
  amenities text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS public.provider_trade_details (
  provider_id uuid PRIMARY KEY REFERENCES public.service_providers(id) ON DELETE CASCADE,
  trade_type text,
  skills text[] NOT NULL DEFAULT '{}',
  license_reference text
);

CREATE TABLE IF NOT EXISTS public.provider_education_details (
  provider_id uuid PRIMARY KEY REFERENCES public.service_providers(id) ON DELETE CASCADE,
  institution_type text,
  subjects text[] NOT NULL DEFAULT '{}',
  grade_levels text[] NOT NULL DEFAULT '{}',
  languages text[] NOT NULL DEFAULT '{}'
);

-- -------------------------------------------------------------
-- 6. Orders & Order Items Alignment
-- -------------------------------------------------------------
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'orders') THEN
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE RESTRICT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS fulfillment_type text CHECK(fulfillment_type IN ('delivery','pickup'));
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS subtotal numeric(12,2) CHECK(subtotal >= 0);
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_fee numeric(12,2) DEFAULT 0 CHECK(delivery_fee >= 0);
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS total numeric(12,2) CHECK(total >= 0);
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS address_snapshot jsonb;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_items') THEN
    ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_name_snapshot text;
    ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS unit_price numeric(12,2) CHECK(unit_price >= 0);
    ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS line_total numeric(12,2) CHECK(line_total >= 0);
    ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS delivery_available_snapshot boolean NOT NULL DEFAULT false;
  END IF;
END $$;

-- -------------------------------------------------------------
-- 7. Service Bookings
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.service_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.service_listings(id) ON DELETE RESTRICT,
  provider_id uuid NOT NULL REFERENCES public.service_providers(id) ON DELETE RESTRICT,
  customer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','accepted','in_progress','completed','cancelled','declined')),
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  location_text text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  customer_notes text,
  quoted_price numeric(12,2),
  final_price numeric(12,2),
  currency char(3) NOT NULL DEFAULT 'LKR',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bookings_customer_idx ON public.service_bookings(customer_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_provider_idx ON public.service_bookings(provider_id,status,scheduled_start);

-- -------------------------------------------------------------
-- 8. Education Classes & Enrollments
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.education_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  title text NOT NULL,
  subject text NOT NULL,
  description text,
  grade_level text,
  language text,
  schedule jsonb NOT NULL DEFAULT '{}'::jsonb,
  fee numeric(12,2) CHECK(fee >= 0),
  currency char(3) NOT NULL DEFAULT 'LKR',
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.education_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.education_classes(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','accepted','rejected','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(class_id,student_user_id)
);

-- -------------------------------------------------------------
-- 9. Job Postings & Applications
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_postings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.taxonomy_categories(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL,
  employment_type text,
  location_text text,
  salary_min numeric(12,2),
  salary_max numeric(12,2),
  currency char(3),
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','closed','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  applicant_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message text,
  resume_url text,
  status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','reviewing','shortlisted','rejected','hired','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(job_id,applicant_user_id)
);

-- -------------------------------------------------------------
-- 10. AI Workflow Persistence
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_processing_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_type text NOT NULL CHECK(job_type IN ('video_analysis','visual_search','voice_request','trip_plan','health_intake')),
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','processing','completed','failed','cancelled')),
  input_object_path text,
  input_url text,
  model_name text,
  error_code text,
  error_message text,
  requested_location jsonb,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_job_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.ai_processing_jobs(id) ON DELETE CASCADE,
  result_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  confidence numeric(5,4) CHECK(confidence BETWEEN 0 AND 1),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_jobs_user_idx ON public.ai_processing_jobs(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.trip_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  origin jsonb NOT NULL,
  destinations jsonb NOT NULL DEFAULT '[]'::jsonb,
  budget numeric(12,2),
  currency char(3),
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_job_id uuid REFERENCES public.ai_processing_jobs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -------------------------------------------------------------
-- 11. Platform Settings & Audit Logs
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -------------------------------------------------------------
-- 12. POS Orders & POS Order Items (for offline/in-store checkout)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pos_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  cashier_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  subtotal numeric(12,2) NOT NULL DEFAULT 0 CHECK(subtotal >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK(discount_amount >= 0),
  tax_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK(tax_amount >= 0),
  total_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK(total_amount >= 0),
  currency char(3) NOT NULL DEFAULT 'LKR',
  payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash','card','qr','split')),
  amount_tendered numeric(12,2) NOT NULL DEFAULT 0,
  change_due numeric(12,2) NOT NULL DEFAULT 0,
  customer_name text,
  customer_phone text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pos_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pos_order_id uuid NOT NULL REFERENCES public.pos_orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name_snapshot text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK(quantity > 0),
  unit_price numeric(12,2) NOT NULL DEFAULT 0 CHECK(unit_price >= 0),
  line_total numeric(12,2) NOT NULL DEFAULT 0 CHECK(line_total >= 0),
  currency char(3) NOT NULL DEFAULT 'LKR'
);

-- -------------------------------------------------------------
-- 13. Least-Privilege RLS Configuration
-- -------------------------------------------------------------
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY[
   'user_roles', 'taxonomy_categories', 'category_suggestions', 'stores',
   'service_providers', 'service_listings', 'provider_delivery_details',
   'provider_mechanic_details', 'provider_guide_details', 'provider_health_details',
   'provider_hospitality_details', 'provider_trade_details', 'provider_education_details',
   'service_bookings', 'education_classes', 'education_enrollments', 'job_postings',
   'job_applications', 'ai_processing_jobs', 'ai_job_results', 'trip_plans',
   'platform_settings', 'audit_logs', 'pos_orders', 'pos_order_items'
 ] LOOP
   IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = t) THEN
     EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
   END IF;
 END LOOP;
END $$;

-- Public read policies for published marketplace catalog
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'taxonomy_public_read' AND tablename = 'taxonomy_categories') THEN
    CREATE POLICY taxonomy_public_read ON public.taxonomy_categories FOR SELECT TO anon,authenticated USING(is_enabled);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'stores_public_approved' AND tablename = 'stores') THEN
    CREATE POLICY stores_public_approved ON public.stores FOR SELECT TO anon,authenticated USING(status='approved');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'stores_owner_read' AND tablename = 'stores') THEN
    CREATE POLICY stores_owner_read ON public.stores FOR SELECT TO authenticated USING(owner_user_id=auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'providers_public_approved' AND tablename = 'service_providers') THEN
    CREATE POLICY providers_public_approved ON public.service_providers FOR SELECT TO anon,authenticated USING(approval_status='approved' AND is_active);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'listings_public_published' AND tablename = 'service_listings') THEN
    CREATE POLICY listings_public_published ON public.service_listings FOR SELECT TO anon,authenticated USING(publication_status='published' AND is_available);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'bookings_customer_read' AND tablename = 'service_bookings') THEN
    CREATE POLICY bookings_customer_read ON public.service_bookings FOR SELECT TO authenticated USING(customer_user_id=auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'bookings_customer_create' AND tablename = 'service_bookings') THEN
    CREATE POLICY bookings_customer_create ON public.service_bookings FOR INSERT TO authenticated WITH CHECK(customer_user_id=auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ai_jobs_owner' AND tablename = 'ai_processing_jobs') THEN
    CREATE POLICY ai_jobs_owner ON public.ai_processing_jobs FOR SELECT TO authenticated USING(user_id=auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ai_results_owner' AND tablename = 'ai_job_results') THEN
    CREATE POLICY ai_results_owner ON public.ai_job_results FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.ai_processing_jobs j WHERE j.id=job_id AND j.user_id=auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'trip_plans_owner' AND tablename = 'trip_plans') THEN
    CREATE POLICY trip_plans_owner ON public.trip_plans FOR ALL TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'applications_owner_read' AND tablename = 'job_applications') THEN
    CREATE POLICY applications_owner_read ON public.job_applications FOR SELECT TO authenticated USING(applicant_user_id=auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'applications_owner_create' AND tablename = 'job_applications') THEN
    CREATE POLICY applications_owner_create ON public.job_applications FOR INSERT TO authenticated WITH CHECK(applicant_user_id=auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'enrollments_student_read' AND tablename = 'education_enrollments') THEN
    CREATE POLICY enrollments_student_read ON public.education_enrollments FOR SELECT TO authenticated USING(student_user_id=auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'enrollments_student_create' AND tablename = 'education_enrollments') THEN
    CREATE POLICY enrollments_student_create ON public.education_enrollments FOR INSERT TO authenticated WITH CHECK(student_user_id=auth.uid());
  END IF;
END $$;

COMMIT;
