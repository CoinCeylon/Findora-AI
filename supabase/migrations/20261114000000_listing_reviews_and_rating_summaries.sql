-- =========================================================================
-- Findora AI: Listing Reviews, Ownership RLS & Rating Summaries Migration
-- Safe, additive migration extending public.reviews for both Products and Services
-- =========================================================================

-- Ensure public.reviews exists with baseline columns
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  reviewer_name TEXT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Allow service reviews where product_id is NULL
ALTER TABLE public.reviews
  ALTER COLUMN product_id DROP NOT NULL;

-- Extend public.reviews for unified listing_type ('product' | 'service'), service_id, and verified purchase tracking
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS listing_type TEXT NOT NULL DEFAULT 'product',
  ADD COLUMN IF NOT EXISTS service_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS is_verified_purchase BOOLEAN NOT NULL DEFAULT false;

-- Normalize existing rows so listing_type matches target
UPDATE public.reviews
SET listing_type = CASE
  WHEN service_id IS NOT NULL AND product_id IS NULL THEN 'service'
  ELSE 'product'
END
WHERE listing_type IS NULL
   OR listing_type NOT IN ('product', 'service');

-- Enforce valid listing_type values & target presence
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reviews_listing_type_check'
      AND conrelid = 'public.reviews'::regclass
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_listing_type_check
      CHECK (listing_type IN ('product', 'service'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reviews_listing_target_check'
      AND conrelid = 'public.reviews'::regclass
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_listing_target_check
      CHECK (
        (listing_type = 'product' AND product_id IS NOT NULL)
        OR (listing_type = 'service' AND service_id IS NOT NULL AND char_length(trim(service_id)) > 0)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reviews_rating_range_check'
      AND conrelid = 'public.reviews'::regclass
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_rating_range_check
      CHECK (rating >= 1 AND rating <= 5);
  END IF;
END $$;

-- Prevent duplicate reviews per authenticated user per product or service
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_unique_user_product
  ON public.reviews (user_id, product_id)
  WHERE product_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_unique_user_service
  ON public.reviews (user_id, service_id)
  WHERE service_id IS NOT NULL;

-- Lookup indexes for catalog rating aggregation and detail page sorting
CREATE INDEX IF NOT EXISTS idx_reviews_product_status_created
  ON public.reviews (product_id, status, created_at DESC)
  WHERE product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reviews_service_status_created
  ON public.reviews (service_id, status, created_at DESC)
  WHERE service_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reviews_user_id
  ON public.reviews (user_id);

-- Automatic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_reviews_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_updated_at ON public.reviews;
CREATE TRIGGER trg_reviews_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.set_reviews_updated_at();

-- Enable Row Level Security & strict ownership policies
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published listing reviews" ON public.reviews;
CREATE POLICY "Public read published listing reviews"
  ON public.reviews
  FOR SELECT
  USING (status IN ('published', 'approved'));

DROP POLICY IF EXISTS "Authenticated users read own reviews" ON public.reviews;
CREATE POLICY "Authenticated users read own reviews"
  ON public.reviews
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Authenticated users insert own reviews" ON public.reviews;
CREATE POLICY "Authenticated users insert own reviews"
  ON public.reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND rating BETWEEN 1 AND 5
    AND char_length(trim(body)) >= 3
  );

DROP POLICY IF EXISTS "Authenticated users update own reviews" ON public.reviews;
CREATE POLICY "Authenticated users update own reviews"
  ON public.reviews
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND rating BETWEEN 1 AND 5
    AND char_length(trim(body)) >= 3
  );

DROP POLICY IF EXISTS "Authenticated users delete own reviews" ON public.reviews;
CREATE POLICY "Authenticated users delete own reviews"
  ON public.reviews
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT ON TABLE public.reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reviews TO authenticated;
GRANT ALL ON TABLE public.reviews TO service_role;

NOTIFY pgrst, 'reload schema';
