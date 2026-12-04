-- Postal codes are optional: rural/local Sri Lankan locations may not have a
-- reliable postal code. Do not invent a Colombo postal code during approval.
BEGIN;

ALTER TABLE public.stores
  ALTER COLUMN postal_code DROP NOT NULL,
  ALTER COLUMN postal_code DROP DEFAULT;

COMMENT ON COLUMN public.stores.postal_code IS
  'Optional postal code for the store location; leave NULL when not provided by the verified map pin.';

NOTIFY pgrst, 'reload schema';
COMMIT;