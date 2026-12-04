-- Migration: 20261109050000_traditional_medicine_knowledge_records.sql
-- Description: Schema for imported traditional medicine and Ayurvedic knowledge records (V0)
-- Security: RLS enabled with restricted service-role only access (no direct anon/authenticated access)

CREATE TABLE IF NOT EXISTS public.traditional_medicine_knowledge_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  record_type TEXT NOT NULL DEFAULT 'botanical', -- 'botanical', 'formulation', 'dietary_use', 'traditional_practice', 'general_record'
  traditional_use TEXT NOT NULL,
  botanical_name TEXT,
  sinhala_name TEXT,
  tamil_name TEXT,
  common_names TEXT,
  document_title TEXT NOT NULL DEFAULT 'Ayurveda Pharmacopoeia & Traditional Formulations of Sri Lanka',
  source_reference TEXT NOT NULL DEFAULT 'Department of Ayurveda / Bandaranaike Memorial Ayurvedic Research Institute',
  page_number TEXT,
  verification_level TEXT NOT NULL DEFAULT 'V0 - Claim-level source verification pending',
  caution TEXT,
  is_approved BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Full-text and keyword indexes for rapid search across languages
CREATE INDEX IF NOT EXISTS idx_tmkr_record_type ON public.traditional_medicine_knowledge_records(record_type);
CREATE INDEX IF NOT EXISTS idx_tmkr_botanical_name ON public.traditional_medicine_knowledge_records(botanical_name);
CREATE INDEX IF NOT EXISTS idx_tmkr_sinhala_name ON public.traditional_medicine_knowledge_records(sinhala_name);
CREATE INDEX IF NOT EXISTS idx_tmkr_tamil_name ON public.traditional_medicine_knowledge_records(tamil_name);
CREATE INDEX IF NOT EXISTS idx_tmkr_verification_level ON public.traditional_medicine_knowledge_records(verification_level);

-- Enforce Strict Row Level Security (RLS)
ALTER TABLE public.traditional_medicine_knowledge_records ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke direct access from browser/client (anon and authenticated roles)
-- Queries must be proxied through authorized backend server endpoints using service-role credentials
REVOKE ALL ON public.traditional_medicine_knowledge_records FROM anon, authenticated;
GRANT ALL ON public.traditional_medicine_knowledge_records TO service_role;
