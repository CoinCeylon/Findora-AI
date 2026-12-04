-- =========================================================================
-- Findora AI: Chartered Architect & Design Dashboard Schema
-- Migration: 20261120000000_architect_dashboard_portfolio_proposals_projects.sql
--
-- Scope & Guarantees:
--   1. Idempotent, additive schema extensions for `provider_trade_details`,
--      `service_listings`, and `service_bookings`.
--   2. Normalized tables:
--        - `public.architect_portfolio_items` (explicit public/private visibility)
--        - `public.architect_consultations` (consultation schedule & availability)
--        - `public.architect_proposals` (estimates/proposals vs accepted contracts)
--        - `public.architect_enquiry_messages` (follow-up question threads)
--        - `public.architect_project_milestones` (accepted project progress stages)
--        - `public.architect_project_documents` (strictly participant-scoped files)
--   3. Least-privilege RLS & explicit grants:
--        - Public reads ONLY published, unarchived portfolio items of approved,
--          active architect providers.
--        - Private portfolio items remain invisible to public/anon users.
--        - Documents, proposals, consultations, milestones, and messages are
--          visible ONLY to the owning architect provider and the relevant client.
--        - Zero public/anon exposure for project documents.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Extend provider_trade_details with architect studio disciplines & consultation settings
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'provider_trade_details'
  ) THEN
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS design_specialties TEXT[] DEFAULT ARRAY[]::TEXT[];
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS architectural_stages TEXT[] DEFAULT ARRAY[]::TEXT[];
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS consultation_fee NUMERIC(12,2);
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS consultation_duration_minutes INTEGER DEFAULT 60;
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS consultation_modes TEXT[] DEFAULT ARRAY['video', 'in_person', 'site_visit']::TEXT[];
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS consultation_availability JSONB DEFAULT '{}'::jsonb;
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS studio_credentials_note TEXT;
    ALTER TABLE public.provider_trade_details ADD COLUMN IF NOT EXISTS permit_assistance_scope TEXT;
  END IF;
END $$;

-- 2. Extend service_listings with architectural deliverables & stage metadata
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS deliverables_summary TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS revision_rounds INTEGER;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS architectural_stage TEXT;
  END IF;
END $$;

-- 3. Extend service_bookings with architect project workflow statuses & fields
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
        'in_progress',
        'awaiting_client_feedback',
        'completed',
        'cancelled'
      )
    );
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS project_title TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS project_type TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS plot_area_or_size TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS preferred_consultation_time TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS active_proposal_id UUID;
    GRANT ALL ON TABLE public.service_bookings TO service_role;
  END IF;
END $$;

-- 4. Architect Portfolio Items (Explicit is_published toggle; defaults private/draft until published)
CREATE TABLE IF NOT EXISTS public.architect_portfolio_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  project_category TEXT NOT NULL DEFAULT 'residential',
  item_type TEXT NOT NULL DEFAULT 'photo' CHECK (
    item_type IN ('photo', 'drawing', 'concept_render', 'floor_plan', 'elevation', 'interior_sample')
  ),
  location_label TEXT,
  area_sqm NUMERIC(10,2),
  completion_year TEXT,
  design_notes TEXT,
  image_url TEXT NOT NULL,
  imagekit_file_id TEXT,
  imagekit_file_path TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_architect_portfolio_provider
  ON public.architect_portfolio_items (provider_id, is_archived, is_published);

CREATE INDEX IF NOT EXISTS idx_architect_portfolio_service
  ON public.architect_portfolio_items (service_listing_id);

REVOKE ALL ON TABLE public.architect_portfolio_items FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.architect_portfolio_items TO service_role;
GRANT SELECT ON TABLE public.architect_portfolio_items TO anon, authenticated;
ALTER TABLE public.architect_portfolio_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "architect_portfolio_service_role_all" ON public.architect_portfolio_items;
CREATE POLICY "architect_portfolio_service_role_all"
  ON public.architect_portfolio_items FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 5. Architect Consultations & Availability Bookings
CREATE TABLE IF NOT EXISTS public.architect_consultations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT,
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  customer_user_id UUID,
  client_name TEXT NOT NULL,
  client_phone TEXT,
  client_email TEXT,
  consultation_mode TEXT NOT NULL DEFAULT 'video' CHECK (
    consultation_mode IN ('video', 'in_person', 'site_visit', 'phone')
  ),
  scheduled_date TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  location_or_link TEXT,
  agenda TEXT,
  provider_notes TEXT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'confirmed', 'rescheduled', 'completed', 'cancelled')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_architect_consultations_provider_date
  ON public.architect_consultations (provider_id, scheduled_date, status);

CREATE INDEX IF NOT EXISTS idx_architect_consultations_booking
  ON public.architect_consultations (booking_id);

CREATE INDEX IF NOT EXISTS idx_architect_consultations_customer
  ON public.architect_consultations (customer_user_id);

REVOKE ALL ON TABLE public.architect_consultations FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.architect_consultations TO service_role;
GRANT SELECT ON TABLE public.architect_consultations TO authenticated;
ALTER TABLE public.architect_consultations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "architect_consultations_service_role_all" ON public.architect_consultations;
CREATE POLICY "architect_consultations_service_role_all"
  ON public.architect_consultations FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 6. Architect Proposals & Quotations (Distinguishes non-binding estimates from accepted contracts)
CREATE TABLE IF NOT EXISTS public.architect_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  service_listing_id TEXT,
  customer_user_id UUID,
  proposal_number TEXT NOT NULL,
  title TEXT NOT NULL,
  scope_of_work TEXT NOT NULL,
  deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  fee_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
  fee_estimate NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (fee_estimate >= 0),
  currency TEXT NOT NULL DEFAULT 'LKR',
  estimated_timeline TEXT,
  terms_and_conditions TEXT,
  valid_until TEXT,
  is_binding_contract BOOLEAN NOT NULL DEFAULT FALSE,
  contract_accepted_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'sent', 'revised', 'accepted', 'declined', 'expired')
  ),
  sent_at TIMESTAMPTZ,
  customer_responded_at TIMESTAMPTZ,
  customer_decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_architect_proposals_provider_status
  ON public.architect_proposals (provider_id, status);

CREATE INDEX IF NOT EXISTS idx_architect_proposals_booking
  ON public.architect_proposals (booking_id);

CREATE INDEX IF NOT EXISTS idx_architect_proposals_customer
  ON public.architect_proposals (customer_user_id);

REVOKE ALL ON TABLE public.architect_proposals FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.architect_proposals TO service_role;
GRANT SELECT ON TABLE public.architect_proposals TO authenticated;
ALTER TABLE public.architect_proposals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "architect_proposals_service_role_all" ON public.architect_proposals;
CREATE POLICY "architect_proposals_service_role_all"
  ON public.architect_proposals FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 7. Enquiry Follow-Up Question / Message Thread
CREATE TABLE IF NOT EXISTS public.architect_enquiry_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  sender_user_id UUID,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('architect', 'customer', 'admin')),
  sender_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_architect_enquiry_messages_booking
  ON public.architect_enquiry_messages (booking_id, created_at);

CREATE INDEX IF NOT EXISTS idx_architect_enquiry_messages_provider
  ON public.architect_enquiry_messages (provider_id);

REVOKE ALL ON TABLE public.architect_enquiry_messages FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.architect_enquiry_messages TO service_role;
GRANT SELECT ON TABLE public.architect_enquiry_messages TO authenticated;
ALTER TABLE public.architect_enquiry_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "architect_enquiry_messages_service_role_all" ON public.architect_enquiry_messages;
CREATE POLICY "architect_enquiry_messages_service_role_all"
  ON public.architect_enquiry_messages FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 8. Architect Project Milestones
CREATE TABLE IF NOT EXISTS public.architect_project_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  title TEXT NOT NULL,
  description TEXT,
  stage_name TEXT,
  due_date TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'in_progress', 'awaiting_client_feedback', 'completed')
  ),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_architect_milestones_booking
  ON public.architect_project_milestones (booking_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_architect_milestones_provider
  ON public.architect_project_milestones (provider_id, status);

REVOKE ALL ON TABLE public.architect_project_milestones FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.architect_project_milestones TO service_role;
GRANT SELECT ON TABLE public.architect_project_milestones TO authenticated;
ALTER TABLE public.architect_project_milestones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "architect_milestones_service_role_all" ON public.architect_project_milestones;
CREATE POLICY "architect_milestones_service_role_all"
  ON public.architect_project_milestones FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 9. Private Client & Project Documents (NEVER exposed publicly; participant-only)
CREATE TABLE IF NOT EXISTS public.architect_project_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  customer_user_id UUID,
  uploaded_by_user_id UUID,
  title TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'drawing' CHECK (
    document_type IN ('drawing', 'floor_plan', 'permit_pack', 'specification', 'proposal_pdf', 'contract', 'site_photo', 'other')
  ),
  version_label TEXT DEFAULT 'v1.0',
  notes TEXT,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  imagekit_file_id TEXT,
  imagekit_file_path TEXT,
  mime_type TEXT,
  file_size BIGINT,
  is_shared_with_client BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_architect_documents_booking
  ON public.architect_project_documents (booking_id, is_archived);

CREATE INDEX IF NOT EXISTS idx_architect_documents_provider
  ON public.architect_project_documents (provider_id, is_archived);

CREATE INDEX IF NOT EXISTS idx_architect_documents_customer
  ON public.architect_project_documents (customer_user_id, is_shared_with_client);

REVOKE ALL ON TABLE public.architect_project_documents FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.architect_project_documents TO service_role;
GRANT SELECT ON TABLE public.architect_project_documents TO authenticated;
ALTER TABLE public.architect_project_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "architect_documents_service_role_all" ON public.architect_project_documents;
CREATE POLICY "architect_documents_service_role_all"
  ON public.architect_project_documents FOR ALL TO service_role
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

    -- Portfolio: Public sees ONLY published & unarchived items from approved/active providers
    DROP POLICY IF EXISTS "architect_portfolio_public_select" ON public.architect_portfolio_items;
    EXECUTE format(
      'CREATE POLICY "architect_portfolio_public_select" ON public.architect_portfolio_items FOR SELECT TO anon, authenticated USING (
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

    -- Portfolio: Owner sees all own items (both published & private drafts)
    DROP POLICY IF EXISTS "architect_portfolio_owner_select" ON public.architect_portfolio_items;
    CREATE POLICY "architect_portfolio_owner_select"
      ON public.architect_portfolio_items FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );

    -- Consultations: Participant-only SELECT
    DROP POLICY IF EXISTS "architect_consultations_participant_select" ON public.architect_consultations;
    CREATE POLICY "architect_consultations_participant_select"
      ON public.architect_consultations FOR SELECT TO authenticated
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

    -- Proposals: Owner sees all; client sees ONLY non-draft proposals for own enquiries
    DROP POLICY IF EXISTS "architect_proposals_participant_select" ON public.architect_proposals;
    CREATE POLICY "architect_proposals_participant_select"
      ON public.architect_proposals FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND (
          (customer_user_id = auth.uid() AND status <> 'draft')
          OR EXISTS (
            SELECT 1 FROM public.service_providers sp
            WHERE sp.id::text = provider_id::text
              AND sp.user_id = auth.uid()
          )
        )
      );

    -- Messages: Participant-only SELECT
    DROP POLICY IF EXISTS "architect_enquiry_messages_participant_select" ON public.architect_enquiry_messages;
    CREATE POLICY "architect_enquiry_messages_participant_select"
      ON public.architect_enquiry_messages FOR SELECT TO authenticated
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

    -- Milestones: Participant-only SELECT
    DROP POLICY IF EXISTS "architect_milestones_participant_select" ON public.architect_project_milestones;
    CREATE POLICY "architect_milestones_participant_select"
      ON public.architect_project_milestones FOR SELECT TO authenticated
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

    -- Documents: Strictly participant-only SELECT (shared docs for client, all own docs for architect)
    DROP POLICY IF EXISTS "architect_documents_participant_select" ON public.architect_project_documents;
    CREATE POLICY "architect_documents_participant_select"
      ON public.architect_project_documents FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND (
          (customer_user_id = auth.uid() AND is_shared_with_client = TRUE AND COALESCE(is_archived, FALSE) = FALSE)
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
