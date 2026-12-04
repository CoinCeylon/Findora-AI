-- =========================================================================
-- Findora AI: Hospitality (Hotel / Restaurant) Dashboard, Menu & POS Schema
-- Migration: 20261117000000_hospitality_dashboard_and_pos.sql
--
-- Scope & Guarantees:
--   1. Idempotent, additive schema extensions for `provider_hospitality_details`,
--      `service_providers`, `service_listings`, `service_bookings`, `orders`,
--      and `order_items`.
--   2. Dedicated normalized `public.hospitality_menu_items` table for food,
--      beverage, and venue product listings with optional stock tracking,
--      dietary tags, prep times, and ImageKit metadata.
--   3. Least-privilege RLS & explicit grants for `service_role`, `authenticated`,
--      and `anon` (no direct client writes to catalog, menu, or order tables).
-- =========================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;

-- 1. Extend provider_hospitality_details with operational & billing fields
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'provider_hospitality_details'
  ) THEN
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS catering_available BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS room_service_available BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS event_dining_available BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS delivery_available BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS min_order_amount NUMERIC(12,2) DEFAULT 0;
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS service_charge_percent NUMERIC(5,2) DEFAULT 0;
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS tax_percent NUMERIC(5,2) DEFAULT 0;
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS native_currency TEXT DEFAULT 'LKR';
    ALTER TABLE public.provider_hospitality_details ADD COLUMN IF NOT EXISTS average_prep_time_minutes INTEGER DEFAULT 20;
  END IF;
END $$;

-- 2. Extend service_providers with native_currency if missing
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_providers'
  ) THEN
    ALTER TABLE public.service_providers ADD COLUMN IF NOT EXISTS native_currency TEXT DEFAULT 'LKR';
  END IF;
END $$;

-- 3. Extend service_listings with service_area, listing_kind & currency
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_listings'
  ) THEN
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS service_area TEXT;
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS listing_kind TEXT DEFAULT 'service';
    ALTER TABLE public.service_listings ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'LKR';
  END IF;
END $$;

-- 4. Create hospitality_menu_items normalized table
CREATE TABLE IF NOT EXISTS public.hospitality_menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Main Course',
  price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'LKR',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  track_stock BOOLEAN NOT NULL DEFAULT FALSE,
  stock_quantity INTEGER CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
  dietary_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  serving_size TEXT,
  prep_time_minutes INTEGER CHECK (prep_time_minutes IS NULL OR prep_time_minutes >= 0),
  sku TEXT,
  image_url TEXT,
  imagekit_file_id TEXT,
  imagekit_file_path TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hospitality_menu_items_provider_active
  ON public.hospitality_menu_items (provider_id, is_archived, is_available);

CREATE INDEX IF NOT EXISTS idx_hospitality_menu_items_category
  ON public.hospitality_menu_items (category);

-- RLS & Least-privilege grants on hospitality_menu_items
REVOKE ALL ON TABLE public.hospitality_menu_items FROM anon, PUBLIC, authenticated;
GRANT ALL ON TABLE public.hospitality_menu_items TO service_role;
GRANT SELECT ON TABLE public.hospitality_menu_items TO anon, authenticated;
ALTER TABLE public.hospitality_menu_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hospitality_menu_items_service_role_all" ON public.hospitality_menu_items;
CREATE POLICY "hospitality_menu_items_service_role_all"
  ON public.hospitality_menu_items FOR ALL TO service_role
  USING (true) WITH CHECK (true);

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

    DROP POLICY IF EXISTS "hospitality_menu_items_public_approved_select" ON public.hospitality_menu_items;
    EXECUTE format(
      'CREATE POLICY "hospitality_menu_items_public_approved_select" ON public.hospitality_menu_items FOR SELECT TO anon, authenticated USING (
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

    DROP POLICY IF EXISTS "hospitality_menu_items_owner_select" ON public.hospitality_menu_items;
    CREATE POLICY "hospitality_menu_items_owner_select"
      ON public.hospitality_menu_items FOR SELECT TO authenticated
      USING (
        auth.uid() IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- 5. Additive columns on service_bookings for hospitality reservations & orders
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_bookings'
  ) THEN
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS customer_name TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS customer_phone TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS customer_email TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS booking_type TEXT DEFAULT 'service_booking';
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS scheduled_date TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS scheduled_time TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS total_amount NUMERIC(12,2) DEFAULT 0;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'LKR';
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS provider_notes TEXT;
    ALTER TABLE public.service_bookings ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb;
    GRANT ALL ON TABLE public.service_bookings TO service_role;
  END IF;
END $$;

-- 6. Additive columns on orders & order_items for hospitality POS & online menu orders
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'orders'
  ) THEN
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS provider_id TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_source TEXT DEFAULT 'marketplace';
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS service_mode TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS table_or_room TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) DEFAULT 0;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS provider_notes TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS subtotal NUMERIC(12,2);
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC(12,2) DEFAULT 0;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS total NUMERIC(12,2);
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS address_snapshot JSONB;

    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_provider_idempotency
      ON public.orders (provider_id, idempotency_key)
      WHERE provider_id IS NOT NULL AND idempotency_key IS NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'order_items'
  ) THEN
    ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS hospitality_menu_item_id UUID;
    ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_name_snapshot TEXT;
    ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS unit_price NUMERIC(12,2);
    ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS line_total NUMERIC(12,2);
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
