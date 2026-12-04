-- =========================================================================
-- Findora AI: Self-Service Permanent Account Deletion, Anonymization &
-- Durable Cleanup Jobs Migration
-- Migration: 20261202000000_self_service_account_deletion.sql
--
-- Scope & Security Guarantees (Idempotent, Additive, Least-Privilege):
--   1. Creates `public.account_deletion_jobs` restricted strictly to
--      `service_role` for durable, retry-safe cleanup across Supabase and
--      ImageKit.
--   2. Adds snapshot columns on preserved financial/shared transaction
--      records (`orders`, `pos_orders`, `service_bookings`,
--      `mechanic_repair_bills`) so deleted providers/stores do not break
--      customer order history or accounting ledgers.
--   3. Relaxes `ON DELETE RESTRICT` / `NOT NULL` FKs on shared transaction
--      tables (`orders`, `pos_orders`, `service_bookings`, `ride_bookings`,
--      `stores`, `service_providers`) to `ON DELETE SET NULL` so shared
--      financial, booking, ride, and audit records can be preserved and
--      anonymized cleanly without breaking `auth.users` deletion.
--   4. Provides `public.complete_account_deletion_job` (`service_role`
--      only) to scrub user/asset identifiers after verified completion.
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

GRANT USAGE ON SCHEMA public TO service_role;

-- -------------------------------------------------------------------------
-- 1. Durable Account Deletion & Asset Cleanup Jobs (Server-Only)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.account_deletion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id_hash TEXT NOT NULL,
  subject_user_id UUID,
  account_type TEXT NOT NULL DEFAULT 'customer',
  status TEXT NOT NULL DEFAULT 'queued',
  imagekit_file_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  pending_imagekit_cleanup JSONB NOT NULL DEFAULT '[]'::jsonb,
  imagekit_deleted_count INTEGER NOT NULL DEFAULT 0,
  imagekit_failed_count INTEGER NOT NULL DEFAULT 0,
  retained_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  deletion_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  completed_at TIMESTAMPTZ,
  CONSTRAINT account_deletion_jobs_status_check CHECK (
    status IN (
      'queued',
      'checking_eligibility',
      'anonymizing_and_deleting_db',
      'deleting_imagekit_assets',
      'deleting_auth_user',
      'cleanup_failed',
      'completed',
      'failed'
    )
  ),
  CONSTRAINT account_deletion_jobs_asset_ids_array CHECK (jsonb_typeof(imagekit_file_ids) = 'array'),
  CONSTRAINT account_deletion_jobs_pending_array CHECK (jsonb_typeof(pending_imagekit_cleanup) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_account_deletion_jobs_status_updated
  ON public.account_deletion_jobs (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_account_deletion_jobs_subject_user
  ON public.account_deletion_jobs (subject_user_id, created_at DESC)
  WHERE subject_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_account_deletion_jobs_user_hash
  ON public.account_deletion_jobs (user_id_hash, created_at DESC);

ALTER TABLE public.account_deletion_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.account_deletion_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.account_deletion_jobs TO service_role;

DROP POLICY IF EXISTS "account_deletion_jobs_service_role_all" ON public.account_deletion_jobs;
CREATE POLICY "account_deletion_jobs_service_role_all"
  ON public.account_deletion_jobs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- -------------------------------------------------------------------------
-- 2. Snapshot Columns & Safe FK Detachment on Preserved Shared Records
-- -------------------------------------------------------------------------
DO $$
DECLARE
  fk_rec RECORD;
BEGIN
  -- 2a. public.orders: preserve historical orders while allowing store/customer detachment
  IF to_regclass('public.orders') IS NOT NULL THEN
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_name_snapshot TEXT;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'store_id'
    ) THEN
      ALTER TABLE public.orders ALTER COLUMN store_id DROP NOT NULL;

      FOR fk_rec IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'public.orders'::regclass
          AND c.contype = 'f'
          AND a.attname = 'store_id'
      LOOP
        EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
      END LOOP;

      IF to_regclass('public.stores') IS NOT NULL AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'store_id' AND data_type = 'uuid'
      ) AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'id' AND data_type = 'uuid'
      ) THEN
        ALTER TABLE public.orders
          ADD CONSTRAINT orders_store_id_fkey
          FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE SET NULL;
      END IF;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'user_id'
    ) THEN
      ALTER TABLE public.orders ALTER COLUMN user_id DROP NOT NULL;
      FOR fk_rec IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'public.orders'::regclass
          AND c.contype = 'f'
          AND a.attname = 'user_id'
      LOOP
        EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
      END LOOP;
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'user_id' AND data_type = 'uuid'
      ) THEN
        ALTER TABLE public.orders
          ADD CONSTRAINT orders_user_id_fkey
          FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
      END IF;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'customer_user_id'
    ) THEN
      ALTER TABLE public.orders ALTER COLUMN customer_user_id DROP NOT NULL;
      FOR fk_rec IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'public.orders'::regclass
          AND c.contype = 'f'
          AND a.attname = 'customer_user_id'
      LOOP
        EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
      END LOOP;
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'customer_user_id' AND data_type = 'uuid'
      ) THEN
        ALTER TABLE public.orders
          ADD CONSTRAINT orders_customer_user_id_fkey
          FOREIGN KEY (customer_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
      END IF;
    END IF;
  END IF;

  -- 2b. public.pos_orders: preserve anonymized POS ledger rows if store is deleted
  IF to_regclass('public.pos_orders') IS NOT NULL THEN
    ALTER TABLE public.pos_orders ADD COLUMN IF NOT EXISTS store_name_snapshot TEXT;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'pos_orders' AND column_name = 'store_id'
    ) THEN
      ALTER TABLE public.pos_orders ALTER COLUMN store_id DROP NOT NULL;
      FOR fk_rec IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'public.pos_orders'::regclass
          AND c.contype = 'f'
          AND a.attname = 'store_id'
      LOOP
        EXECUTE format('ALTER TABLE public.pos_orders DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
      END LOOP;

      IF to_regclass('public.stores') IS NOT NULL AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'pos_orders' AND column_name = 'store_id' AND data_type = 'uuid'
      ) AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'id' AND data_type = 'uuid'
      ) THEN
        ALTER TABLE public.pos_orders
          ADD CONSTRAINT pos_orders_store_id_fkey
          FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE SET NULL;
      END IF;
    END IF;
  END IF;

  -- 2c. public.service_bookings: preserve anonymized historical bookings when listing/provider/customer is deleted
  IF to_regclass('public.service_bookings') IS NOT NULL THEN
    ALTER TABLE public.service_bookings
      ADD COLUMN IF NOT EXISTS service_title_snapshot TEXT,
      ADD COLUMN IF NOT EXISTS provider_name_snapshot TEXT;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_bookings' AND column_name = 'listing_id'
    ) THEN
      ALTER TABLE public.service_bookings ALTER COLUMN listing_id DROP NOT NULL;
      FOR fk_rec IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'public.service_bookings'::regclass
          AND c.contype = 'f'
          AND a.attname = 'listing_id'
      LOOP
        EXECUTE format('ALTER TABLE public.service_bookings DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
      END LOOP;

      IF to_regclass('public.service_listings') IS NOT NULL AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'service_bookings' AND column_name = 'listing_id' AND data_type = 'uuid'
      ) AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'service_listings' AND column_name = 'id' AND data_type = 'uuid'
      ) THEN
        ALTER TABLE public.service_bookings
          ADD CONSTRAINT service_bookings_listing_id_fkey
          FOREIGN KEY (listing_id) REFERENCES public.service_listings(id) ON DELETE SET NULL;
      END IF;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_bookings' AND column_name = 'provider_id'
    ) THEN
      ALTER TABLE public.service_bookings ALTER COLUMN provider_id DROP NOT NULL;
      FOR fk_rec IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'public.service_bookings'::regclass
          AND c.contype = 'f'
          AND a.attname = 'provider_id'
      LOOP
        EXECUTE format('ALTER TABLE public.service_bookings DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
      END LOOP;

      IF to_regclass('public.service_providers') IS NOT NULL AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'service_bookings' AND column_name = 'provider_id' AND data_type = 'uuid'
      ) AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'id' AND data_type = 'uuid'
      ) THEN
        ALTER TABLE public.service_bookings
          ADD CONSTRAINT service_bookings_provider_id_fkey
          FOREIGN KEY (provider_id) REFERENCES public.service_providers(id) ON DELETE SET NULL;
      END IF;
    END IF;
  END IF;

  -- 2d. public.ride_bookings: preserve driver's historical trip/fare ledger when customer deletes account
  IF to_regclass('public.ride_bookings') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'ride_bookings' AND column_name = 'customer_id'
    ) THEN
      ALTER TABLE public.ride_bookings ALTER COLUMN customer_id DROP NOT NULL;
      FOR fk_rec IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'public.ride_bookings'::regclass
          AND c.contype = 'f'
          AND a.attname = 'customer_id'
      LOOP
        EXECUTE format('ALTER TABLE public.ride_bookings DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
      END LOOP;
      ALTER TABLE public.ride_bookings
        ADD CONSTRAINT ride_bookings_customer_id_fkey
        FOREIGN KEY (customer_id) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
  END IF;

  -- 2e. public.mechanic_repair_bills: snapshot provider name for anonymized retained bills
  IF to_regclass('public.mechanic_repair_bills') IS NOT NULL THEN
    ALTER TABLE public.mechanic_repair_bills ADD COLUMN IF NOT EXISTS provider_name_snapshot TEXT;
  END IF;

  -- 2f. public.stores / public.service_providers: relax ON DELETE RESTRICT on owner/user FKs
  IF to_regclass('public.stores') IS NOT NULL AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'owner_user_id'
  ) THEN
    ALTER TABLE public.stores ALTER COLUMN owner_user_id DROP NOT NULL;
    FOR fk_rec IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
      WHERE c.conrelid = 'public.stores'::regclass
        AND c.contype = 'f'
        AND a.attname = 'owner_user_id'
    LOOP
      EXECUTE format('ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
    END LOOP;
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_owner_user_id_fkey
      FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;

  IF to_regclass('public.service_providers') IS NOT NULL AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'service_providers' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE public.service_providers ALTER COLUMN user_id DROP NOT NULL;
    FOR fk_rec IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
      WHERE c.conrelid = 'public.service_providers'::regclass
        AND c.contype = 'f'
        AND a.attname = 'user_id'
    LOOP
      EXECUTE format('ALTER TABLE public.service_providers DROP CONSTRAINT IF EXISTS %I;', fk_rec.conname);
    END LOOP;
    ALTER TABLE public.service_providers
      ADD CONSTRAINT service_providers_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 3. Server-Only Completion Scrub Function for account_deletion_jobs
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_account_deletion_job(
  p_job_id UUID,
  p_retained_categories JSONB DEFAULT '[]'::jsonb,
  p_deletion_counts JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Server-only account deletion completion is required.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.account_deletion_jobs
  SET status = 'completed',
      subject_user_id = NULL,
      imagekit_file_ids = '[]'::jsonb,
      pending_imagekit_cleanup = '[]'::jsonb,
      retained_categories = COALESCE(p_retained_categories, '[]'::jsonb),
      deletion_counts = COALESCE(p_deletion_counts, '{}'::jsonb),
      last_error = NULL,
      completed_at = timezone('utc'::text, now()),
      updated_at = timezone('utc'::text, now())
  WHERE id = p_job_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account deletion job was not found.' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_account_deletion_job(UUID, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_account_deletion_job(UUID, JSONB, JSONB) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
