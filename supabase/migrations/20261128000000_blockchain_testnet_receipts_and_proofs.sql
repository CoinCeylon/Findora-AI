-- =========================================================================
-- Findora AI: Isolated Cardano & Midnight Testnet Prototype Tables
-- Migration: 20261128000000_blockchain_testnet_receipts_and_proofs.sql
--
-- Scope & Security Guarantees (Least-Privilege, Idempotent, Additive):
--   1. Creates two completely independent supplementary tables:
--        - public.cardano_testnet_receipts (Preprod / Preview ONLY)
--        - public.midnight_testnet_proofs  (Testnet / Devnet ONLY)
--   2. Enforces TESTNET-ONLY CHECK constraints at the database layer
--      (mainnet values are physically rejected by PostgreSQL).
--   3. Enforces unique idempotency constraints and explicit lifecycle
--      states ('not_started', 'pending', 'confirmed', 'failed').
--   4. Stores ONLY minimal blockchain references and non-PII SHA-256
--      commitments — zero customer/merchant PII, secrets, or wallet keys.
--   5. Keeps primary marketplace data (orders, inventory, prices, profiles,
--      stores, service_providers, approvals) strictly untouched in Supabase.
--   6. Grants narrow table privileges strictly to `service_role` and enables
--      RLS with Master Admin read-only SELECT access. Zero anon/public grants.
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role;

-- -------------------------------------------------------------------------
-- 1. CARDANO TESTNET TRANSACTION RECEIPTS (PREPROD / PREVIEW ONLY)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cardano_testnet_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  network text NOT NULL CHECK (network IN ('preprod', 'preview')),
  action_type text NOT NULL CHECK (action_type IN ('order_receipt', 'product_provenance')),
  record_id text NOT NULL,
  commitment_hash text NOT NULL CHECK (commitment_hash ~ '^[a-f0-9]{64}$'),
  metadata_label integer NOT NULL DEFAULT 674 CHECK (metadata_label > 0),
  tx_hash text CHECK (tx_hash IS NULL OR tx_hash ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'pending', 'confirmed', 'failed')),
  confirmations integer NOT NULL DEFAULT 0 CHECK (confirmations >= 0),
  required_confirmations integer NOT NULL DEFAULT 2 CHECK (required_confirmations >= 1),
  block_height bigint,
  block_hash text,
  slot_no bigint,
  explorer_url text,
  provider_name text CHECK (provider_name IS NULL OR provider_name IN ('blockfrost', 'koios')),
  error_message text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cardano_testnet_receipts_record_unique UNIQUE (network, action_type, record_id)
);

CREATE INDEX IF NOT EXISTS idx_cardano_testnet_receipts_status
  ON public.cardano_testnet_receipts (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cardano_testnet_receipts_record
  ON public.cardano_testnet_receipts (action_type, record_id);

-- -------------------------------------------------------------------------
-- 2. MIDNIGHT TESTNET PRIVACY-PRESERVING PROVIDER PROOFS (TESTNET ONLY)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.midnight_testnet_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  network text NOT NULL CHECK (network IN ('testnet', 'devnet')),
  subject_type text NOT NULL CHECK (subject_type IN ('store', 'service_provider')),
  subject_id text NOT NULL,
  predicate_name text NOT NULL CHECK (predicate_name IN ('approved_partner_eligibility', 'approved_store_ownership')),
  commitment_hash text NOT NULL CHECK (commitment_hash ~ '^[a-f0-9]{64}$'),
  nullifier_hash text CHECK (nullifier_hash IS NULL OR nullifier_hash ~ '^[a-f0-9]{64}$'),
  proof_reference text,
  tx_hash text CHECK (tx_hash IS NULL OR tx_hash ~ '^[a-f0-9]{64}$'),
  contract_address text,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'pending', 'confirmed', 'failed')),
  verifier_endpoint text,
  error_message text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT midnight_testnet_proofs_subject_unique UNIQUE (network, subject_type, subject_id, predicate_name)
);

CREATE INDEX IF NOT EXISTS idx_midnight_testnet_proofs_status
  ON public.midnight_testnet_proofs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_midnight_testnet_proofs_subject
  ON public.midnight_testnet_proofs (subject_type, subject_id);

-- -------------------------------------------------------------------------
-- 3. LEAST-PRIVILEGE GRANTS & ROW LEVEL SECURITY
-- -------------------------------------------------------------------------
REVOKE ALL ON TABLE public.cardano_testnet_receipts FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.midnight_testnet_proofs FROM anon, authenticated, PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cardano_testnet_receipts TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.midnight_testnet_proofs TO service_role;

GRANT SELECT ON TABLE public.cardano_testnet_receipts TO authenticated;
GRANT SELECT ON TABLE public.midnight_testnet_proofs TO authenticated;

ALTER TABLE public.cardano_testnet_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.midnight_testnet_proofs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cardano_testnet_receipts_service_role_all" ON public.cardano_testnet_receipts;
CREATE POLICY "cardano_testnet_receipts_service_role_all"
  ON public.cardano_testnet_receipts
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "cardano_testnet_receipts_master_admin_select" ON public.cardano_testnet_receipts;
CREATE POLICY "cardano_testnet_receipts_master_admin_select"
  ON public.cardano_testnet_receipts
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND lower(COALESCE(auth.jwt()->>'email', '')) = 'ffahamra@gmail.com'
  );

DROP POLICY IF EXISTS "midnight_testnet_proofs_service_role_all" ON public.midnight_testnet_proofs;
CREATE POLICY "midnight_testnet_proofs_service_role_all"
  ON public.midnight_testnet_proofs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "midnight_testnet_proofs_master_admin_select" ON public.midnight_testnet_proofs;
CREATE POLICY "midnight_testnet_proofs_master_admin_select"
  ON public.midnight_testnet_proofs
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND lower(COALESCE(auth.jwt()->>'email', '')) = 'ffahamra@gmail.com'
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
