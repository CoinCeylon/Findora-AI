-- =========================================================================
-- Findora AI: Carpenter & Woodwork Specialist Dashboard Schema
-- Migration: 20261119000000_carpenter_dashboard_portfolio_quotes.sql
--
-- Scope & Guarantees:
--   1. Idempotent, additive schema extensions for `provider_trade_details`,
--      `service_listings`, and `service_bookings`.
--   2. Normalized tables:
--        - `public.carpenter_portfolio_items`
--        - `public.carpenter_quotes`
--        - `public.carpenter_job_messages`
--   3. Least-privilege RLS & explicit grants:
--        - Public reads ONLY published, unarchived portfolio items of approved,
--          active providers.
--        - Quotes and follow-up messages are visible ONLY to the owning
--          provider and the customer who submitted the enquiry.
--        - Zero direct client mutations (handled via verified Express APIs).
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Extend provider_trade_details with carpentry skills, service areas, hours & preferences
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'provider_trade_details'
  ) THEN
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS skills TEXT[] DEFAULT ARRAY[]::TEXT[];
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS wood_specialties TEXT;
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS service_areas TEXT;
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS working_hours TEXT;
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS contact_preference TEXT DEFAULT 'phone_and_app';
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS site_visit_available BOOLEAN DEFAULT TRUE;
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS custom_quotes_enabled BOOLEAN DEFAULT TRUE;
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS native_currency TEXT DEFAULT 'LKR';
  END IF;
END $$;

-- 2. Extend service_listings with estimated duration label & pricing notes
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS service_area TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS listing_kind TEXT DEFAULT 'service';
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'LKR';
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS estimated_duration_text TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS pricing_notes TEXT;
  END IF;
END $$;

-- 3. Extend service_bookings with carpentry workflow statuses, site visits, and quote linking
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

-- 4. Completed Work Portfolio Items
CREATE TABLE IF NOT EXISTS public.carpenter_portfolio_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  wood_type TEXT,
  dimensions TEXT,
  completion_date TEXT,
  image_url TEXT NOT NULL,
  imagekit_file_id TEXT,
  imagekit_file_path TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_carpenter_portfolio_provider
  ON public.carpenter_portfolio_items (provider_id, is_archived, is_published);

CREATE INDEX IF NOT EXISTS idx_carpenter_portfolio_service
  ON public.carpenter_portfolio_items (service_listing_id);

REVOKE ALL ON TABLE public.carpenter_portfolio_items FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.carpenter_portfolio_items TO service_role;
GRANT SELECT ON TABLE public.carpenter_portfolio_items TO anon, authenticated;
ALTER TABLE public.carpenter_portfolio_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "carpenter_portfolio_service_role_all" ON public.carpenter_portfolio_items;
CREATE POLICY "carpenter_portfolio_service_role_all"
  ON public.carpenter_portfolio_items FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 5. Itemized Carpentry Quotations
CREATE TABLE IF NOT EXISTS public.carpenter_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  customer_user_id UUID,
  quote_number TEXT NOT NULL,
  title TEXT NOT NULL,
  dimensions TEXT,
  materials_summary TEXT,
  line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  materials_subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (materials_subtotal >= 0),
  labour_subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (labour_subtotal >= 0),
  other_subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (other_subtotal >= 0),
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

CREATE INDEX IF NOT EXISTS idx_carpenter_quotes_provider_status
  ON public.carpenter_quotes (provider_id, status);

CREATE INDEX IF NOT EXISTS idx_carpenter_quotes_booking
  ON public.carpenter_quotes (booking_id);

CREATE INDEX IF NOT EXISTS idx_carpenter_quotes_customer
  ON public.carpenter_quotes (customer_user_id);

REVOKE ALL ON TABLE public.carpenter_quotes FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.carpenter_quotes TO service_role;
GRANT SELECT ON TABLE public.carpenter_quotes TO authenticated;
ALTER TABLE public.carpenter_quotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "carpenter_quotes_service_role_all" ON public.carpenter_quotes;
CREATE POLICY "carpenter_quotes_service_role_all"
  ON public.carpenter_quotes FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 6. Enquiry Follow-Up Question / Message Thread
CREATE TABLE IF NOT EXISTS public.carpenter_job_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  sender_user_id UUID,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('carpenter', 'customer', 'admin')),
  sender_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_carpenter_job_messages_booking
  ON public.carpenter_job_messages (booking_id, created_at);

CREATE INDEX IF NOT EXISTS idx_carpenter_job_messages_provider
  ON public.carpenter_job_messages (provider_id);

REVOKE ALL ON TABLE public.carpenter_job_messages FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.carpenter_job_messages TO service_role;
GRANT SELECT ON TABLE public.carpenter_job_messages TO authenticated;
ALTER TABLE public.carpenter_job_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "carpenter_job_messages_service_role_all" ON public.carpenter_job_messages;
CREATE POLICY "carpenter_job_messages_service_role_all"
  ON public.carpenter_job_messages FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 7. Dynamic Provider-Scoped RLS Policies (Resilient to schema column variations)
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

    -- Portfolio public & owner SELECT policies
    DROP POLICY IF EXISTS "carpenter_portfolio_public_select" ON public.carpenter_portfolio_items;
    EXECUTE format(
      'CREATE POLICY "carpenter_portfolio_public_select" ON public.carpenter_portfolio_items FOR SELECT TO anon, authenticated USING (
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

    DROP POLICY IF EXISTS "carpenter_portfolio_owner_select" ON public.carpenter_portfolio_items;
    CREATE POLICY "carpenter_portfolio_owner_select"
      ON public.carpenter_portfolio_items FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Quotes SELECT policy for provider owner or booking customer
    DROP POLICY IF EXISTS "carpenter_quotes_participant_select" ON public.carpenter_quotes;
    CREATE POLICY "carpenter_quotes_participant_select"
      ON public.carpenter_quotes FOR SELECT TO authenticated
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

    -- Messages SELECT policy for provider owner or booking customer
    DROP POLICY IF EXISTS "carpenter_job_messages_participant_select" ON public.carpenter_job_messages;
    CREATE POLICY "carpenter_job_messages_participant_select"
      ON public.carpenter_job_messages FOR SELECT TO authenticated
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
