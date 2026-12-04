-- =========================================================================
-- Findora AI: Motor Mechanic & Vehicle Repair Dashboard, POS Billing,
-- Parts Inventory & Business Expense Ledger Migration
-- Migration: 20261201000000_mechanic_dashboard_pos_expenses.sql
--
-- Scope & Security Guarantees (Idempotent, Additive, Least-Privilege):
--   1. Extends `provider_mechanic_details`, `service_listings`, and
--      `service_bookings` additively without altering existing rows.
--   2. Creates normalized mechanic-only tables:
--        - `public.mechanic_parts`
--        - `public.mechanic_repair_bills`
--        - `public.mechanic_repair_bill_items`
--        - `public.mechanic_expenses`
--   3. Enforces strict positive/non-negative CHECK constraints, provider
--      ownership links, and `(provider_id, idempotency_key)` bill uniqueness.
--   4. Revokes direct client write privileges (`INSERT`, `UPDATE`, `DELETE`,
--      `TRUNCATE`) from `anon`, `PUBLIC`, and `authenticated`; grants
--      server-side `service_role` access with explicit RLS policies and
--      owner-only authenticated `SELECT` policies.
--   5. Reloads PostgREST schema cache (`NOTIFY pgrst, 'reload schema'`).
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- -------------------------------------------------------------------------
-- 1. Extend provider_mechanic_details additively
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.provider_mechanic_details (
  provider_id TEXT PRIMARY KEY,
  vehicle_specialties TEXT,
  workshop_bays INTEGER DEFAULT 1,
  mobile_roadside_assistance BOOLEAN DEFAULT FALSE,
  diagnostics_supported BOOLEAN DEFAULT FALSE,
  towing_available BOOLEAN DEFAULT FALSE,
  emergency_surcharge NUMERIC(10,2),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.provider_mechanic_details
  ADD COLUMN IF NOT EXISTS native_currency TEXT DEFAULT 'LKR',
  ADD COLUMN IF NOT EXISTS labor_hourly_rate NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS tax_percent NUMERIC(5,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS warranty_policy TEXT,
  ADD COLUMN IF NOT EXISTS accepted_vehicle_types TEXT[] DEFAULT ARRAY['car', 'motorcycle', 'three_wheeler', 'suv', 'van']::TEXT[],
  ADD COLUMN IF NOT EXISTS payment_methods TEXT[] DEFAULT ARRAY['cash', 'card', 'qr', 'bank_transfer']::TEXT[],
  ADD COLUMN IF NOT EXISTS working_hours TEXT,
  ADD COLUMN IF NOT EXISTS weekly_schedule JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS whatsapp_number TEXT,
  ADD COLUMN IF NOT EXISTS contact_preference TEXT DEFAULT 'phone_and_app',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

-- -------------------------------------------------------------------------
-- 2. Extend service_listings & service_bookings additively for mechanic workflows
-- -------------------------------------------------------------------------
DO $$
DECLARE
  con_rec RECORD;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings
      ADD COLUMN IF NOT EXISTS vehicle_types TEXT[] DEFAULT ARRAY[]::TEXT[],
      ADD COLUMN IF NOT EXISTS repair_category TEXT,
      ADD COLUMN IF NOT EXISTS parts_materials_note TEXT,
      ADD COLUMN IF NOT EXISTS booking_requirements TEXT,
      ADD COLUMN IF NOT EXISTS suitable_for TEXT,
      ADD COLUMN IF NOT EXISTS preparation_notes TEXT,
      ADD COLUMN IF NOT EXISTS pricing_notes TEXT,
      ADD COLUMN IF NOT EXISTS estimated_duration_minutes INTEGER,
      ADD COLUMN IF NOT EXISTS estimated_duration_text TEXT,
      ADD COLUMN IF NOT EXISTS is_available BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS publication_status TEXT,
      ADD COLUMN IF NOT EXISTS imagekit_file_id TEXT,
      ADD COLUMN IF NOT EXISTS imagekit_file_path TEXT;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_bookings'
  ) THEN
    FOR con_rec IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.service_bookings'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ~* '\mstatus\M'
    LOOP
      EXECUTE format('ALTER TABLE public.service_bookings DROP CONSTRAINT IF EXISTS %I;', con_rec.conname);
    END LOOP;

    ALTER TABLE public.service_bookings
      ADD CONSTRAINT service_bookings_status_check
      CHECK (
        status IN (
          'pending',
          'requested',
          'quoted',
          'accepted',
          'confirmed',
          'scheduled',
          'in_progress',
          'awaiting_parts',
          'ready_for_pickup',
          'completed',
          'cancelled'
        )
      );

    ALTER TABLE public.service_bookings
      ADD COLUMN IF NOT EXISTS provider_notes TEXT,
      ADD COLUMN IF NOT EXISTS diagnostic_notes TEXT,
      ADD COLUMN IF NOT EXISTS vehicle_make TEXT,
      ADD COLUMN IF NOT EXISTS vehicle_model TEXT,
      ADD COLUMN IF NOT EXISTS vehicle_year TEXT,
      ADD COLUMN IF NOT EXISTS vehicle_plate TEXT,
      ADD COLUMN IF NOT EXISTS odometer_km INTEGER,
      ADD COLUMN IF NOT EXISTS estimated_completion TEXT,
      ADD COLUMN IF NOT EXISTS linked_bill_id UUID,
      ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb;
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 3. Mechanic Parts & Consumables Catalog
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mechanic_parts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  sku TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general_parts',
  brand TEXT,
  unit TEXT NOT NULL DEFAULT 'piece',
  unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  currency TEXT NOT NULL DEFAULT 'LKR',
  track_stock BOOLEAN NOT NULL DEFAULT FALSE,
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 3 CHECK (low_stock_threshold >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mechanic_parts_provider
  ON public.mechanic_parts (provider_id, is_archived, is_active);

-- -------------------------------------------------------------------------
-- 4. Mechanic Repair Bills (Workshop POS & Billing Register)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mechanic_repair_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  bill_number TEXT NOT NULL,
  booking_id TEXT,
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  customer_phone TEXT,
  customer_email TEXT,
  customer_consent BOOLEAN NOT NULL DEFAULT FALSE,
  vehicle_type TEXT,
  vehicle_make TEXT,
  vehicle_model TEXT,
  vehicle_year TEXT,
  vehicle_plate TEXT,
  odometer_km INTEGER CHECK (odometer_km IS NULL OR odometer_km >= 0),
  labor_total NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (labor_total >= 0),
  parts_total NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (parts_total >= 0),
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_type TEXT NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed', 'percent')),
  discount_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (tax_percent >= 0 AND tax_percent <= 100),
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  amount_received NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount_received >= 0),
  change_due NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (change_due >= 0),
  balance_due NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance_due >= 0),
  currency TEXT NOT NULL DEFAULT 'LKR',
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (
    payment_method IN ('cash', 'card', 'qr', 'bank_transfer', 'split')
  ),
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (
    payment_status IN ('paid', 'partial', 'unpaid', 'void')
  ),
  idempotency_key TEXT,
  notes TEXT,
  cashier_user_id UUID,
  billed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mechanic_repair_bills_provider_date
  ON public.mechanic_repair_bills (provider_id, billed_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mechanic_repair_bills_idempotency
  ON public.mechanic_repair_bills (provider_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mechanic_repair_bills_booking
  ON public.mechanic_repair_bills (booking_id)
  WHERE booking_id IS NOT NULL;

-- -------------------------------------------------------------------------
-- 5. Mechanic Repair Bill Line Items (Labor & Parts)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mechanic_repair_bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.mechanic_repair_bills(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL,
  line_type TEXT NOT NULL CHECK (line_type IN ('labor', 'part')),
  service_listing_id TEXT,
  part_id UUID REFERENCES public.mechanic_parts(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  unit_cost_snapshot NUMERIC(12,2) CHECK (unit_cost_snapshot IS NULL OR unit_cost_snapshot >= 0),
  line_total NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  stock_decremented BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mechanic_repair_bill_items_bill
  ON public.mechanic_repair_bill_items (bill_id);

CREATE INDEX IF NOT EXISTS idx_mechanic_repair_bill_items_provider
  ON public.mechanic_repair_bill_items (provider_id);

-- -------------------------------------------------------------------------
-- 6. Mechanic Workshop Expenses & Parts Purchase Ledger
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mechanic_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT NOT NULL CHECK (
    category IN (
      'parts_purchase',
      'consumables',
      'tools_equipment',
      'workshop_rent',
      'utilities',
      'subcontract_labor',
      'towing_transport',
      'marketing_admin',
      'other'
    )
  ),
  vendor_name TEXT,
  description TEXT NOT NULL,
  reference_no TEXT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'LKR',
  bill_id UUID REFERENCES public.mechanic_repair_bills(id) ON DELETE SET NULL,
  part_id UUID REFERENCES public.mechanic_parts(id) ON DELETE SET NULL,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mechanic_expenses_provider_date
  ON public.mechanic_expenses (provider_id, expense_date DESC);

-- -------------------------------------------------------------------------
-- 7. Least-Privilege Grants & Row Level Security
-- -------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'provider_mechanic_details',
    'mechanic_parts',
    'mechanic_repair_bills',
    'mechanic_repair_bill_items',
    'mechanic_expenses'
  ]
  LOOP
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM anon, PUBLIC, authenticated;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);

    EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_all" ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY "%s_service_role_all" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      t,
      t
    );
  END LOOP;
END $$;

GRANT SELECT ON TABLE public.provider_mechanic_details TO anon, authenticated;
GRANT SELECT ON TABLE public.mechanic_parts TO authenticated;
GRANT SELECT ON TABLE public.mechanic_repair_bills TO authenticated;
GRANT SELECT ON TABLE public.mechanic_repair_bill_items TO authenticated;
GRANT SELECT ON TABLE public.mechanic_expenses TO authenticated;

-- Public approved select on provider_mechanic_details + owner select on private mechanic tables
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

    DROP POLICY IF EXISTS "mechanic_details_public_select" ON public.provider_mechanic_details;
    EXECUTE format(
      'CREATE POLICY "mechanic_details_public_select" ON public.provider_mechanic_details FOR SELECT TO anon, authenticated USING (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND (%s)
        )
      );',
      v_prov_cond
    );

    DROP POLICY IF EXISTS "mechanic_details_owner_select" ON public.provider_mechanic_details;
    CREATE POLICY "mechanic_details_owner_select"
      ON public.provider_mechanic_details FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text AND sp.user_id = auth.uid()
        )
      );

    DROP POLICY IF EXISTS "mechanic_parts_owner_select" ON public.mechanic_parts;
    CREATE POLICY "mechanic_parts_owner_select"
      ON public.mechanic_parts FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text AND sp.user_id = auth.uid()
        )
      );

    DROP POLICY IF EXISTS "mechanic_bills_owner_select" ON public.mechanic_repair_bills;
    CREATE POLICY "mechanic_bills_owner_select"
      ON public.mechanic_repair_bills FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text AND sp.user_id = auth.uid()
        )
      );

    DROP POLICY IF EXISTS "mechanic_bill_items_owner_select" ON public.mechanic_repair_bill_items;
    CREATE POLICY "mechanic_bill_items_owner_select"
      ON public.mechanic_repair_bill_items FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text AND sp.user_id = auth.uid()
        )
      );

    DROP POLICY IF EXISTS "mechanic_expenses_owner_select" ON public.mechanic_expenses;
    CREATE POLICY "mechanic_expenses_owner_select"
      ON public.mechanic_expenses FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text AND sp.user_id = auth.uid()
        )
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
