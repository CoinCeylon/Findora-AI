-- =========================================================================
-- Findora AI: Complete Additive Schema Alignment for Products & Product Images
-- Migration: 20261114020000_complete_products_and_images_schema_alignment.sql
--
-- Purpose:
--   1. Align public.products, public.product_images, public.product_variants,
--      and public.inventory with the complete Add/Edit Product payload and
--      ImageKit file tracking metadata.
--   2. Strictly ADDITIVE and IDEMPOTENT: preserves all existing rows, constraints,
--      and never deletes or marks existing products as demo/mock.
--   3. Safely handles store_id whether public.stores exists (uuid/text) or
--      has not yet been created.
--   4. Grants required service_role / public catalog read privileges and
--      refreshes PostgREST schema cache.
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------------------
-- 1. Align public.products columns additively
-- -------------------------------------------------------------------------
DO $$
DECLARE
  v_stores_id_type TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'products'
  ) THEN
    -- Add store_id matching public.stores.id if stores exists; otherwise add as TEXT safely
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'store_id'
    ) THEN
      SELECT c.data_type INTO v_stores_id_type
      FROM information_schema.columns c
      WHERE c.table_schema = 'public'
        AND c.table_name = 'stores'
        AND c.column_name = 'id'
      LIMIT 1;

      IF v_stores_id_type = 'uuid' THEN
        ALTER TABLE public.products ADD COLUMN store_id UUID REFERENCES public.stores(id) ON DELETE CASCADE;
      ELSIF v_stores_id_type IS NOT NULL THEN
        ALTER TABLE public.products ADD COLUMN store_id TEXT REFERENCES public.stores(id) ON DELETE CASCADE;
      ELSE
        ALTER TABLE public.products ADD COLUMN store_id TEXT;
      END IF;
    END IF;

    ALTER TABLE public.products
      ADD COLUMN IF NOT EXISTS category_id UUID,
      ADD COLUMN IF NOT EXISTS category_slug TEXT,
      ADD COLUMN IF NOT EXISTS slug TEXT,
      ADD COLUMN IF NOT EXISTS name TEXT,
      ADD COLUMN IF NOT EXISTS title TEXT,
      ADD COLUMN IF NOT EXISTS short_description TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS product_type TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'supabase',
      ADD COLUMN IF NOT EXISTS provenance TEXT NOT NULL DEFAULT 'merchant_portal',
      ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS sku TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS aliases TEXT[] NOT NULL DEFAULT '{}'::text[],
      ADD COLUMN IF NOT EXISTS alternate_names TEXT[] NOT NULL DEFAULT '{}'::text[],
      ADD COLUMN IF NOT EXISTS attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS unit_spec TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS unit_specification TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS base_price NUMERIC(12, 2),
      ADD COLUMN IF NOT EXISTS price NUMERIC(12, 2),
      ADD COLUMN IF NOT EXISTS price_cents INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS compare_at_price_cents INTEGER,
      ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'LKR',
      ADD COLUMN IF NOT EXISTS stock_state TEXT NOT NULL DEFAULT 'in_stock',
      ADD COLUMN IF NOT EXISTS quantity_available INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS delivery_available BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS is_mock BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
      ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS imagekit_file_id TEXT,
      ADD COLUMN IF NOT EXISTS imagekit_file_path TEXT,
      ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

    -- Safely backfill additive convenience columns on existing rows without altering semantics
    UPDATE public.products
    SET
      title = COALESCE(NULLIF(title, ''), name),
      name = COALESCE(NULLIF(name, ''), title),
      base_price = COALESCE(base_price, CASE WHEN price_cents IS NOT NULL THEN ROUND((price_cents::numeric / 100.0), 2) ELSE NULL END),
      price = COALESCE(price, base_price, CASE WHEN price_cents IS NOT NULL THEN ROUND((price_cents::numeric / 100.0), 2) ELSE NULL END),
      brand = CASE WHEN (brand IS NULL OR brand = '') AND NULLIF(fabric_details, '') IS NOT NULL THEN fabric_details ELSE brand END,
      unit_spec = CASE WHEN (unit_spec IS NULL OR unit_spec = '') AND NULLIF(measurements, '') IS NOT NULL THEN measurements ELSE unit_spec END,
      unit_specification = CASE WHEN (unit_specification IS NULL OR unit_specification = '') AND NULLIF(unit_spec, '') IS NOT NULL THEN unit_spec ELSE unit_specification END,
      store_id = CASE
        WHEN store_id IS NULL AND product_type LIKE 'store:%' AND length(substr(product_type, 7)) > 0
          THEN CASE
            WHEN (SELECT data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'store_id' LIMIT 1) = 'uuid'
              THEN CASE WHEN substr(product_type, 7) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                THEN substr(product_type, 7)::uuid ELSE NULL END
            ELSE substr(product_type, 7)
          END
        ELSE store_id
      END
    WHERE title IS NULL
       OR title = ''
       OR base_price IS NULL
       OR (brand = '' AND fabric_details IS NOT NULL AND fabric_details <> '')
       OR (unit_spec = '' AND measurements IS NOT NULL AND measurements <> '');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_products_store_id ON public.products(store_id);
CREATE INDEX IF NOT EXISTS idx_products_category_slug ON public.products(category_slug);
CREATE INDEX IF NOT EXISTS idx_products_status_published ON public.products(status, is_published);

-- -------------------------------------------------------------------------
-- 2. Align public.product_images for ImageKit file tracking & ordering
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'product_images'
  ) THEN
    ALTER TABLE public.product_images
      ADD COLUMN IF NOT EXISTS storage_path TEXT,
      ADD COLUMN IF NOT EXISTS image_url TEXT,
      ADD COLUMN IF NOT EXISTS thumbnail_url TEXT,
      ADD COLUMN IF NOT EXISTS alt_text TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS is_primary BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS imagekit_file_id TEXT,
      ADD COLUMN IF NOT EXISTS imagekit_file_path TEXT,
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

    UPDATE public.product_images
    SET
      sort_order = CASE WHEN sort_order = 0 AND position > 0 THEN position ELSE sort_order END,
      is_primary = COALESCE(is_primary, is_featured, false),
      thumbnail_url = COALESCE(NULLIF(thumbnail_url, ''), image_url)
    WHERE thumbnail_url IS NULL
       OR (sort_order = 0 AND position > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON public.product_images(product_id, position);

-- -------------------------------------------------------------------------
-- 3. Align public.product_variants & public.inventory
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'product_variants'
  ) THEN
    ALTER TABLE public.product_variants
      ADD COLUMN IF NOT EXISTS sku TEXT,
      ADD COLUMN IF NOT EXISTS size TEXT NOT NULL DEFAULT 'One size',
      ADD COLUMN IF NOT EXISTS price_cents INTEGER,
      ADD COLUMN IF NOT EXISTS compare_at_price_cents INTEGER,
      ADD COLUMN IF NOT EXISTS selected_options JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'inventory'
  ) THEN
    ALTER TABLE public.inventory
      ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
      ADD COLUMN IF NOT EXISTS quantity_on_hand INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS reserved_quantity INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 4. Seed Findora retail categories into public.categories if table exists
-- -------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'categories'
  ) THEN
    INSERT INTO public.categories (name, slug, description, sort_order, is_active)
    VALUES
      ('Home Goods & Kitchen', 'home_kitchen', 'Artisanal cookware, ceramics, tableware, and lighting.', 5, true),
      ('Groceries & Pantry', 'groceries', 'Specialty pantry staples, local roasters, and organic goods.', 6, true),
      ('Hardware & Tools', 'hardware_tools', 'Cordless power tools, precision hand tools, and workshop storage.', 7, true)
    ON CONFLICT (slug) DO NOTHING;
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- 5. Ensure production demo guard trigger & grants are aligned
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_production_products_against_demo_fixtures()
RETURNS TRIGGER AS $$
DECLARE
  v_provenance TEXT := LOWER(COALESCE(NEW.provenance, ''));
  v_source TEXT := LOWER(COALESCE(NEW.source, ''));
BEGIN
  IF NEW.is_demo IS TRUE
     OR NEW.is_mock IS TRUE
     OR v_provenance IN ('demo', 'demo_fixture', 'mock', 'mock_fixture', 'test', 'test_fixture', 'seed')
     OR v_source IN ('demo', 'demo_fixture', 'mock', 'mock_fixture', 'test', 'test_fixture', 'seed') THEN
    RAISE EXCEPTION 'Demo, mock, test, or seed fixtures cannot be written to production public.products (provenance=%, source=%).',
      NEW.provenance, NEW.source
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_production_products_against_demo_fixtures ON public.products;
CREATE TRIGGER trg_guard_production_products_against_demo_fixtures
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_production_products_against_demo_fixtures();

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['products', 'product_images', 'product_variants', 'inventory', 'categories']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO anon, authenticated;', t);
      EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role;', t);
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
