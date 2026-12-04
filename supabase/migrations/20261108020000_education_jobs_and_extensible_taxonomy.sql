-- =========================================================================
-- Findora AI: Extensible Taxonomy, Education & Jobs Marketplace Migration
-- Migration: 20261108020000_education_jobs_and_extensible_taxonomy.sql
-- =========================================================================

BEGIN;

-- 1. DATABASE-MANAGED TAXONOMY & CATEGORIES
CREATE TABLE IF NOT EXISTS public.taxonomy_categories (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES public.taxonomy_categories(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_si TEXT,
  name_ta TEXT,
  group_name TEXT NOT NULL CHECK (group_name IN ('Services', 'Education', 'Jobs & Work', 'Retail', 'Logistics', 'Healthcare', 'Trades', 'Hospitality', 'Personal Care', 'Technical')),
  icon TEXT DEFAULT 'Briefcase',
  is_enabled BOOLEAN DEFAULT true,
  sort_order INT DEFAULT 0,
  allowed_roles TEXT[] DEFAULT ARRAY['service_provider'],
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_taxonomy_categories_parent ON public.taxonomy_categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_taxonomy_categories_group ON public.taxonomy_categories(group_name);
CREATE INDEX IF NOT EXISTS idx_taxonomy_categories_enabled ON public.taxonomy_categories(is_enabled);

-- Enable RLS for taxonomy
ALTER TABLE public.taxonomy_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view enabled categories" ON public.taxonomy_categories;
CREATE POLICY "Anyone can view enabled categories"
  ON public.taxonomy_categories FOR SELECT
  TO public
  USING (is_enabled = true OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admins can manage categories" ON public.taxonomy_categories;
CREATE POLICY "Admins can manage categories"
  ON public.taxonomy_categories FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'master_admin') OR is_platform_approver = true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'master_admin') OR is_platform_approver = true)
    )
  );

-- 2. USER CATEGORY SUGGESTIONS
CREATE TABLE IF NOT EXISTS public.category_suggestions (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT,
  suggested_name TEXT NOT NULL,
  parent_group TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  review_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_category_suggestions_status ON public.category_suggestions(status);

ALTER TABLE public.category_suggestions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can submit category suggestions" ON public.category_suggestions;
CREATE POLICY "Users can submit category suggestions"
  ON public.category_suggestions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own suggestions" ON public.category_suggestions;
CREATE POLICY "Users can view own suggestions"
  ON public.category_suggestions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can manage category suggestions" ON public.category_suggestions;
CREATE POLICY "Admins can manage category suggestions"
  ON public.category_suggestions FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'master_admin') OR is_platform_approver = true)
    )
  );

-- 3. EMPLOYER JOB POSTINGS
CREATE TABLE IF NOT EXISTS public.job_postings (
  id TEXT PRIMARY KEY,
  employer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  title TEXT NOT NULL,
  role_category TEXT NOT NULL,
  employment_type TEXT NOT NULL CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'freelance', 'internship', 'temporary')),
  remote_type TEXT NOT NULL DEFAULT 'on_site' CHECK (remote_type IN ('on_site', 'remote', 'hybrid')),
  city TEXT,
  country TEXT DEFAULT 'LK',
  currency TEXT DEFAULT 'LKR',
  pay_min NUMERIC,
  pay_max NUMERIC,
  pay_period TEXT DEFAULT 'month' CHECK (pay_period IN ('hour', 'day', 'week', 'month', 'year', 'project')),
  description TEXT NOT NULL,
  requirements TEXT,
  benefits TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'closed', 'archived')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_postings_employer ON public.job_postings(employer_id);
CREATE INDEX IF NOT EXISTS idx_job_postings_category ON public.job_postings(role_category);
CREATE INDEX IF NOT EXISTS idx_job_postings_status ON public.job_postings(status);

ALTER TABLE public.job_postings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view published jobs" ON public.job_postings;
CREATE POLICY "Anyone can view published jobs"
  ON public.job_postings FOR SELECT
  TO public
  USING (status = 'published' OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "Employers can manage own jobs" ON public.job_postings;
CREATE POLICY "Employers can manage own jobs"
  ON public.job_postings FOR ALL
  TO authenticated
  USING (auth.uid() = employer_id)
  WITH CHECK (auth.uid() = employer_id);

-- 4. JOB APPLICATIONS
CREATE TABLE IF NOT EXISTS public.job_applications (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  applicant_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  applicant_name TEXT NOT NULL,
  applicant_email TEXT NOT NULL,
  applicant_phone TEXT,
  cover_note TEXT,
  experience_summary TEXT,
  portfolio_url TEXT,
  resume_url TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'shortlisted', 'rejected', 'hired')),
  employer_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_applications_job ON public.job_applications(job_id);
CREATE INDEX IF NOT EXISTS idx_job_applications_applicant ON public.job_applications(applicant_id);

ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Applicants can view own applications" ON public.job_applications;
CREATE POLICY "Applicants can view own applications"
  ON public.job_applications FOR SELECT
  TO authenticated
  USING (auth.uid() = applicant_id);

DROP POLICY IF EXISTS "Applicants can submit applications" ON public.job_applications;
CREATE POLICY "Applicants can submit applications"
  ON public.job_applications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = applicant_id);

DROP POLICY IF EXISTS "Employers can manage applications for their jobs" ON public.job_applications;
CREATE POLICY "Employers can manage applications for their jobs"
  ON public.job_applications FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.job_postings jp
      WHERE jp.id = job_applications.job_id AND jp.employer_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.job_postings jp
      WHERE jp.id = job_applications.job_id AND jp.employer_id = auth.uid()
    )
  );

-- 5. JOB SEEKER PROFILES
CREATE TABLE IF NOT EXISTS public.job_seeker_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  headline TEXT,
  skills TEXT[] DEFAULT ARRAY[]::TEXT[],
  years_of_experience NUMERIC DEFAULT 0,
  preferred_categories TEXT[] DEFAULT ARRAY[]::TEXT[],
  preferred_employment_types TEXT[] DEFAULT ARRAY['full_time']::TEXT[],
  expected_pay NUMERIC,
  currency TEXT DEFAULT 'LKR',
  city TEXT,
  is_actively_looking BOOLEAN DEFAULT true,
  bio TEXT,
  resume_summary TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.job_seeker_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Job seekers can manage own profile" ON public.job_seeker_profiles;
CREATE POLICY "Job seekers can manage own profile"
  ON public.job_seeker_profiles FOR ALL
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Employers can view actively looking profiles" ON public.job_seeker_profiles;
CREATE POLICY "Employers can view actively looking profiles"
  ON public.job_seeker_profiles FOR SELECT
  TO authenticated
  USING (is_actively_looking = true);

-- 6. EDUCATION CLASSES & COURSES
CREATE TABLE IF NOT EXISTS public.education_classes (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  teacher_name TEXT NOT NULL,
  institution_name TEXT,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('Primary', 'Secondary', 'O/L', 'A/L', 'Undergraduate', 'Postgraduate', 'Vocational', 'Language', 'Professional', 'General')),
  format TEXT NOT NULL DEFAULT 'in_person' CHECK (format IN ('online', 'in_person', 'hybrid', 'one_on_one', 'group')),
  schedule_details TEXT,
  fee NUMERIC DEFAULT 0,
  fee_type TEXT DEFAULT 'monthly' CHECK (fee_type IN ('per_class', 'monthly', 'per_course', 'free')),
  currency TEXT DEFAULT 'LKR',
  max_students INT,
  enrolled_count INT DEFAULT 0,
  syllabus TEXT,
  prerequisites TEXT,
  qualifications TEXT,
  image_url TEXT,
  city TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_education_classes_provider ON public.education_classes(provider_id);
CREATE INDEX IF NOT EXISTS idx_education_classes_subject ON public.education_classes(subject);
CREATE INDEX IF NOT EXISTS idx_education_classes_level ON public.education_classes(level);
CREATE INDEX IF NOT EXISTS idx_education_classes_status ON public.education_classes(status);

ALTER TABLE public.education_classes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active classes" ON public.education_classes;
CREATE POLICY "Anyone can view active classes"
  ON public.education_classes FOR SELECT
  TO public
  USING (status = 'active' OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "Education providers can manage own classes" ON public.education_classes;
CREATE POLICY "Education providers can manage own classes"
  ON public.education_classes FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.service_providers sp
      WHERE sp.id = education_classes.provider_id AND sp.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.service_providers sp
      WHERE sp.id = education_classes.provider_id AND sp.user_id = auth.uid()
    )
  );

-- 7. EDUCATION ENROLLMENTS
CREATE TABLE IF NOT EXISTS public.education_enrollments (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES public.education_classes(id) ON DELETE CASCADE,
  student_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL,
  guardian_name TEXT,
  student_email TEXT,
  student_phone TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'waitlisted', 'declined', 'completed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_education_enrollments_class ON public.education_enrollments(class_id);
CREATE INDEX IF NOT EXISTS idx_education_enrollments_student ON public.education_enrollments(student_id);

ALTER TABLE public.education_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students can view own enrollments" ON public.education_enrollments;
CREATE POLICY "Students can view own enrollments"
  ON public.education_enrollments FOR SELECT
  TO authenticated
  USING (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students can request enrollment" ON public.education_enrollments;
CREATE POLICY "Students can request enrollment"
  ON public.education_enrollments FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Providers can manage enrollments for their classes" ON public.education_enrollments;
CREATE POLICY "Providers can manage enrollments for their classes"
  ON public.education_enrollments FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.education_classes ec
      JOIN public.service_providers sp ON sp.id = ec.provider_id
      WHERE ec.id = education_enrollments.class_id AND sp.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.education_classes ec
      JOIN public.service_providers sp ON sp.id = ec.provider_id
      WHERE ec.id = education_enrollments.class_id AND sp.user_id = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';
COMMIT;
