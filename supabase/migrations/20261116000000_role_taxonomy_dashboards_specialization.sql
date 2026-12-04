-- =========================================================================
-- Findora AI: Account-Type Taxonomy, Specialized Dashboards & Trusted RBAC
-- Idempotent, additive migration supporting:
--   - Retail specialty tracking (retail_category on profiles & stores)
--   - Delivery courier dispatch availability & specialized provider tables
--   - Employer & Education domain profiles + response notes on applications/enrollments
-- =========================================================================

-- 1. Profiles & Stores: retail_category column
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS retail_category TEXT DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS qualifications TEXT;

ALTER TABLE IF EXISTS public.stores
  ADD COLUMN IF NOT EXISTS retail_category TEXT DEFAULT 'all';

-- 2. Service Providers: operational availability & category_details
ALTER TABLE IF EXISTS public.service_providers
  ADD COLUMN IF NOT EXISTS is_online BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS dispatch_available BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS category_details JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS operating_hours TEXT,
  ADD COLUMN IF NOT EXISTS profile_image_url TEXT,
  ADD COLUMN IF NOT EXISTS banner_image_url TEXT,
  ADD COLUMN IF NOT EXISTS pricing_model TEXT DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS base_price NUMERIC(12,2);

-- 3. Bookings, Job Applications & Education Enrollments: structured notes / responses
ALTER TABLE IF EXISTS public.service_bookings
  ADD COLUMN IF NOT EXISTS provider_notes TEXT,
  ADD COLUMN IF NOT EXISTS proof_of_delivery TEXT,
  ADD COLUMN IF NOT EXISTS pickup_address TEXT,
  ADD COLUMN IF NOT EXISTS dropoff_address TEXT;

CREATE TABLE IF NOT EXISTS public.job_applications (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  employer_id TEXT,
  applicant_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  applicant_name TEXT NOT NULL,
  applicant_email TEXT,
  applicant_phone TEXT,
  cover_note TEXT,
  portfolio_url TEXT,
  cv_url TEXT,
  status TEXT NOT NULL DEFAULT 'submitted',
  employer_notes TEXT,
  interview_details TEXT,
  updated_by TEXT,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE IF EXISTS public.job_applications
  ADD COLUMN IF NOT EXISTS employer_id TEXT,
  ADD COLUMN IF NOT EXISTS employer_notes TEXT,
  ADD COLUMN IF NOT EXISTS interview_details TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE TABLE IF NOT EXISTS public.education_enrollments (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  provider_id TEXT,
  student_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL,
  student_email TEXT,
  student_phone TEXT,
  notes TEXT,
  provider_response TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  updated_by TEXT,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE IF EXISTS public.education_enrollments
  ADD COLUMN IF NOT EXISTS provider_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_response TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- 4. Domain-Specific Profile Detail Tables (linked to service_providers.id)
CREATE TABLE IF NOT EXISTS public.provider_delivery_details (
  provider_id TEXT PRIMARY KEY,
  vehicle_type TEXT,
  vehicle_registration TEXT,
  max_load_kg NUMERIC(10,2),
  supports_cold_chain BOOLEAN DEFAULT FALSE,
  same_day_cutoff_hour TEXT,
  per_km_rate NUMERIC(10,2),
  base_dispatch_fee NUMERIC(10,2),
  coverage_zones TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_mechanic_details (
  provider_id TEXT PRIMARY KEY,
  vehicle_specialties TEXT,
  workshop_bays INTEGER DEFAULT 1,
  mobile_roadside_assistance BOOLEAN DEFAULT FALSE,
  diagnostics_supported BOOLEAN DEFAULT FALSE,
  towing_available BOOLEAN DEFAULT FALSE,
  emergency_surcharge NUMERIC(10,2),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_guide_details (
  provider_id TEXT PRIMARY KEY,
  sltda_license_number TEXT,
  languages_spoken TEXT,
  vehicle_included BOOLEAN DEFAULT FALSE,
  tour_specialties TEXT,
  max_group_size INTEGER DEFAULT 6,
  day_rate NUMERIC(10,2),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_health_details (
  provider_id TEXT PRIMARY KEY,
  license_or_reg_number TEXT,
  pharmacist_in_charge TEXT,
  practice_type TEXT,
  home_visit_available BOOLEAN DEFAULT FALSE,
  prescription_upload_accepted BOOLEAN DEFAULT TRUE,
  teleconsultation_available BOOLEAN DEFAULT FALSE,
  safety_disclaimer_acknowledged BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_hospitality_details (
  provider_id TEXT PRIMARY KEY,
  venue_type TEXT,
  cuisine_or_room_types TEXT,
  seating_or_room_capacity INTEGER,
  dine_in BOOLEAN DEFAULT TRUE,
  takeaway BOOLEAN DEFAULT TRUE,
  table_reservation_enabled BOOLEAN DEFAULT TRUE,
  halal_certified BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_trade_details (
  provider_id TEXT PRIMARY KEY,
  professional_registration_no TEXT,
  trade_specialty TEXT,
  site_inspection_fee NUMERIC(10,2),
  team_size INTEGER DEFAULT 1,
  portfolio_notes TEXT,
  warranty_offered TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_beauty_details (
  provider_id TEXT PRIMARY KEY,
  bridal_packages_available BOOLEAN DEFAULT FALSE,
  home_visit_available BOOLEAN DEFAULT FALSE,
  gender_focus TEXT DEFAULT 'all',
  appointment_lead_hours INTEGER DEFAULT 2,
  stylists_count INTEGER DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_education_details (
  provider_id TEXT PRIMARY KEY,
  education_mode TEXT DEFAULT 'tutor',
  center_or_institution_name TEXT,
  subjects TEXT,
  grade_levels TEXT,
  teaching_format TEXT DEFAULT 'hybrid',
  max_batch_size INTEGER DEFAULT 20,
  weekly_schedule TEXT,
  branches_or_campuses TEXT,
  accreditation_info TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_employer_details (
  provider_id TEXT PRIMARY KEY,
  company_name TEXT,
  industry TEXT,
  company_size TEXT,
  registration_number TEXT,
  website_url TEXT,
  hiring_city TEXT,
  hr_contact_email TEXT,
  hr_contact_phone TEXT,
  company_description TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Enable RLS & Least-Privilege Grants
DO $$
DECLARE
  tbl TEXT;
  detail_tables TEXT[] := ARRAY[
    'provider_delivery_details',
    'provider_mechanic_details',
    'provider_guide_details',
    'provider_health_details',
    'provider_hospitality_details',
    'provider_trade_details',
    'provider_beauty_details',
    'provider_education_details',
    'provider_employer_details'
  ];
BEGIN
  FOREACH tbl IN ARRAY detail_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', tbl);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO anon, authenticated', tbl);
    EXECUTE format('GRANT INSERT, UPDATE ON TABLE public.%I TO authenticated', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "Public read approved provider details" ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY "Public read approved provider details" ON public.%I FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.verification_status = ''approved''
            AND COALESCE(sp.is_active, TRUE) = TRUE
        )
      )',
      tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "Owner manage own provider details" ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY "Owner manage own provider details" ON public.%I FOR ALL USING (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      ) WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.service_providers sp
          WHERE sp.id::text = provider_id::text
            AND sp.user_id = auth.uid()
        )
      )',
      tbl
    );
  END LOOP;
END $$;

ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.job_applications TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.job_applications TO authenticated;

DROP POLICY IF EXISTS "Applicants and employers read job applications" ON public.job_applications;
CREATE POLICY "Applicants and employers read job applications" ON public.job_applications
  FOR SELECT USING (
    applicant_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.service_providers sp
      WHERE sp.id::text = employer_id::text AND sp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Authenticated users insert own job applications" ON public.job_applications;
CREATE POLICY "Authenticated users insert own job applications" ON public.job_applications
  FOR INSERT WITH CHECK (applicant_id = auth.uid());

DROP POLICY IF EXISTS "Employers update job application status" ON public.job_applications;
CREATE POLICY "Employers update job application status" ON public.job_applications
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.service_providers sp
      WHERE sp.id::text = employer_id::text AND sp.user_id = auth.uid()
    )
  );

ALTER TABLE public.education_enrollments ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.education_enrollments TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.education_enrollments TO authenticated;

DROP POLICY IF EXISTS "Students and educators read education enrollments" ON public.education_enrollments;
CREATE POLICY "Students and educators read education enrollments" ON public.education_enrollments
  FOR SELECT USING (
    student_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.service_providers sp
      WHERE sp.id::text = provider_id::text AND sp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Students insert own education enrollments" ON public.education_enrollments;
CREATE POLICY "Students insert own education enrollments" ON public.education_enrollments
  FOR INSERT WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "Educators update education enrollments" ON public.education_enrollments;
CREATE POLICY "Educators update education enrollments" ON public.education_enrollments
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.service_providers sp
      WHERE sp.id::text = provider_id::text AND sp.user_id = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';
