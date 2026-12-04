-- =========================================================================
-- Findora AI: Other Professional Services & Trades Dashboard Schema
-- Migration: 20261124000000_other_professional_services_dashboard.sql
--
-- Scope & Guarantees:
--   1. Idempotent, additive schema for `provider_type = 'other'`
--      (Other Professional Services & Trades).
--   2. Normalized tables:
--        - `public.provider_other_service_details`
--        - `public.other_service_portfolio_items`
--        - `public.other_service_quotes`
--        - `public.other_service_job_messages`
--   3. Preserves all existing data cleanly.
--   4. Least-privilege RLS:
--        - Public reads ONLY published, unarchived portfolio items and
--          public profile details of approved, active providers.
--        - Never exposes private verification docs or customer contact info.
--        - Quotes and messages visible ONLY to owning provider or request customer.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Ensure service_listings & service_bookings have required compatibility columns
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS subcategory TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS listing_kind TEXT DEFAULT 'service';
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'LKR';
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS service_area TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS estimated_duration_text TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS pricing_notes TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_available BOOLEAN DEFAULT TRUE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS imagekit_file_id TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS imagekit_file_path TEXT;
  END IF;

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
        'accepted',
        'confirmed',
        'scheduled',
        'in_progress',
        'completed',
        'cancelled'
      )
    );
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS provider_notes TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS site_visit_date TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS site_visit_time TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS project_start_date TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS project_end_date TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS customer_response TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS quote_id UUID;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS estimated_budget NUMERIC(12,2);
    GRANT ALL ON TABLE public.service_bookings TO service_role;
  END IF;
END $$;

-- 2. Provider Other Professional Services & Trades Profile Details
CREATE TABLE IF NOT EXISTS public.provider_other_service_details (
  provider_id TEXT PRIMARY KEY,
  profession_title TEXT,
  service_categories TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  skills TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  qualifications_summary TEXT,
  credential_reference TEXT,
  credentials_verified_by_platform BOOLEAN NOT NULL DEFAULT FALSE,
  languages_spoken TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  service_areas TEXT,
  working_hours TEXT,
  weekly_schedule JSONB NOT NULL DEFAULT '[]'::jsonb,
  availability_notes TEXT,
  contact_preference TEXT NOT NULL DEFAULT 'phone_and_app' CHECK (
    contact_preference IN ('phone', 'whatsapp', 'email', 'app_messages', 'phone_and_app')
  ),
  whatsapp_number TEXT,
  site_visit_available BOOLEAN NOT NULL DEFAULT TRUE,
  remote_consultation_available BOOLEAN NOT NULL DEFAULT FALSE,
  quote_turnaround_note TEXT,
  native_currency TEXT NOT NULL DEFAULT 'LKR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE public.provider_other_service_details FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.provider_other_service_details TO service_role;
GRANT SELECT ON TABLE public.provider_other_service_details TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.provider_other_service_details TO authenticated;
ALTER TABLE public.provider_other_service_details ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "other_service_details_service_role_all" ON public.provider_other_service_details;
CREATE POLICY "other_service_details_service_role_all"
  ON public.provider_other_service_details FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 3. Completed Work Portfolio Items
CREATE TABLE IF NOT EXISTS public.other_service_portfolio_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  category_label TEXT,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  completion_date TEXT,
  location_label TEXT,
  image_url TEXT NOT NULL,
  imagekit_file_id TEXT,
  imagekit_file_path TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_other_service_portfolio_provider
  ON public.other_service_portfolio_items (provider_id, is_archived, is_published);

CREATE INDEX IF NOT EXISTS idx_other_service_portfolio_service
  ON public.other_service_portfolio_items (service_listing_id);

REVOKE ALL ON TABLE public.other_service_portfolio_items FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.other_service_portfolio_items TO service_role;
GRANT SELECT ON TABLE public.other_service_portfolio_items TO anon, authenticated;
ALTER TABLE public.other_service_portfolio_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "other_service_portfolio_service_role_all" ON public.other_service_portfolio_items;
CREATE POLICY "other_service_portfolio_service_role_all"
  ON public.other_service_portfolio_items FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 4. Quotations for Other Professional Services & Trades
CREATE TABLE IF NOT EXISTS public.other_service_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  customer_user_id UUID,
  quote_number TEXT NOT NULL,
  title TEXT NOT NULL,
  scope_summary TEXT,
  line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'LKR',
  is_final_price BOOLEAN NOT NULL DEFAULT FALSE,
  valid_until TEXT,
  estimated_duration TEXT,
  quote_notes TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'sent', 'accepted', 'declined', 'revised', 'expired')
  ),
  sent_at TIMESTAMPTZ,
  customer_responded_at TIMESTAMPTZ,
  customer_decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_other_service_quotes_provider_status
  ON public.other_service_quotes (provider_id, status);

CREATE INDEX IF NOT EXISTS idx_other_service_quotes_booking
  ON public.other_service_quotes (booking_id);

CREATE INDEX IF NOT EXISTS idx_other_service_quotes_customer
  ON public.other_service_quotes (customer_user_id);

REVOKE ALL ON TABLE public.other_service_quotes FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.other_service_quotes TO service_role;
GRANT SELECT ON TABLE public.other_service_quotes TO authenticated;
ALTER TABLE public.other_service_quotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "other_service_quotes_service_role_all" ON public.other_service_quotes;
CREATE POLICY "other_service_quotes_service_role_all"
  ON public.other_service_quotes FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 5. Enquiry Follow-Up Questions & Messages Thread
CREATE TABLE IF NOT EXISTS public.other_service_job_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  sender_user_id UUID,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('provider', 'customer', 'admin')),
  sender_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_other_service_job_messages_booking
  ON public.other_service_job_messages (booking_id, created_at);

CREATE INDEX IF NOT EXISTS idx_other_service_job_messages_provider
  ON public.other_service_job_messages (provider_id);

REVOKE ALL ON TABLE public.other_service_job_messages FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.other_service_job_messages TO service_role;
GRANT SELECT ON TABLE public.other_service_job_messages TO authenticated;
ALTER TABLE public.other_service_job_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "other_service_job_messages_service_role_all" ON public.other_service_job_messages;
CREATE POLICY "other_service_job_messages_service_role_all"
  ON public.other_service_job_messages FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 6. Dynamic Provider-Scoped RLS Policies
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

    -- Provider Details public & owner policies
    DROP POLICY IF EXISTS "other_service_details_public_select" ON public.provider_other_service_details;
    EXECUTE format(
      'CREATE POLICY "other_service_details_public_select" ON public.provider_other_service_details FOR SELECT TO anon, authenticated USING (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND (%s)
        )
      );',
      v_prov_cond
    );

    DROP POLICY IF EXISTS "other_service_details_owner_all" ON public.provider_other_service_details;
    CREATE POLICY "other_service_details_owner_all"
      ON public.provider_other_service_details FOR ALL TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      )
      WITH CHECK (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Portfolio public & owner SELECT policies
    DROP POLICY IF EXISTS "other_service_portfolio_public_select" ON public.other_service_portfolio_items;
    EXECUTE format(
      'CREATE POLICY "other_service_portfolio_public_select" ON public.other_service_portfolio_items FOR SELECT TO anon, authenticated USING (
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

    DROP POLICY IF EXISTS "other_service_portfolio_owner_select" ON public.other_service_portfolio_items;
    CREATE POLICY "other_service_portfolio_owner_select"
      ON public.other_service_portfolio_items FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Quotes participant SELECT policy
    DROP POLICY IF EXISTS "other_service_quotes_participant_select" ON public.other_service_quotes;
    CREATE POLICY "other_service_quotes_participant_select"
      ON public.other_service_quotes FOR SELECT TO authenticated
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

    -- Job messages participant SELECT policy
    DROP POLICY IF EXISTS "other_service_job_messages_participant_select" ON public.other_service_job_messages;
    CREATE POLICY "other_service_job_messages_participant_select"
      ON public.other_service_job_messages FOR SELECT TO authenticated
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
