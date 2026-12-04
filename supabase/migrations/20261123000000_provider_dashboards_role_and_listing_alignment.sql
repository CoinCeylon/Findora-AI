-- =========================================================================
-- Findora AI: Narrow Provider Dashboards Role-Routing & Listing Alignment
-- Migration: 20261123000000_provider_dashboards_role_and_listing_alignment.sql
--
-- Strictly narrow, additive, and idempotent:
--   1. Aligns missing compatibility columns on profiles, service_providers,
--      and service_listings across TEXT and UUID schema variants.
--   2. Widens service_listings.category and pricing_type CHECK constraints
--      when those columns exist so carpenter, architect, beauty_parlour,
--      and salon listings persist cleanly.
--   3. Normalizes legacy alias slugs (e.g. 'beauty'/'beauty-parlour' ->
--      'beauty_parlour', 'carpentry'/'woodwork' -> 'carpenter') without
--      cross-mapping distinct specialties, and backfills profiles.provider_id.
--   4. Preserves RLS and grants narrow service_role + owner-scoped SELECT
--      access without blanket ALL TABLES grants.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Narrow compatibility columns on profiles
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'profiles'
  ) THEN
    ALTER TABLE public.profiles
      ADD COLUMN IF NOT EXISTS provider_id TEXT,
      ADD COLUMN IF NOT EXISTS provider_type TEXT,
      ADD COLUMN IF NOT EXISTS requested_provider_name TEXT,
      ADD COLUMN IF NOT EXISTS requested_provider_type TEXT,
      ADD COLUMN IF NOT EXISTS retail_category TEXT DEFAULT 'all',
      ADD COLUMN IF NOT EXISTS qualifications TEXT,
      ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb;
  END IF;
END $$;

-- 2. Narrow compatibility columns on service_providers
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_providers'
  ) THEN
    ALTER TABLE public.service_providers
      ADD COLUMN IF NOT EXISTS business_name TEXT,
      ADD COLUMN IF NOT EXISTS contact_person TEXT,
      ADD COLUMN IF NOT EXISTS email TEXT,
      ADD COLUMN IF NOT EXISTS contact_email TEXT,
      ADD COLUMN IF NOT EXISTS phone TEXT,
      ADD COLUMN IF NOT EXISTS contact_phone TEXT,
      ADD COLUMN IF NOT EXISTS address TEXT,
      ADD COLUMN IF NOT EXISTS physical_address TEXT,
      ADD COLUMN IF NOT EXISTS formatted_address TEXT,
      ADD COLUMN IF NOT EXISTS city TEXT,
      ADD COLUMN IF NOT EXISTS native_currency TEXT DEFAULT 'LKR',
      ADD COLUMN IF NOT EXISTS service_radius_km DOUBLE PRECISION DEFAULT 15.0,
      ADD COLUMN IF NOT EXISTS operating_hours TEXT,
      ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'pending',
      ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'pending',
      ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending',
      ADD COLUMN IF NOT EXISTS is_approved BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_online BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS qualifications TEXT,
      ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb;
  END IF;
END $$;

-- 3. Narrow compatibility columns and CHECK constraint alignment on service_listings
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings
      ADD COLUMN IF NOT EXISTS subcategory TEXT,
      ADD COLUMN IF NOT EXISTS listing_kind TEXT DEFAULT 'service',
      ADD COLUMN IF NOT EXISTS service_area TEXT,
      ADD COLUMN IF NOT EXISTS estimated_duration_text TEXT,
      ADD COLUMN IF NOT EXISTS estimated_duration_minutes INT,
      ADD COLUMN IF NOT EXISTS duration_minutes INT,
      ADD COLUMN IF NOT EXISTS pricing_notes TEXT,
      ADD COLUMN IF NOT EXISTS is_available BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS instant_booking BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS emergency_service BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS image_url TEXT,
      ADD COLUMN IF NOT EXISTS image_urls TEXT[],
      ADD COLUMN IF NOT EXISTS imagekit_file_id TEXT,
      ADD COLUMN IF NOT EXISTS imagekit_file_path TEXT;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'category'
    ) THEN
      ALTER TABLE public.service_listings DROP CONSTRAINT IF EXISTS service_listings_category_check;
      ALTER TABLE public.service_listings ADD CONSTRAINT service_listings_category_check CHECK (
        category IN (
          'delivery',
          'driver',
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
          'tutor',
          'institute',
          'employer',
          'other'
        )
      );
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'pricing_type'
    ) THEN
      ALTER TABLE public.service_listings DROP CONSTRAINT IF EXISTS service_listings_pricing_type_check;
      ALTER TABLE public.service_listings ADD CONSTRAINT service_listings_pricing_type_check CHECK (
        pricing_type IN ('fixed', 'hourly', 'daily', 'range', 'quote', 'free')
      );
    END IF;
  END IF;
END $$;

-- 4. Normalize legacy alias provider_type slugs without cross-contaminating specialist roles
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_providers'
  ) THEN
    UPDATE public.service_providers
    SET provider_type = CASE lower(regexp_replace(trim(provider_type), '[\s-]+', '_', 'g'))
      WHEN 'beauty' THEN 'beauty_parlour'
      WHEN 'bridal' THEN 'beauty_parlour'
      WHEN 'bridal_dressing' THEN 'beauty_parlour'
      WHEN 'hair_salon' THEN 'salon'
      WHEN 'hair_and_grooming_salon' THEN 'salon'
      WHEN 'carpentry' THEN 'carpenter'
      WHEN 'woodwork' THEN 'carpenter'
      WHEN 'architecture' THEN 'architect'
      ELSE provider_type
    END
    WHERE provider_type IS NOT NULL
      AND lower(regexp_replace(trim(provider_type), '[\s-]+', '_', 'g')) IN (
        'beauty', 'bridal', 'bridal_dressing', 'hair_salon', 'hair_and_grooming_salon',
        'carpentry', 'woodwork', 'architecture'
      );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'profiles'
  ) THEN
    UPDATE public.profiles
    SET provider_type = CASE lower(regexp_replace(trim(provider_type), '[\s-]+', '_', 'g'))
      WHEN 'beauty' THEN 'beauty_parlour'
      WHEN 'bridal' THEN 'beauty_parlour'
      WHEN 'bridal_dressing' THEN 'beauty_parlour'
      WHEN 'hair_salon' THEN 'salon'
      WHEN 'hair_and_grooming_salon' THEN 'salon'
      WHEN 'carpentry' THEN 'carpenter'
      WHEN 'woodwork' THEN 'carpenter'
      WHEN 'architecture' THEN 'architect'
      ELSE provider_type
    END
    WHERE provider_type IS NOT NULL
      AND lower(regexp_replace(trim(provider_type), '[\s-]+', '_', 'g')) IN (
        'beauty', 'bridal', 'bridal_dressing', 'hair_salon', 'hair_and_grooming_salon',
        'carpentry', 'woodwork', 'architecture'
      );

    -- Backfill profiles.provider_id from matching service_providers rows where unset
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'service_providers'
    ) THEN
      UPDATE public.profiles p
      SET provider_id = sp.id::text,
          provider_type = COALESCE(NULLIF(p.provider_type, ''), sp.provider_type)
      FROM (
        SELECT DISTINCT ON (user_id)
          user_id,
          id,
          provider_type
        FROM public.service_providers
        WHERE user_id IS NOT NULL
        ORDER BY user_id, COALESCE(is_approved, false) DESC, COALESCE(is_active, true) DESC, updated_at DESC NULLS LAST
      ) sp
      WHERE sp.user_id::text = p.id::text
        AND (p.provider_id IS NULL OR p.provider_id = '' OR p.provider_id LIKE 'sp_%');
    END IF;
  END IF;
END $$;

-- 5. Narrow service_role grants & RLS enforcement on core provider dashboard tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles', 'service_providers', 'service_listings', 'service_bookings']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;', t);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
      EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_all" ON public.%I;', t, t);
      EXECUTE format(
        'CREATE POLICY "%s_service_role_all" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        t,
        t
      );
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_bookings'
  ) THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.service_bookings FROM anon, PUBLIC;
    GRANT SELECT ON TABLE public.service_bookings TO authenticated;
    DROP POLICY IF EXISTS "service_bookings_provider_owner_select" ON public.service_bookings;
    CREATE POLICY "service_bookings_provider_owner_select"
      ON public.service_bookings
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.service_providers sp
          WHERE sp.id::text = service_bookings.provider_id::text
            AND sp.user_id::text = auth.uid()::text
        )
      );
  END IF;
END $$;

COMMIT;
