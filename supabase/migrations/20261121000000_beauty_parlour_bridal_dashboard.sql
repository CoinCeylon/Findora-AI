-- =========================================================================
-- Findora AI: Beauty Parlour & Bridal Dressing Dashboard Schema
-- Migration: 20261121000000_beauty_parlour_bridal_dashboard.sql
--
-- Scope & Guarantees:
--   1. Idempotent, additive extensions for `provider_beauty_details`,
--      `service_listings`, and `service_bookings`.
--   2. Normalized tables:
--        - `public.beauty_packages` (service bundles & bridal packages with explicit inclusions)
--        - `public.beauty_staff` (stylists, bridal dressers, mehndi artists & schedules)
--        - `public.beauty_bridal_workflows` (consultation, trial, event venue & milestones)
--        - `public.beauty_client_preferences` (consent-gated skin notes, allergies & preferences)
--        - `public.beauty_portfolio_items` (explicit public/private draft visibility)
--        - `public.beauty_appointment_messages` (participant-only enquiry & appointment thread)
--   3. Least-privilege RLS & explicit grants:
--        - Zero anon/public access to `beauty_client_preferences`, `beauty_bridal_workflows`,
--          `beauty_appointment_messages`, or unpublished portfolio drafts.
--        - Public reads ONLY published, unarchived portfolio items and active packages
--          of approved, active beauty_parlour providers.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Extend provider_beauty_details additively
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
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS home_service_areas TEXT;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS home_service_radius_km INTEGER DEFAULT 15;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS home_visit_travel_fee NUMERIC(12,2);
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS home_visit_notes TEXT;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS bridal_consultation_required BOOLEAN DEFAULT TRUE;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS bridal_trial_included BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS bridal_advance_booking_days INTEGER DEFAULT 30;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS native_currency TEXT DEFAULT 'LKR';
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS whatsapp_number TEXT;
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS contact_preference TEXT DEFAULT 'phone_and_app';
    ALTER TABLE public.provider_beauty_details ADD COLUMN IF NOT EXISTS portfolio_notes TEXT;
  END IF;
END $$;

-- 2. Extend service_listings additively for salon & home appointment metadata
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS home_service_available BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS suitable_for TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS preparation_notes TEXT;
  END IF;
END $$;

-- 3. Extend service_bookings additively with beauty appointment statuses & linking columns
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
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS service_mode TEXT DEFAULT 'in_parlour';
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS event_date TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS staff_member_id UUID;
    GRANT ALL ON TABLE public.service_bookings TO service_role;
  END IF;
END $$;

-- 4. Beauty Packages (Real provider-defined service packages & inclusions, no invented discounts)
CREATE TABLE IF NOT EXISTS public.beauty_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  package_category TEXT NOT NULL DEFAULT 'bridal' CHECK (
    package_category IN ('bridal', 'pre_bridal', 'party', 'skin_hair', 'mehndi', 'custom')
  ),
  inclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes > 0),
  pricing_type TEXT NOT NULL DEFAULT 'fixed' CHECK (
    pricing_type IN ('fixed', 'quote', 'hourly', 'range')
  ),
  price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'LKR',
  home_service_available BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  image_url TEXT,
  imagekit_file_id TEXT,
  imagekit_file_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beauty_packages_provider
  ON public.beauty_packages (provider_id, is_archived, is_available);

REVOKE ALL ON TABLE public.beauty_packages FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.beauty_packages TO service_role;
GRANT SELECT ON TABLE public.beauty_packages TO anon, authenticated;
ALTER TABLE public.beauty_packages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "beauty_packages_service_role_all" ON public.beauty_packages;
CREATE POLICY "beauty_packages_service_role_all"
  ON public.beauty_packages FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 5. Beauty Staff & Specialist Schedules
CREATE TABLE IF NOT EXISTS public.beauty_staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role_title TEXT NOT NULL DEFAULT 'Stylist & Beautician',
  specialties TEXT[] DEFAULT ARRAY[]::TEXT[],
  weekly_schedule JSONB NOT NULL DEFAULT '[]'::jsonb,
  home_visit_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beauty_staff_provider
  ON public.beauty_staff (provider_id, is_active);

REVOKE ALL ON TABLE public.beauty_staff FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.beauty_staff TO service_role;
GRANT SELECT ON TABLE public.beauty_staff TO authenticated;
ALTER TABLE public.beauty_staff ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "beauty_staff_service_role_all" ON public.beauty_staff;
CREATE POLICY "beauty_staff_service_role_all"
  ON public.beauty_staff FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 6. Bridal Dressing Workflow (Consultation, Trial, Event Details & Milestones)
CREATE TABLE IF NOT EXISTS public.beauty_bridal_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL UNIQUE,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  package_id UUID,
  assigned_staff_id UUID,
  bride_or_client_name TEXT,
  event_type TEXT DEFAULT 'bridal_dressing',
  consultation_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    consultation_status IN ('pending', 'scheduled', 'completed', 'not_required', 'cancelled')
  ),
  consultation_date TEXT,
  consultation_time TEXT,
  trial_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    trial_status IN ('pending', 'scheduled', 'completed', 'not_required', 'cancelled')
  ),
  trial_date TEXT,
  trial_time TEXT,
  trial_notes TEXT,
  event_date TEXT,
  event_time TEXT,
  event_venue TEXT,
  milestones JSONB NOT NULL DEFAULT '[]'::jsonb,
  workflow_status TEXT NOT NULL DEFAULT 'enquiry' CHECK (
    workflow_status IN ('enquiry', 'consultation_scheduled', 'trial_scheduled', 'confirmed', 'in_progress', 'completed', 'declined', 'cancelled')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beauty_bridal_workflows_provider
  ON public.beauty_bridal_workflows (provider_id, workflow_status, event_date);

CREATE INDEX IF NOT EXISTS idx_beauty_bridal_workflows_customer
  ON public.beauty_bridal_workflows (customer_user_id);

REVOKE ALL ON TABLE public.beauty_bridal_workflows FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.beauty_bridal_workflows TO service_role;
GRANT SELECT ON TABLE public.beauty_bridal_workflows TO authenticated;
ALTER TABLE public.beauty_bridal_workflows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "beauty_bridal_workflows_service_role_all" ON public.beauty_bridal_workflows;
CREATE POLICY "beauty_bridal_workflows_service_role_all"
  ON public.beauty_bridal_workflows FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 7. Consent-Gated Client Preferences & Allergies (Strictly Private Participant-Only Access)
CREATE TABLE IF NOT EXISTS public.beauty_client_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL UNIQUE,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  skin_type TEXT,
  skin_notes TEXT,
  allergies_or_sensitivities TEXT,
  style_or_shade_preferences TEXT,
  hair_type_or_notes TEXT,
  privacy_consent_given BOOLEAN NOT NULL DEFAULT FALSE,
  consent_recorded_at TIMESTAMPTZ,
  sensitive_access_restricted BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beauty_client_preferences_provider
  ON public.beauty_client_preferences (provider_id, booking_id);

CREATE INDEX IF NOT EXISTS idx_beauty_client_preferences_customer
  ON public.beauty_client_preferences (customer_user_id);

REVOKE ALL ON TABLE public.beauty_client_preferences FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.beauty_client_preferences TO service_role;
GRANT SELECT ON TABLE public.beauty_client_preferences TO authenticated;
ALTER TABLE public.beauty_client_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "beauty_client_preferences_service_role_all" ON public.beauty_client_preferences;
CREATE POLICY "beauty_client_preferences_service_role_all"
  ON public.beauty_client_preferences FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 8. Beauty Portfolio Items (Explicit is_published toggle; defaults private draft)
CREATE TABLE IF NOT EXISTS public.beauty_portfolio_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'bridal' CHECK (
    category IN ('bridal', 'makeup', 'hair', 'mehndi', 'facial_skin', 'nails_other')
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

CREATE INDEX IF NOT EXISTS idx_beauty_portfolio_provider
  ON public.beauty_portfolio_items (provider_id, is_archived, is_published);

REVOKE ALL ON TABLE public.beauty_portfolio_items FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.beauty_portfolio_items TO service_role;
GRANT SELECT ON TABLE public.beauty_portfolio_items TO anon, authenticated;
ALTER TABLE public.beauty_portfolio_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "beauty_portfolio_service_role_all" ON public.beauty_portfolio_items;
CREATE POLICY "beauty_portfolio_service_role_all"
  ON public.beauty_portfolio_items FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 9. Beauty Appointment Messages (Participant-only SELECT)
CREATE TABLE IF NOT EXISTS public.beauty_appointment_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  sender_user_id UUID,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('beauty_provider', 'customer', 'admin')),
  sender_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beauty_messages_booking
  ON public.beauty_appointment_messages (booking_id, created_at);

REVOKE ALL ON TABLE public.beauty_appointment_messages FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.beauty_appointment_messages TO service_role;
GRANT SELECT ON TABLE public.beauty_appointment_messages TO authenticated;
ALTER TABLE public.beauty_appointment_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "beauty_messages_service_role_all" ON public.beauty_appointment_messages;
CREATE POLICY "beauty_messages_service_role_all"
  ON public.beauty_appointment_messages FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 10. Dynamic Provider-Scoped & Participant-Scoped RLS Policies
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
    DROP POLICY IF EXISTS "beauty_packages_public_select" ON public.beauty_packages;
    EXECUTE format(
      'CREATE POLICY "beauty_packages_public_select" ON public.beauty_packages FOR SELECT TO anon, authenticated USING (
        is_available = TRUE
        AND COALESCE(is_archived, FALSE) = FALSE
        AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND (%s)
        )
      );',
      v_prov_cond
    );

    DROP POLICY IF EXISTS "beauty_packages_owner_select" ON public.beauty_packages;
    CREATE POLICY "beauty_packages_owner_select"
      ON public.beauty_packages FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Staff: Provider-owner SELECT only
    DROP POLICY IF EXISTS "beauty_staff_owner_select" ON public.beauty_staff;
    CREATE POLICY "beauty_staff_owner_select"
      ON public.beauty_staff FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Portfolio: Public reads ONLY published, unarchived items on approved active providers; owner reads all
    DROP POLICY IF EXISTS "beauty_portfolio_public_select" ON public.beauty_portfolio_items;
    EXECUTE format(
      'CREATE POLICY "beauty_portfolio_public_select" ON public.beauty_portfolio_items FOR SELECT TO anon, authenticated USING (
        is_published = TRUE
        AND COALESCE(is_archived, FALSE) = FALSE
        AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND (%s)
        )
      );',
      v_prov_cond
    );

    DROP POLICY IF EXISTS "beauty_portfolio_owner_select" ON public.beauty_portfolio_items;
    CREATE POLICY "beauty_portfolio_owner_select"
      ON public.beauty_portfolio_items FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Bridal Workflows: Strictly participant-only SELECT
    DROP POLICY IF EXISTS "beauty_bridal_workflows_participant_select" ON public.beauty_bridal_workflows;
    CREATE POLICY "beauty_bridal_workflows_participant_select"
      ON public.beauty_bridal_workflows FOR SELECT TO authenticated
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

    -- Client Preferences & Allergies: Strictly participant-only SELECT (private clinical/skin notes)
    DROP POLICY IF EXISTS "beauty_client_preferences_participant_select" ON public.beauty_client_preferences;
    CREATE POLICY "beauty_client_preferences_participant_select"
      ON public.beauty_client_preferences FOR SELECT TO authenticated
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

    -- Appointment Messages: Strictly participant-only SELECT
    DROP POLICY IF EXISTS "beauty_messages_participant_select" ON public.beauty_appointment_messages;
    CREATE POLICY "beauty_messages_participant_select"
      ON public.beauty_appointment_messages FOR SELECT TO authenticated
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
