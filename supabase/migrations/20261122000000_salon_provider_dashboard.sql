-- =========================================================================
-- Findora AI: Hair & Grooming Salon Dashboard Schema
-- Migration: 20261122000000_salon_provider_dashboard.sql
--
-- Scope & Guarantees:
--   1. Idempotent, additive extensions for `provider_beauty_details`,
--      `service_listings`, and `service_bookings`.
--   2. Normalized tables:
--        - `public.salon_packages` (genuine salon service combinations with inclusions)
--        - `public.salon_staff` (stylists, barbers, colorists & weekly schedules)
--        - `public.salon_portfolio_items` (haircut/styling/grooming/salon photos with explicit is_published)
--        - `public.salon_appointment_messages` (participant-only booking message thread)
--   3. Least-privilege RLS & explicit grants:
--        - Zero anon/public access to `salon_staff` (which holds private staff notes),
--          `salon_appointment_messages`, or unpublished portfolio drafts.
--        - Public reads ONLY active unarchived packages and published, unarchived
--          portfolio items belonging to approved, active `salon` providers.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Extend provider_beauty_details additively for salon schedules & capacity
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'provider_beauty_details'
  ) THEN
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS working_hours TEXT;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS weekly_schedule JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS appointment_capacity INTEGER DEFAULT 2;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS specialties TEXT[] DEFAULT ARRAY[]::TEXT[];
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS native_currency TEXT DEFAULT 'LKR';
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS whatsapp_number TEXT;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS contact_preference TEXT DEFAULT 'phone_and_app';
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS portfolio_notes TEXT;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS slot_duration_minutes INTEGER DEFAULT 30;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS booking_buffer_minutes INTEGER DEFAULT 10;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS walk_ins_accepted BOOLEAN DEFAULT TRUE;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS advance_booking_days INTEGER DEFAULT 30;
  END IF;
END $$;

-- 2. Extend service_listings additively for salon service metadata
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS suitable_for TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS preparation_notes TEXT;
  END IF;
END $$;

-- 3. Extend service_bookings additively with salon appointment statuses & linking columns
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_bookings'
  ) THEN
    ALTER TABLE public.service_bookings DROP CONSTRAINT IF EXISTS service_bookings_status_check;
    ALTER TABLE public.service_bookings ADD CONSTRAINT service_bookings_status_check CHECK (
      status IN (
        'pending',
        'requested',
        'quoted',
        'proposed',
        'accepted',
        'confirmed',
        'scheduled',
        'rescheduled',
        'in_progress',
        'awaiting_client_feedback',
        'completed',
        'declined',
        'cancelled'
      )
    );
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS package_id UUID;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS service_mode TEXT DEFAULT 'in_salon';
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS staff_member_id UUID;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS provider_notes TEXT;
    GRANT ALL ON TABLE public.service_bookings TO service_role;
  END IF;
END $$;

-- 4. Salon Packages (Real service combinations with explicit inclusions; no fabricated discounts)
CREATE TABLE IF NOT EXISTS public.salon_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  package_category TEXT NOT NULL DEFAULT 'combo_package' CHECK (
    package_category IN (
      'haircut_styling',
      'beard_grooming',
      'coloring_highlights',
      'hair_treatment',
      'combo_package',
      'custom'
    )
  ),
  inclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes > 0),
  pricing_type TEXT NOT NULL DEFAULT 'fixed' CHECK (
    pricing_type IN ('fixed', 'quote', 'hourly', 'range')
  ),
  price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'LKR',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  image_url TEXT,
  imagekit_file_id TEXT,
  imagekit_file_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_salon_packages_provider
  ON public.salon_packages (provider_id, is_archived, is_available);

REVOKE ALL ON TABLE public.salon_packages FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.salon_packages TO service_role;
GRANT SELECT ON TABLE public.salon_packages TO anon, authenticated;
ALTER TABLE public.salon_packages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "salon_packages_service_role_all" ON public.salon_packages;
CREATE POLICY "salon_packages_service_role_all"
  ON public.salon_packages FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 5. Salon Staff & Stylist Profiles (Private owner-only RLS; public stylist names served via API)
CREATE TABLE IF NOT EXISTS public.salon_staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role_title TEXT NOT NULL DEFAULT 'Hair Stylist & Barber',
  specialties TEXT[] DEFAULT ARRAY[]::TEXT[],
  weekly_schedule JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_salon_staff_provider
  ON public.salon_staff (provider_id, is_active);

REVOKE ALL ON TABLE public.salon_staff FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.salon_staff TO service_role;
GRANT SELECT ON TABLE public.salon_staff TO authenticated;
ALTER TABLE public.salon_staff ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "salon_staff_service_role_all" ON public.salon_staff;
CREATE POLICY "salon_staff_service_role_all"
  ON public.salon_staff FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 6. Salon Portfolio Items (Explicit is_published toggle; defaults private draft)
CREATE TABLE IF NOT EXISTS public.salon_portfolio_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'haircut' CHECK (
    category IN ('haircut', 'styling', 'beard_grooming', 'coloring', 'treatment', 'salon_space')
  ),
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  image_url TEXT NOT NULL,
  imagekit_file_id TEXT,
  imagekit_file_path TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_salon_portfolio_provider
  ON public.salon_portfolio_items (provider_id, is_archived, is_published);

REVOKE ALL ON TABLE public.salon_portfolio_items FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.salon_portfolio_items TO service_role;
GRANT SELECT ON TABLE public.salon_portfolio_items TO anon, authenticated;
ALTER TABLE public.salon_portfolio_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "salon_portfolio_service_role_all" ON public.salon_portfolio_items;
CREATE POLICY "salon_portfolio_service_role_all"
  ON public.salon_portfolio_items FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 7. Salon Appointment Messages (Strictly participant-only SELECT)
CREATE TABLE IF NOT EXISTS public.salon_appointment_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  sender_user_id UUID,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('salon_provider', 'customer', 'admin')),
  sender_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_salon_messages_booking
  ON public.salon_appointment_messages (booking_id, created_at);

REVOKE ALL ON TABLE public.salon_appointment_messages FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.salon_appointment_messages TO service_role;
GRANT SELECT ON TABLE public.salon_appointment_messages TO authenticated;
ALTER TABLE public.salon_appointment_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "salon_messages_service_role_all" ON public.salon_appointment_messages;
CREATE POLICY "salon_messages_service_role_all"
  ON public.salon_appointment_messages FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 8. Dynamic Provider-Scoped & Participant-Scoped RLS Policies
DO $$
DECLARE
  v_prov_cond TEXT := 'TRUE';
  v_has_sp BOOLEAN := FALSE;
  v_has_status BOOLEAN := FALSE;
  v_has_verif BOOLEAN := FALSE;
  v_has_approved BOOLEAN := FALSE;
  v_has_active BOOLEAN := FALSE;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_providers'
  ) INTO v_has_sp;

  IF v_has_sp THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'status'
    ) INTO v_has_status;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'verification_status'
    ) INTO v_has_verif;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'is_approved'
    ) INTO v_has_approved;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'is_active'
    ) INTO v_has_active;

    IF v_has_active THEN
      v_prov_cond := v_prov_cond || ' AND COALESCE(sp.is_active, TRUE) = TRUE';
    END IF;
    IF v_has_approved AND v_has_verif THEN
      v_prov_cond := v_prov_cond || ' AND (COALESCE(sp.is_approved, FALSE) = TRUE OR sp.verification_status = ''approved'')';
    ELSIF v_has_verif THEN
      v_prov_cond := v_prov_cond || ' AND sp.verification_status = ''approved''';
    ELSIF v_has_status THEN
      v_prov_cond := v_prov_cond || ' AND sp.status = ''approved''';
    ELSIF v_has_approved THEN
      v_prov_cond := v_prov_cond || ' AND COALESCE(sp.is_approved, FALSE) = TRUE';
    END IF;

    -- Packages: Public reads active unarchived packages on approved active providers; owner reads all
    DROP POLICY IF EXISTS "salon_packages_public_select" ON public.salon_packages;
    EXECUTE format(
      'CREATE POLICY "salon_packages_public_select" ON public.salon_packages FOR SELECT TO anon, authenticated USING (
        is_available = TRUE
        AND COALESCE(is_archived, FALSE) = FALSE
        AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.provider_type = ''salon''
            AND (%s)
        )
      );',
      v_prov_cond
    );

    DROP POLICY IF EXISTS "salon_packages_owner_select" ON public.salon_packages;
    CREATE POLICY "salon_packages_owner_select"
      ON public.salon_packages FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Staff: Provider-owner SELECT only (protects private staff notes)
    DROP POLICY IF EXISTS "salon_staff_owner_select" ON public.salon_staff;
    CREATE POLICY "salon_staff_owner_select"
      ON public.salon_staff FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Portfolio: Public reads ONLY published, unarchived items on approved active salon providers; owner reads all
    DROP POLICY IF EXISTS "salon_portfolio_public_select" ON public.salon_portfolio_items;
    EXECUTE format(
      'CREATE POLICY "salon_portfolio_public_select" ON public.salon_portfolio_items FOR SELECT TO anon, authenticated USING (
        is_published = TRUE
        AND COALESCE(is_archived, FALSE) = FALSE
        AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.provider_type = ''salon''
            AND (%s)
        )
      );',
      v_prov_cond
    );

    DROP POLICY IF EXISTS "salon_portfolio_owner_select" ON public.salon_portfolio_items;
    CREATE POLICY "salon_portfolio_owner_select"
      ON public.salon_portfolio_items FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Appointment Messages: Strictly participant-only SELECT
    DROP POLICY IF EXISTS "salon_messages_participant_select" ON public.salon_appointment_messages;
    CREATE POLICY "salon_messages_participant_select"
      ON public.salon_appointment_messages FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND (
          customer_user_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.service_providers sp
            WHERE sp.id::text = provider_id::text
              AND sp.user_id = auth.uid()
          )
        )
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
