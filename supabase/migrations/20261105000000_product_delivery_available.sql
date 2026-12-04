-- Safe migration: Add delivery_available setting to products table
-- Defaults to true or inherits from store delivery configuration
BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS delivery_available BOOLEAN DEFAULT true;

-- If delivery_eligible exists, copy values where delivery_available is null
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'products' AND column_name = 'delivery_eligible'
  ) THEN
    UPDATE public.products 
    SET delivery_available = delivery_eligible 
    WHERE delivery_available IS NULL;
  END IF;
END $$;

-- Backfill existing products based on store delivery configuration
UPDATE public.products p
SET delivery_available = COALESCE(
  p.delivery_available,
  (
    SELECT CASE 
      WHEN s.service_radius_km IS NOT NULL AND s.service_radius_km > 0 THEN true
      WHEN s.base_delivery_fee IS NOT NULL AND s.base_delivery_fee > 0 THEN true
      ELSE true
    END
    FROM public.stores s
    WHERE s.id = p.store_id
  ),
  true
)
WHERE p.delivery_available IS NULL;

-- Keep delivery_eligible column aligned if it exists for backwards compatibility
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'products' AND column_name = 'delivery_eligible'
  ) THEN
    UPDATE public.products
    SET delivery_eligible = delivery_available;
  END IF;
END $$;

COMMENT ON COLUMN public.products.delivery_available IS
  'Product-level setting indicating if delivery is available for this product (true) or pickup only (false).';

NOTIFY pgrst, 'reload schema';
COMMIT;
