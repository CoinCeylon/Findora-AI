-- =========================================================================
-- Findora AI: Shared Provider & Marketplace Service Categories
-- Migration: 20261108030000_unify_shared_service_categories.sql
-- Synchronizes all provider registration categories with Explore Local Shelves
-- =========================================================================

BEGIN;

-- 1. Ensure taxonomy_categories table exists with flexible group names
CREATE TABLE IF NOT EXISTS public.taxonomy_categories (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES public.taxonomy_categories(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_si TEXT,
  name_ta TEXT,
  group_name TEXT NOT NULL,
  icon TEXT DEFAULT 'Briefcase',
  is_enabled BOOLEAN DEFAULT true,
  sort_order INT DEFAULT 0,
  allowed_roles TEXT[] DEFAULT ARRAY['service_provider'],
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Drop older check constraint if present so modern descriptive group names are supported
ALTER TABLE public.taxonomy_categories DROP CONSTRAINT IF EXISTS taxonomy_categories_group_name_check;

CREATE INDEX IF NOT EXISTS idx_taxonomy_categories_parent ON public.taxonomy_categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_taxonomy_categories_group ON public.taxonomy_categories(group_name);
CREATE INDEX IF NOT EXISTS idx_taxonomy_categories_enabled ON public.taxonomy_categories(is_enabled);
CREATE INDEX IF NOT EXISTS idx_taxonomy_categories_slug ON public.taxonomy_categories(slug);

-- Enable RLS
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

-- 2. Seed / Upsert all shared provider service categories
-- Preserves existing records and updates names, icons, groups, and enabled state
INSERT INTO public.taxonomy_categories (id, slug, name, name_si, name_ta, group_name, icon, is_enabled, sort_order, allowed_roles, description)
VALUES
  -- Retail Store Accounts
  ('cat_retail', 'store', 'Retail Store Products', 'සිල්ලර වෙළඳසැල් භාණ්ඩ', 'சில்லறை கடை பொருட்கள்', 'Retail', 'ShoppingBag', true, 0, ARRAY['store_admin'], 'Physical brick-and-mortar stores selling retail products, groceries, and shelf inventory'),

  -- Logistics & Transport
  ('cat_delivery', 'delivery', 'Delivery & Courier Logistics', 'බෙදාහැරීම් සහ කුරියර් ප්‍රවාහන', 'டெலிவரி மற்றும் கூரியர்', 'Logistics', 'Truck', true, 1, ARRAY['service_provider'], 'Motorbike couriers, van dispatch, freight delivery, and parcel transport'),

  -- Technical & Repairs
  ('cat_mechanic', 'mechanic', 'Motor Mechanic & Vehicle Repair', 'මෝටර් රථ කාර්මික හා අලුත්වැඩියා', 'மோட்டார் மெக்கானிக் பழுதுபார்ப்பு', 'Technical', 'Wrench', true, 2, ARRAY['service_provider'], 'Automotive and motorcycle repair, roadside emergency mobile dispatch, tune-ups'),

  -- Tourism & Exploration
  ('cat_guide', 'guide', 'Tour Guide & Travel Planner', 'සංචාරක මගපෙන්වන්නන් සහ සැලසුම්කරුවන්', 'சுற்றுலா வழிகாட்டி மற்றும் திட்டமிடுபவர்', 'Tourism', 'Compass', true, 3, ARRAY['service_provider'], 'Certified tourist guides, wildlife safari drivers, cultural excursions, and custom travel itineraries'),

  -- Healthcare & Medicine
  ('cat_ayurvedic', 'ayurvedic', 'Ayurveda & Traditional Healthcare', 'ආයුර්වේද සහ පාරම්පරික වෛද්‍ය සේවා', 'ஆயுர்வேதம் மற்றும் பாரம்பரிய சுகாதாரம்', 'Healthcare', 'HeartHandshake', true, 4, ARRAY['service_provider'], 'Registered Ayurvedic physicians, herbal wellness dispensaries, and traditional therapeutic consultations'),
  ('cat_pharmacy', 'pharmacy', 'Pharmacy & Medicine Shop', 'ඖෂධහල් සහ සුවතා අලෙවිසැල්', 'மருந்தகம் மற்றும் மருத்துவ கடைகள்', 'Healthcare', 'Pill', true, 5, ARRAY['service_provider'], 'Licensed community pharmacies, prescription and OTC healthcare products, and first-aid supplies'),

  -- Hospitality & Dining
  ('cat_hospitality', 'hospitality', 'Hotel, Restaurant & Dining', 'හෝටල්, ආපනශාලා සහ නවාතැන්', 'ஹோட்டல், உணவகம் மற்றும் தங்குமிடம்', 'Hospitality', 'Utensils', true, 6, ARRAY['service_provider'], 'Restaurants, cafes, guesthouses, boutique hotels, catering, and table/room reservations'),

  -- Trades & Construction
  ('cat_carpenter', 'carpenter', 'Carpenter & Woodwork Specialist', 'වඩු කාර්මික සහ දැව නිර්මාණ', 'தச்சர் மற்றும் மரவேலை நிபுணர்', 'Trades & Construction', 'Hammer', true, 7, ARRAY['service_provider'], 'Custom furniture, teak and mara woodwork, door/window frames, cabinetry, and timber restoration'),
  ('cat_architect', 'architect', 'Chartered Architect & Design', 'ගෘහ නිර්මාණ ශිල්පී සැලසුම් සේවා', 'பட்டய கட்டடக் கலைஞர் மற்றும் வடிவமைப்பு', 'Trades & Construction', 'Compass', true, 8, ARRAY['service_provider'], 'Chartered architectural design, residential floor plans, interior concepts, and municipal approvals'),
  ('cat_engineer', 'engineer', 'Chartered Engineering Consultation', 'ඉංජිනේරු උපදේශනය සහ සහතිකකරණය', 'பொறியியல் ஆலோசனை மற்றும் சான்றிதழ்', 'Trades & Construction', 'Cpu', true, 9, ARRAY['service_provider'], 'Civil, structural, electrical, and MEP engineering consultation, site supervision, and structural certifications'),
  ('cat_labour', 'labour', 'General Labour & Workforce', 'සාමාන්‍ය ශ්‍රමික සහ ඉදිකිරීම් ශ්‍රම සේවා', 'பொது தொழிலாளர் மற்றும் வேலைப்படை', 'Trades & Construction', 'HardHat', true, 10, ARRAY['service_provider'], 'Skilled and general workforce, masonry helpers, site clearance, loading, unloading, and maintenance crews'),
  ('cat_other', 'other', 'Other Professional Services & Trades', 'වෙනත් වෘත්තීය සේවා සහ කාර්මික ශිල්පීන්', 'பிற தொழில்முறை சேவைகள் மற்றும் கைவினைஞர்கள்', 'Trades & Construction', 'Briefcase', true, 11, ARRAY['service_provider'], 'Specialized independent contractors, technicians, consultants, and verified local professionals'),

  -- Personal Care & Grooming
  ('cat_beauty_parlour', 'beauty_parlour', 'Beauty Parlour & Bridal Dressing', 'රූපලාවන්‍යාගාර සහ මනාලියන් හැඩගැන්වීම්', 'அழகு நிலையம் மற்றும் மணமகள் அலங்காரம்', 'Personal Care', 'Sparkles', true, 12, ARRAY['service_provider'], 'Women’s beauty care, bridal dressing, facials, skin wellness, mehndi art, and home appointments'),
  ('cat_salon', 'salon', 'Hair & Grooming Salon', 'කොණ්ඩා මෝස්තර සහ පිරිමි සැලූන්', 'முடி திருத்தகம் மற்றும் சீர்ப்படுத்தும் சலூன்', 'Personal Care', 'Scissors', true, 13, ARRAY['service_provider'], 'Professional hair cutting, styling, grooming, beard styling, hair coloring, and salon treatments'),

  -- Education & Tutoring
  ('cat_tutor', 'tutor', 'Teacher / Individual Tutor', 'ගුරුවරුන් සහ පුද්ගලික උපකාරක පන්ති', 'ஆசிரியர் மற்றும் தனிப்பட்ட பயிற்றுவிப்பாளர்', 'Education', 'GraduationCap', true, 20, ARRAY['educational_provider'], 'Qualified educators and private tutors offering 1-on-1, small group, exam prep, or subject tutoring'),
  ('cat_institute', 'institute', 'Study Institute & Training Centre', 'උසස් අධ්‍යාපන සහ වෘත්තීය ආයතන', 'கல்வி நிறுவனம் மற்றும் பயிற்சி மையம்', 'Education', 'BookOpen', true, 21, ARRAY['educational_provider'], 'Educational academies, tuition institutes, vocational schools, language labs, and test-prep centres'),
  ('cat_edu_tutor_maths', 'tutor_maths', 'Mathematics Tuition (O/L & A/L)', 'ගණිතය උපකාරක පන්ති', 'கணித பயிற்சி வகுப்புகள்', 'Education', 'GraduationCap', true, 22, ARRAY['educational_provider'], 'O/L and A/L Combined Mathematics, Pure Maths, Applied Maths, and school syllabus tutoring'),
  ('cat_edu_tutor_science', 'tutor_science', 'Science & Biology/Physics/Chemistry', 'විද්‍යාව / භෞතික / රසායනික / ජීව', 'அறிவியல் / இயற்பியல் / வேதியியல்', 'Education', 'GraduationCap', true, 23, ARRAY['educational_provider'], 'Physics, Chemistry, Biology, and general secondary science education'),
  ('cat_edu_tutor_lang', 'tutor_languages', 'English & Foreign Language Training', 'ඉංග්‍රීසි සහ විදේශ භාෂා පුහුණුව', 'ஆங்கிலம் மற்றும் மொழி பயிற்சி', 'Education', 'BookOpen', true, 24, ARRAY['educational_provider'], 'Spoken English, IELTS, Japanese, Korean, French, and professional communication'),
  ('cat_edu_tech', 'tech_coding', 'Coding, Software & IT Academy', 'තොරතුරු තාක්ෂණය සහ පරිගණක පුහුණු', 'மென்பொருள் மற்றும் தகவல் தொழில்நுட்பம்', 'Education', 'Cpu', true, 25, ARRAY['educational_provider'], 'Web development, Python, mobile app engineering, robotics, and IT literacy'),

  -- Jobs & Hiring
  ('cat_employer', 'employer', 'Employer / Hiring Organization', 'සේවා යෝජකයන් සහ බඳවාගැනීම්', 'முதலாளிகள் மற்றும் ஆட்சேர்ப்பு', 'Jobs & Hiring', 'Building2', true, 30, ARRAY['employer'], 'Verified local companies and contractors posting open job roles, tracking candidates, and recruiting talent'),
  ('cat_job_tech', 'job_tech', 'Technology & Software Roles', 'තොරතුරු තාක්ෂණ රැකියා', 'தகவல் தொழில்நுட்ப வேலைகள்', 'Jobs & Hiring', 'Building2', true, 31, ARRAY['employer', 'job_seeker'], 'Software engineering, design, data entry, tech support, and IT operations vacancies'),
  ('cat_job_retail', 'job_retail', 'Retail, Cashier & Store Operations', 'වෙළඳසැල් සහ අලෙවි රැකියා', 'சில்லறை மற்றும் விற்பனை வேலைகள்', 'Jobs & Hiring', 'Building2', true, 32, ARRAY['employer', 'job_seeker'], 'Store managers, shop assistants, inventory clerks, warehouse hands, and cashiers'),
  ('cat_job_trades', 'job_trades', 'Trades, Construction & Mechanics', 'කාර්මික හා ඉදිකිරීම් රැකියා', 'கட்டுமானம் மற்றும் கைவினை வேலைகள்', 'Jobs & Hiring', 'HardHat', true, 33, ARRAY['employer', 'job_seeker'], 'Masons, electricians, carpenters, plumbers, site supervisors, and motor mechanics'),
  ('cat_job_hospitality', 'job_hospitality', 'Hospitality, Chefs & Restaurant Staff', 'ආපනශාලා සහ හෝටල් සේවා රැකියා', 'ஹோட்டல் மற்றும் விருந்தோம்பல் வேலைகள்', 'Jobs & Hiring', 'Utensils', true, 34, ARRAY['employer', 'job_seeker'], 'Cooks, executive chefs, waiters, housekeepers, front-desk staff, and baristas'),
  ('cat_job_education', 'job_education', 'Teaching, Lecturing & School Faculty', 'ගුරු සහ උපදේශක රැකියා', 'ஆசிரியர் மற்றும் கல்வி வேலைகள்', 'Jobs & Hiring', 'GraduationCap', true, 35, ARRAY['employer', 'job_seeker'], 'Preschool teachers, school faculty, tuition assistants, lecturers, and academic demonstrators')
ON CONFLICT (id) DO UPDATE SET
  slug = EXCLUDED.slug,
  name = EXCLUDED.name,
  name_si = EXCLUDED.name_si,
  name_ta = EXCLUDED.name_ta,
  group_name = EXCLUDED.group_name,
  icon = EXCLUDED.icon,
  is_enabled = EXCLUDED.is_enabled,
  sort_order = EXCLUDED.sort_order,
  allowed_roles = EXCLUDED.allowed_roles,
  description = EXCLUDED.description,
  updated_at = NOW();

NOTIFY pgrst, 'reload schema';
COMMIT;
