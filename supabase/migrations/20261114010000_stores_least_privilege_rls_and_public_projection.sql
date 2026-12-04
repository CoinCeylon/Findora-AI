-- =========================================================================
-- Findora AI: Least-Privilege Access, Role Grants & Public Projection for public.stores
-- Migration: 20261114010000_stores_least_privilege_rls_and_public_projection.sql
--
-- Purpose:
--   1. Guarantee server-side `service_role` has required table/schema grants
--      to resolve `42501 permission denied for table public.stores`.
--   2. Restrict direct `anon` and non-owner `authenticated` reads on `public.stores`
--      so private fields (owner_user_id, contact_email, contact_phone, tax_id,
--      rejection_reason, reviewed_by, reviewed_at) and pending/suspended/rejected/
--      unpublished stores are never exposed to unprivileged callers.
--   3. Provide a minimum-column public projection view (`public.public_approved_stores`)
--      for approved, active, publicly listed stores only.
--   4. Remove overly broad default privileges and write grants on audit tables
--      from earlier migrations. Strictly additive and non-destructive.
-- =========================================================================

BEGIN;

-- 1. Schema usage & full server-side service_role privileges
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON ROUTINES TO service_role;

-- Stop automatically granting SELECT on every future table to anon/authenticated
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE SELECT ON TABLES FROM anon, authenticated;

-- 2. Harden audit/admin job tables if present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'audit_logs'
  ) THEN
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'store_deletion_jobs'
  ) THEN
    REVOKE ALL ON TABLE public.store_deletion_jobs FROM PUBLIC, anon;
  END IF;
END $$;

-- 3. Add active/published visibility flags cleanly on public.stores (non-destructive)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'stores'
  ) THEN
    ALTER TABLE public.stores
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;

    ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

    -- Remove broad/permissive policies that allow anon/authenticated to select all columns
    DROP POLICY IF EXISTS "stores_public_approved" ON public.stores;
    DROP POLICY IF EXISTS "stores_select_approved" ON public.stores;
    DROP POLICY IF EXISTS "Anyone can view approved stores" ON public.stores;
    DROP POLICY IF EXISTS "Admins can manage all stores" ON public.stores;
    DROP POLICY IF EXISTS "stores_owner_read" ON public.stores;
    DROP POLICY IF EXISTS "stores_service_role_all" ON public.stores;

    -- Revoke broad table-level access from PUBLIC, anon, and authenticated
    REVOKE ALL ON TABLE public.stores FROM PUBLIC, anon, authenticated;

    -- Server service_role gets full access
    GRANT ALL PRIVILEGES ON TABLE public.stores TO service_role;
    CREATE POLICY "stores_service_role_all" ON public.stores
      FOR ALL TO service_role
      USING (true)
      WITH CHECK (true);

    -- Store owners can read ONLY their own row (server handles writes via service_role)
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'owner_user_id'
    ) THEN
      GRANT SELECT (
        id, owner_user_id, name, slug, description,
        contact_email, contact_phone, tax_id,
        native_currency, currency, status, is_active, is_published,
        physical_address, address, city, district, province, postal_code,
        country, country_code, formatted_address, place_id, location_id,
        opening_hours, latitude, longitude, geo_lat, geo_lng,
        service_radius_km, base_delivery_fee, min_order, free_delivery_threshold,
        pickup_enabled, rejection_reason, created_at, updated_at
      ) ON public.stores TO authenticated;

      CREATE POLICY "stores_owner_read" ON public.stores
        FOR SELECT TO authenticated
        USING (owner_user_id = auth.uid());
    ELSIF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'owner_id'
    ) THEN
      GRANT SELECT (
        id, owner_id, name, slug, description,
        contact_email, contact_phone,
        status, is_active, is_published,
        physical_address, formatted_address, city,
        latitude, longitude, rejection_reason, created_at, updated_at
      ) ON public.stores TO authenticated;

      CREATE POLICY "stores_owner_read" ON public.stores
        FOR SELECT TO authenticated
        USING (owner_id = auth.uid());
    END IF;
  END IF;
END $$;

-- 4. Public minimum-column projection view for approved, active, publicly listed stores
-- Strictly omits owner_user_id, contact_email, contact_phone, tax_id,
-- rejection_reason, reviewed_by, and reviewed_at.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'stores'
  ) THEN
    CREATE OR REPLACE VIEW public.public_approved_stores AS
    SELECT
      id,
      name,
      slug,
      description,
      native_currency,
      currency,
      status,
      is_active,
      is_published,
      physical_address,
      address,
      city,
      district,
      province,
      postal_code,
      country,
      country_code,
      formatted_address,
      place_id,
      location_id,
      opening_hours,
      latitude,
      longitude,
      geo_lat,
      geo_lng,
      service_radius_km,
      base_delivery_fee,
      min_order,
      free_delivery_threshold,
      pickup_enabled,
      created_at,
      updated_at
    FROM public.stores
    WHERE status = 'approved'
      AND COALESCE(is_active, true) = true
      AND COALESCE(is_published, true) = true;

    REVOKE ALL ON public.public_approved_stores FROM PUBLIC;
    GRANT SELECT ON public.public_approved_stores TO anon, authenticated, service_role;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
