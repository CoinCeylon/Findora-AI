-- Additive compatibility migration for Cardano testnet target discovery.
-- The Cardano dashboard reads public.orders.order_number. Older deployments
-- may not have this optional display reference, so derive it from the stable
-- order id without changing or deleting existing order data.

BEGIN;

DO $migration_guard$
BEGIN
  IF to_regclass('public.orders') IS NULL THEN
    RAISE EXCEPTION 'Required table public.orders does not exist; apply the orders schema before this migration.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS c
    WHERE c.table_schema = 'public'
      AND c.table_name = 'orders'
      AND c.column_name = 'id'
  ) THEN
    RAISE EXCEPTION 'Required column public.orders.id does not exist; inspect the live orders schema before applying this migration.';
  END IF;
END
$migration_guard$;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_number text;

UPDATE public.orders
SET order_number = 'ORD-' || id::text
WHERE order_number IS NULL OR btrim(order_number) = '';

ALTER TABLE public.orders
  ALTER COLUMN order_number
  SET DEFAULT ('ORD-' || upper(replace(gen_random_uuid()::text, '-', '')));

ALTER TABLE public.orders
  ALTER COLUMN order_number SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_order_number
  ON public.orders (order_number);

COMMENT ON COLUMN public.orders.order_number IS
  'Human-readable order reference; existing rows are backfilled from id for testnet target display compatibility.';

NOTIFY pgrst, 'reload schema';

COMMIT;
