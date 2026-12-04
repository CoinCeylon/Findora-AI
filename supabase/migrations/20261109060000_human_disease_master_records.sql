-- Migration: 20261109060000_human_disease_master_records.sql
-- Description: Master disease catalog for human diseases, symptom mapping, multilingual names (Sinhala, Tamil, English),
--              safety flags, verification status, and medical advice controls.
-- Security: Strict Row Level Security (RLS) enabled. Direct anon and authenticated access revoked.
--           Access is restricted strictly to authorized backend services via service-role credentials.

CREATE TABLE IF NOT EXISTS public.human_disease_master_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_name TEXT NOT NULL,
  scientific_name TEXT,
  alternate_names TEXT[] DEFAULT '{}',
  sinhala_name TEXT,
  tamil_name TEXT,
  common_names TEXT,
  symptoms TEXT[] NOT NULL DEFAULT '{}',
  symptom_description TEXT,
  treatment_summary TEXT,
  safety_cautions TEXT,
  is_acute_emergency BOOLEAN DEFAULT false,
  emergency_warning TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified', -- 'unverified', 'pending_clinical_review', 'verified_expert'
  medical_advice_allowed BOOLEAN NOT NULL DEFAULT false,  -- CRITICAL SAFETY: Must be false by default; non-clinical records cannot provide advice
  source_citation TEXT NOT NULL DEFAULT 'Ministry of Health Sri Lanka / WHO International Classification of Diseases',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for multilingual and symptom-based search
CREATE INDEX IF NOT EXISTS idx_hdmr_disease_name ON public.human_disease_master_records(disease_name);
CREATE INDEX IF NOT EXISTS idx_hdmr_scientific_name ON public.human_disease_master_records(scientific_name);
CREATE INDEX IF NOT EXISTS idx_hdmr_sinhala_name ON public.human_disease_master_records(sinhala_name);
CREATE INDEX IF NOT EXISTS idx_hdmr_tamil_name ON public.human_disease_master_records(tamil_name);
CREATE INDEX IF NOT EXISTS idx_hdmr_symptoms ON public.human_disease_master_records USING GIN(symptoms);
CREATE INDEX IF NOT EXISTS idx_hdmr_verification_status ON public.human_disease_master_records(verification_status);
CREATE INDEX IF NOT EXISTS idx_hdmr_medical_advice_allowed ON public.human_disease_master_records(medical_advice_allowed);

-- Enforce Strict Row Level Security (RLS)
ALTER TABLE public.human_disease_master_records ENABLE ROW LEVEL SECURITY;

-- Revoke direct browser/client access from public (anon) and authenticated app users
REVOKE ALL ON public.human_disease_master_records FROM anon, authenticated;

-- Allow only the backend server using the Supabase service-role key
GRANT ALL ON public.human_disease_master_records TO service_role;
