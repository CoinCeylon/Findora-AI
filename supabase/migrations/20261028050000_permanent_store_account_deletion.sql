-- Permanently remove a store owner's account and tenant data through the server only.
-- The server first removes ImageKit assets, then calls this transactional database finalizer.
BEGIN;

CREATE TABLE IF NOT EXISTS public.store_deletion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id TEXT NOT NULL,
  store_name TEXT NOT NULL,
  requested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  owner_user_id UUID,
  status TEXT NOT NULL DEFAULT 'queued',
  imagekit_file_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  pending_cleanup JSONB NOT NULL DEFAULT '[]'::jsonb,
  imagekit_deleted_count INTEGER NOT NULL DEFAULT 0,
  imagekit_failed_count INTEGER NOT NULL DEFAULT 0,
  products_count INTEGER NOT NULL DEFAULT 0,
  pos_orders_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  completed_at TIMESTAMPTZ,
  CONSTRAINT store_deletion_jobs_status_check CHECK (status IN ('queued', 'deleting_assets', 'pending_database', 'cleanup_failed', 'completed', 'failed')),
  CONSTRAINT store_deletion_jobs_imagekit_ids_array CHECK (jsonb_typeof(imagekit_file_ids) = 'array'),
  CONSTRAINT store_deletion_jobs_pending_cleanup_array CHECK (jsonb_typeof(pending_cleanup) = 'array')
);

ALTER TABLE public.store_deletion_jobs
  ADD COLUMN IF NOT EXISTS owner_user_id UUID,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

ALTER TABLE public.store_deletion_jobs DROP CONSTRAINT IF EXISTS store_deletion_jobs_status_check;
ALTER TABLE public.store_deletion_jobs ADD CONSTRAINT store_deletion_jobs_status_check
  CHECK (status IN ('queued', 'deleting_assets', 'pending_database', 'cleanup_failed', 'completed', 'failed'));

CREATE INDEX IF NOT EXISTS idx_store_deletion_jobs_status_created
  ON public.store_deletion_jobs(status, created_at);
CREATE INDEX IF NOT EXISTS idx_store_deletion_jobs_owner_store
  ON public.store_deletion_jobs(owner_user_id, store_id, created_at DESC);

ALTER TABLE public.store_deletion_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS store_deletion_jobs_service_access ON public.store_deletion_jobs;
CREATE POLICY store_deletion_jobs_service_access ON public.store_deletion_jobs
  FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON public.store_deletion_jobs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.store_deletion_jobs TO service_role;

-- Never permit browser clients to bypass the ImageKit + Auth cleanup workflow.
DO $$
BEGIN
  IF to_regclass('public.stores') IS NOT NULL THEN
    DROP POLICY IF EXISTS store_admins_delete_own_store ON public.stores;
    REVOKE DELETE ON TABLE public.stores FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.products') IS NOT NULL THEN
    DROP POLICY IF EXISTS store_admins_delete_own_products ON public.products;
    REVOKE DELETE ON TABLE public.products FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.pos_orders') IS NOT NULL THEN
    DROP POLICY IF EXISTS store_admins_delete_own_pos_orders ON public.pos_orders;
    REVOKE DELETE ON TABLE public.pos_orders FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.pos_order_items') IS NOT NULL THEN
    DROP POLICY IF EXISTS store_admins_delete_own_pos_order_items ON public.pos_order_items;
    REVOKE DELETE ON TABLE public.pos_order_items FROM PUBLIC, anon, authenticated;
  END IF;
END;
$$;

-- Deletes every database row owned by this store in one transaction. The owner
-- profile remains temporarily so an interrupted Auth-user deletion can be retried.
CREATE OR REPLACE FUNCTION public.finalize_store_account_deletion(p_job_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_job public.store_deletion_jobs%ROWTYPE;
  v_products_deleted INTEGER := 0;
  v_pos_orders_deleted INTEGER := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Server-only store deletion is required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_job
  FROM public.store_deletion_jobs
  WHERE id = p_job_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store deletion job was not found.' USING ERRCODE = 'P0002';
  END IF;
  IF v_job.status NOT IN ('deleting_assets', 'cleanup_failed', 'pending_database') THEN
    RAISE EXCEPTION 'Store deletion job is not ready for database cleanup.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(v_job.pending_cleanup) > 0 THEN
    RAISE EXCEPTION 'ImageKit cleanup must succeed before database deletion.' USING ERRCODE = '55000';
  END IF;

  IF to_regclass('public.pos_orders') IS NOT NULL THEN
    EXECUTE 'SELECT count(*)::integer FROM public.pos_orders WHERE store_id = $1'
      INTO v_pos_orders_deleted USING v_job.store_id;
    IF to_regclass('public.pos_order_items') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.pos_order_items WHERE pos_order_id IN (SELECT id FROM public.pos_orders WHERE store_id = $1)'
        USING v_job.store_id;
    END IF;
    EXECUTE 'DELETE FROM public.pos_orders WHERE store_id = $1' USING v_job.store_id;
  END IF;

  IF to_regclass('public.product_images') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'product_images' AND column_name = 'product_id')
     AND to_regclass('public.products') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.product_images WHERE product_id IN (SELECT id FROM public.products WHERE store_id = $1)' USING v_job.store_id;
  END IF;

  IF to_regclass('public.products') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.products WHERE store_id = $1' USING v_job.store_id;
    GET DIAGNOSTICS v_products_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.store_deletion_logs') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.store_deletion_logs WHERE store_id = $1' USING v_job.store_id;
  END IF;

  IF to_regclass('public.stores') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.stores WHERE id = $1' USING v_job.store_id;
  END IF;

  -- Remove older/incomplete deletion metadata for this tenant but retain the
  -- current job until the server has removed the owner's Supabase Auth account.
  DELETE FROM public.store_deletion_jobs
  WHERE store_id = v_job.store_id AND id <> p_job_id;

  UPDATE public.store_deletion_jobs
  SET status = 'pending_database',
      products_count = v_products_deleted,
      pos_orders_count = v_pos_orders_deleted,
      pending_cleanup = '[]'::jsonb,
      last_error = NULL,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_job_id;

  RETURN jsonb_build_object(
    'products_deleted', v_products_deleted,
    'pos_orders_deleted', v_pos_orders_deleted
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_store_account_deletion(p_job_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Server-only store deletion is required.' USING ERRCODE = '42501';
  END IF;

  -- Keep only a non-identifying completion tally; remove the store name, ID,
  -- owner ID, asset IDs, pending file list, and other user/store details.
  UPDATE public.store_deletion_jobs
  SET status = 'completed',
      store_id = 'purged',
      store_name = 'Deleted store',
      requested_by = NULL,
      owner_user_id = NULL,
      imagekit_file_ids = '[]'::jsonb,
      pending_cleanup = '[]'::jsonb,
      last_error = NULL,
      metadata = jsonb_build_object('purged', true),
      completed_at = timezone('utc'::text, now()),
      updated_at = timezone('utc'::text, now())
  WHERE id = p_job_id AND status = 'pending_database';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store deletion job was not ready to complete.' USING ERRCODE = '55000';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_store_account_deletion(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_store_account_deletion(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_store_account_deletion(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_store_account_deletion(UUID) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
