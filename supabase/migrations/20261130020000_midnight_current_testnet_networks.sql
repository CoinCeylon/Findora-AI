-- Align Midnight network values with current Preview/Preprod endpoints while
-- preserving historical testnet/devnet rows already stored by older builds.
BEGIN;

DO $migration$
BEGIN
  IF to_regclass('public.midnight_testnet_proofs') IS NOT NULL THEN
    ALTER TABLE public.midnight_testnet_proofs
      DROP CONSTRAINT IF EXISTS midnight_testnet_proofs_network_check;
    ALTER TABLE public.midnight_testnet_proofs
      DROP CONSTRAINT IF EXISTS midnight_testnet_proofs_network_supported_check;
    ALTER TABLE public.midnight_testnet_proofs
      ADD CONSTRAINT midnight_testnet_proofs_network_supported_check
      CHECK (network IN ('preprod', 'preview', 'testnet', 'devnet'));
  END IF;
END
$migration$;

NOTIFY pgrst, 'reload schema';
COMMIT;
