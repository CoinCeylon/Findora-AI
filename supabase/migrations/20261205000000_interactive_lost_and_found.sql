-- =============================================================================
-- Findora AI: Interactive Lost & Found Super-Module
-- Tables: lost_found_items, lost_found_claims, lost_found_tags
-- Security: Strict Row-Level Security (RLS) + Column-Level Privilege Hardening
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. lost_found_items
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lost_found_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('lost', 'found')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'verifying', 'recovered', 'closed')),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2 AND char_length(title) <= 180),
  category text NOT NULL CHECK (category IN (
    'Electronics',
    'Documents/ID',
    'Wallet/Bags',
    'Keys',
    'Pets',
    'Jewelry',
    'Transit/Vehicle',
    'Other'
  )),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2500),
  images text[] NOT NULL DEFAULT '{}'::text[],
  ai_visual_tags text[] NOT NULL DEFAULT '{}'::text[],
  ai_embedding_summary text NOT NULL DEFAULT '' CHECK (char_length(ai_embedding_summary) <= 2000),
  district text NOT NULL DEFAULT '' CHECK (char_length(district) <= 100),
  city text NOT NULL DEFAULT '' CHECK (char_length(city) <= 120),
  latitude double precision CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude double precision CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  radius_meters integer NOT NULL DEFAULT 1000 CHECK (radius_meters >= 50 AND radius_meters <= 50000),
  route_polyline jsonb NOT NULL DEFAULT '[]'::jsonb,
  incident_time timestamptz NOT NULL DEFAULT now(),
  reward_lkr numeric(12, 2) NOT NULL DEFAULT 0 CHECK (reward_lkr >= 0 AND reward_lkr <= 50000000),
  is_urgent boolean NOT NULL DEFAULT false,
  secret_question text CHECK (secret_question IS NULL OR char_length(secret_question) <= 400),
  secret_answer_hash text,
  secret_answer_encrypted text,
  blur_sensitive_preview boolean NOT NULL DEFAULT true,
  contact_handle text CHECK (contact_handle IS NULL OR char_length(contact_handle) <= 240),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lost_found_items_type_status
  ON public.lost_found_items (type, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lost_found_items_district_city
  ON public.lost_found_items (district, city)
  WHERE status IN ('open', 'matched', 'verifying');

CREATE INDEX IF NOT EXISTS idx_lost_found_items_reporter
  ON public.lost_found_items (reporter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lost_found_items_coords
  ON public.lost_found_items (latitude, longitude)
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_lost_found_items_visual_tags_gin
  ON public.lost_found_items USING GIN (ai_visual_tags);

-- -----------------------------------------------------------------------------
-- 2. lost_found_claims
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lost_found_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.lost_found_items(id) ON DELETE CASCADE,
  claimant_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submitted_answer text NOT NULL CHECK (char_length(trim(submitted_answer)) >= 1 AND char_length(submitted_answer) <= 1000),
  verification_score integer NOT NULL DEFAULT 0 CHECK (verification_score >= 0 AND verification_score <= 100),
  verification_notes text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected', 'handed_over')),
  handover_tx_hash text CHECK (handover_tx_hash IS NULL OR char_length(handover_tx_hash) <= 160),
  hero_xp_awarded integer NOT NULL DEFAULT 0 CHECK (hero_xp_awarded >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lost_found_claims_item
  ON public.lost_found_claims (item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lost_found_claims_claimant
  ON public.lost_found_claims (claimant_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. lost_found_tags (Smart QR Protect Tags)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lost_found_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tag_code text NOT NULL UNIQUE CHECK (char_length(tag_code) >= 6 AND char_length(tag_code) <= 40),
  item_label text NOT NULL CHECK (char_length(trim(item_label)) >= 1 AND char_length(item_label) <= 140),
  emergency_note text NOT NULL DEFAULT '' CHECK (char_length(emergency_note) <= 500),
  is_active boolean NOT NULL DEFAULT true,
  last_scanned_lat double precision CHECK (last_scanned_lat IS NULL OR (last_scanned_lat >= -90 AND last_scanned_lat <= 90)),
  last_scanned_lng double precision CHECK (last_scanned_lng IS NULL OR (last_scanned_lng >= -180 AND last_scanned_lng <= 180)),
  last_scanned_at timestamptz,
  last_scanner_note text CHECK (last_scanner_note IS NULL OR char_length(last_scanner_note) <= 500),
  scan_count integer NOT NULL DEFAULT 0 CHECK (scan_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lost_found_tags_owner
  ON public.lost_found_tags (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lost_found_tags_code
  ON public.lost_found_tags (tag_code)
  WHERE is_active = true;

-- -----------------------------------------------------------------------------
-- Updated_at trigger helper
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_lost_found_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lost_found_items_updated_at ON public.lost_found_items;
CREATE TRIGGER trg_lost_found_items_updated_at
  BEFORE UPDATE ON public.lost_found_items
  FOR EACH ROW EXECUTE FUNCTION public.set_lost_found_updated_at();

DROP TRIGGER IF EXISTS trg_lost_found_claims_updated_at ON public.lost_found_claims;
CREATE TRIGGER trg_lost_found_claims_updated_at
  BEFORE UPDATE ON public.lost_found_claims
  FOR EACH ROW EXECUTE FUNCTION public.set_lost_found_updated_at();

DROP TRIGGER IF EXISTS trg_lost_found_tags_updated_at ON public.lost_found_tags;
CREATE TRIGGER trg_lost_found_tags_updated_at
  BEFORE UPDATE ON public.lost_found_tags
  FOR EACH ROW EXECUTE FUNCTION public.set_lost_found_updated_at();

-- -----------------------------------------------------------------------------
-- Strict Row-Level Security (RLS) & Column Privileges
-- -----------------------------------------------------------------------------
ALTER TABLE public.lost_found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_found_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_found_tags ENABLE ROW LEVEL SECURITY;

-- Revoke broad table reads on sensitive columns for anon & authenticated
REVOKE ALL ON TABLE public.lost_found_items FROM anon, authenticated;
REVOKE ALL ON TABLE public.lost_found_claims FROM anon, authenticated;
REVOKE ALL ON TABLE public.lost_found_tags FROM anon, authenticated;

-- Grant explicit public-safe columns ONLY on lost_found_items (never secret_answer_hash, secret_answer_encrypted, contact_handle)
GRANT SELECT (
  id,
  reporter_id,
  type,
  status,
  title,
  category,
  description,
  images,
  ai_visual_tags,
  ai_embedding_summary,
  district,
  city,
  latitude,
  longitude,
  radius_meters,
  route_polyline,
  incident_time,
  reward_lkr,
  is_urgent,
  secret_question,
  blur_sensitive_preview,
  created_at,
  updated_at
) ON public.lost_found_items TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON public.lost_found_items TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.lost_found_claims TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lost_found_tags TO authenticated;

-- Full server-side backend privileges for service_role
GRANT ALL ON TABLE public.lost_found_items TO service_role;
GRANT ALL ON TABLE public.lost_found_claims TO service_role;
GRANT ALL ON TABLE public.lost_found_tags TO service_role;

-- Policies for lost_found_items
DROP POLICY IF EXISTS "lost_found_items_public_read" ON public.lost_found_items;
CREATE POLICY "lost_found_items_public_read"
  ON public.lost_found_items
  FOR SELECT
  TO anon, authenticated
  USING (status IN ('open', 'matched', 'verifying', 'recovered') OR auth.uid() = reporter_id);

DROP POLICY IF EXISTS "lost_found_items_owner_insert" ON public.lost_found_items;
CREATE POLICY "lost_found_items_owner_insert"
  ON public.lost_found_items
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "lost_found_items_owner_update" ON public.lost_found_items;
CREATE POLICY "lost_found_items_owner_update"
  ON public.lost_found_items
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = reporter_id)
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "lost_found_items_owner_delete" ON public.lost_found_items;
CREATE POLICY "lost_found_items_owner_delete"
  ON public.lost_found_items
  FOR DELETE
  TO authenticated
  USING (auth.uid() = reporter_id);

-- Policies for lost_found_claims (visible ONLY to claimant or the item's reporter)
DROP POLICY IF EXISTS "lost_found_claims_participant_read" ON public.lost_found_claims;
CREATE POLICY "lost_found_claims_participant_read"
  ON public.lost_found_claims
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = claimant_id
    OR EXISTS (
      SELECT 1 FROM public.lost_found_items i
      WHERE i.id = lost_found_claims.item_id
        AND i.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "lost_found_claims_claimant_insert" ON public.lost_found_claims;
CREATE POLICY "lost_found_claims_claimant_insert"
  ON public.lost_found_claims
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = claimant_id
    AND NOT EXISTS (
      SELECT 1 FROM public.lost_found_items i
      WHERE i.id = lost_found_claims.item_id
        AND i.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "lost_found_claims_participant_update" ON public.lost_found_claims;
CREATE POLICY "lost_found_claims_participant_update"
  ON public.lost_found_claims
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = claimant_id
    OR EXISTS (
      SELECT 1 FROM public.lost_found_items i
      WHERE i.id = lost_found_claims.item_id
        AND i.reporter_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = claimant_id
    OR EXISTS (
      SELECT 1 FROM public.lost_found_items i
      WHERE i.id = lost_found_claims.item_id
        AND i.reporter_id = auth.uid()
    )
  );

-- Policies for lost_found_tags (private to tag owner; public scans go strictly through backend /api/lost-found/qr-scan/:tagCode)
DROP POLICY IF EXISTS "lost_found_tags_owner_all" ON public.lost_found_tags;
CREATE POLICY "lost_found_tags_owner_all"
  ON public.lost_found_tags
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);
