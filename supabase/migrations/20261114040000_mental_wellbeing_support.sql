-- Migration: 20261114040000_mental_wellbeing_support.sql
-- Description: Dedicated verified mental wellbeing psychoeducation & country-scoped crisis contacts,
--              plus strictly private, opt-in, user-owned reflection history with RLS and deletion support.

CREATE TABLE IF NOT EXISTS public.mental_wellbeing_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  resource_type TEXT NOT NULL CHECK (
    resource_type IN ('psychoeducation_guide', 'verified_crisis_contact')
  ),
  country_code TEXT,
  country_name TEXT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  guidance_steps TEXT[] NOT NULL DEFAULT '{}',
  when_to_seek_care TEXT,
  phone_number TEXT,
  availability_hours TEXT,
  languages_supported TEXT[] NOT NULL DEFAULT '{}',
  is_emergency_line BOOLEAN NOT NULL DEFAULT false,
  source_name TEXT NOT NULL,
  source_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'verified_clinical_source' CHECK (
    verification_status IN ('verified_clinical_source', 'pending_review', 'deprecated')
  ),
  is_verified BOOLEAN NOT NULL DEFAULT true,
  last_verified_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mwr_type ON public.mental_wellbeing_resources(resource_type);
CREATE INDEX IF NOT EXISTS idx_mwr_country ON public.mental_wellbeing_resources(country_code);
CREATE INDEX IF NOT EXISTS idx_mwr_keywords ON public.mental_wellbeing_resources USING GIN(keywords);
CREATE INDEX IF NOT EXISTS idx_mwr_verified ON public.mental_wellbeing_resources(is_verified, verification_status);

ALTER TABLE public.mental_wellbeing_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read verified mental wellbeing resources" ON public.mental_wellbeing_resources;
CREATE POLICY "Public can read verified mental wellbeing resources"
  ON public.mental_wellbeing_resources
  FOR SELECT
  TO anon, authenticated
  USING (is_verified = true AND verification_status = 'verified_clinical_source');

GRANT SELECT ON public.mental_wellbeing_resources TO anon, authenticated;
GRANT ALL ON public.mental_wellbeing_resources TO service_role;

-- Strictly private, opt-in saved mental wellbeing reflections & multi-turn conversations.
-- Never readable by anon, store admins, service providers, or other users.
CREATE TABLE IF NOT EXISTS public.mental_wellbeing_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id TEXT,
  input_mode TEXT NOT NULL CHECK (input_mode IN ('text', 'voice')),
  response_language TEXT NOT NULL CHECK (response_language IN ('en', 'si', 'ta')),
  confirmed_country_code TEXT,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'moderate_distress', 'high_risk')),
  user_reflection TEXT NOT NULL,
  support_response JSONB NOT NULL,
  conversation_messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  session_status TEXT NOT NULL DEFAULT 'active' CHECK (session_status IN ('active', 'ended')),
  consent_to_process BOOLEAN NOT NULL DEFAULT false,
  consent_to_save BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.mental_wellbeing_sessions
  ADD COLUMN IF NOT EXISTS conversation_id TEXT,
  ADD COLUMN IF NOT EXISTS conversation_messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS session_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_mws_user_id ON public.mental_wellbeing_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_mws_created_at ON public.mental_wellbeing_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mws_user_conversation ON public.mental_wellbeing_sessions(user_id, conversation_id);

ALTER TABLE public.mental_wellbeing_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own mental wellbeing sessions" ON public.mental_wellbeing_sessions;
CREATE POLICY "Users can view their own mental wellbeing sessions"
  ON public.mental_wellbeing_sessions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own consented mental wellbeing sessions" ON public.mental_wellbeing_sessions;
CREATE POLICY "Users can insert their own consented mental wellbeing sessions"
  ON public.mental_wellbeing_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND consent_to_process = true
    AND consent_to_save = true
  );

DROP POLICY IF EXISTS "Users can update their own consented mental wellbeing sessions" ON public.mental_wellbeing_sessions;
CREATE POLICY "Users can update their own consented mental wellbeing sessions"
  ON public.mental_wellbeing_sessions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND consent_to_process = true
    AND consent_to_save = true
  );

DROP POLICY IF EXISTS "Users can delete their own mental wellbeing sessions" ON public.mental_wellbeing_sessions;
CREATE POLICY "Users can delete their own mental wellbeing sessions"
  ON public.mental_wellbeing_sessions
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mental_wellbeing_sessions TO authenticated;
GRANT ALL ON public.mental_wellbeing_sessions TO service_role;

-- Seed verified psychoeducation guides and verified country-scoped emergency/crisis contacts
INSERT INTO public.mental_wellbeing_resources (
  slug,
  resource_type,
  country_code,
  country_name,
  category,
  title,
  summary,
  keywords,
  guidance_steps,
  when_to_seek_care,
  phone_number,
  availability_hours,
  languages_supported,
  is_emergency_line,
  source_name,
  source_url,
  verification_status,
  is_verified
) VALUES
(
  'lk-nimh-1926',
  'verified_crisis_contact',
  'LK',
  'Sri Lanka',
  'crisis_helpline',
  'National Mental Health Helpline (NIMH Sri Lanka)',
  'Free, confidential 24/7 mental health support operated through Sri Lanka’s National Institute of Mental Health and Ministry of Health.',
  ARRAY['crisis', 'suicide', 'distress', 'mental health', 'helpline', 'sri lanka', '1926'],
  ARRAY['Call 1926 directly from any local phone in Sri Lanka for free support.', 'Ask for Sinhala, Tamil, or English support as needed.'],
  'Call anytime you feel overwhelmed, in severe distress, or need guidance connecting with hospital mental health care in Sri Lanka.',
  '1926',
  '24 hours / 7 days (Toll-free)',
  ARRAY['Sinhala', 'Tamil', 'English'],
  true,
  'National Institute of Mental Health (NIMH) & Ministry of Health Sri Lanka',
  'https://nimh.health.gov.lk/',
  'verified_clinical_source',
  true
),
(
  'lk-suwa-seriya-1990',
  'verified_crisis_contact',
  'LK',
  'Sri Lanka',
  'emergency_services',
  '1990 Suwa Seriya Emergency Ambulance Service',
  'National pre-hospital emergency medical and ambulance dispatch service across Sri Lanka.',
  ARRAY['emergency', 'medical emergency', 'ambulance', 'self-harm', 'overdose', '1990'],
  ARRAY['Call 1990 immediately if someone is injured, in immediate medical danger, or needs urgent emergency transport to a hospital.'],
  'Use immediately when there is physical injury, poisoning/overdose, or urgent medical risk.',
  '1990',
  '24 hours / 7 days (Toll-free)',
  ARRAY['Sinhala', 'Tamil', 'English'],
  true,
  '1990 Suwa Seriya Foundation (Sri Lanka)',
  'https://www.1990.lk/',
  'verified_clinical_source',
  true
),
(
  'lk-police-emergency-119',
  'verified_crisis_contact',
  'LK',
  'Sri Lanka',
  'emergency_services',
  'Sri Lanka Police Emergency Hotline',
  'National emergency police response for immediate danger, abuse, domestic violence, or threats to personal safety.',
  ARRAY['danger', 'abuse', 'violence', 'threat', 'assault', 'police', '119'],
  ARRAY['Call 119 immediately if you or someone near you is in immediate physical danger or unsafe.'],
  'Use right away for active threats, physical violence, or immediate safety risk.',
  '119',
  '24 hours / 7 days (Toll-free)',
  ARRAY['Sinhala', 'Tamil', 'English'],
  true,
  'Sri Lanka Police Emergency Services',
  'https://www.police.lk/',
  'verified_clinical_source',
  true
),
(
  'lk-cccline-1333',
  'verified_crisis_contact',
  'LK',
  'Sri Lanka',
  'crisis_helpline',
  'CCCline Telephone Counseling Service',
  'Free, confidential emotional support and suicide prevention helpline in Sri Lanka.',
  ARRAY['counseling', 'crisis', 'suicide', 'loneliness', 'emotional support', '1333'],
  ARRAY['Call 1333 to speak confidentially with a trained crisis telephone counselor in Sri Lanka.'],
  'Reach out whenever you feel hopeless, isolated, or need a compassionate person to talk with.',
  '1333',
  '24 hours / 7 days (Toll-free)',
  ARRAY['Sinhala', 'Tamil', 'English'],
  false,
  'CCC Foundation Sri Lanka',
  'https://cccfoundation.org.au/cccline/',
  'verified_clinical_source',
  true
),
(
  'lk-sumithrayo',
  'verified_crisis_contact',
  'LK',
  'Sri Lanka',
  'emotional_support',
  'Sri Lanka Sumithrayo (Colombo Center)',
  'Befriending and confidential emotional support for individuals experiencing distress or despair.',
  ARRAY['emotional support', 'loneliness', 'despair', 'sumithrayo', 'befrienders'],
  ARRAY['Call +94 11 268 2535 during operating hours, or contact 1926 / 1333 if outside center hours.'],
  'Helpful when you want non-judgmental emotional listening. Use 1926, 1990, or 119 for 24/7 urgent emergencies.',
  '+94 11 268 2535',
  'Daily operating hours (check center schedule; 1926/1990 are 24/7)',
  ARRAY['Sinhala', 'Tamil', 'English'],
  false,
  'Sri Lanka Sumithrayo (Befrienders Worldwide member)',
  'https://srilankasumithrayo.lk/',
  'verified_clinical_source',
  true
),
(
  'us-988-lifeline',
  'verified_crisis_contact',
  'US',
  'United States',
  'crisis_helpline',
  '988 Suicide & Crisis Lifeline',
  'Free, confidential 24/7 crisis support across the United States via call or text.',
  ARRAY['crisis', 'suicide', '988', 'us'],
  ARRAY['Call or text 988 anytime for free, confidential support from a trained crisis counselor.', 'Call 911 if there is immediate physical danger or medical emergency.'],
  'Contact 988 right away during emotional crisis or suicidal distress, or 911 for immediate danger.',
  '988',
  '24 hours / 7 days (Toll-free)',
  ARRAY['English', 'Spanish'],
  true,
  'SAMHSA / 988 Suicide & Crisis Lifeline',
  'https://988lifeline.org/',
  'verified_clinical_source',
  true
),
(
  'us-911-emergency',
  'verified_crisis_contact',
  'US',
  'United States',
  'emergency_services',
  'United States Emergency Services (911)',
  'Immediate police, ambulance, and fire emergency dispatch across the United States.',
  ARRAY['emergency', 'danger', '911', 'medical'],
  ARRAY['Dial 911 or go to the nearest hospital emergency department immediately.'],
  'Use for immediate life-safety threats, medical emergencies, or active danger.',
  '911',
  '24 hours / 7 days',
  ARRAY['English', 'Interpreter support available'],
  true,
  'United States Emergency Services',
  NULL,
  'verified_clinical_source',
  true
),
(
  'gb-nhs-111-mh',
  'verified_crisis_contact',
  'GB',
  'United Kingdom',
  'crisis_helpline',
  'NHS 111 Mental Health Services & 999 Emergency',
  '24/7 urgent mental health support in the UK through NHS 111 (Mental Health option) and Samaritans 116 123; call 999 for immediate emergencies.',
  ARRAY['uk', 'nhs', '111', '999', '116 123', 'crisis'],
  ARRAY['Call 111 and select the mental health option for urgent NHS mental health support.', 'Call 116 123 (Samaritans) for 24/7 free listening support.', 'Call 999 or visit A&E immediately if you or someone else is in immediate danger.'],
  'Use 999 or A&E for immediate safety emergencies; use NHS 111 or 116 123 for urgent mental health crisis support.',
  '111',
  '24 hours / 7 days (Free)',
  ARRAY['English'],
  true,
  'NHS England & Samaritans UK',
  'https://www.nhs.uk/nhs-services/mental-health-services/',
  'verified_clinical_source',
  true
),
(
  'in-telemanas-14416',
  'verified_crisis_contact',
  'IN',
  'India',
  'crisis_helpline',
  'Tele-MANAS National Mental Health Helpline',
  '24/7 toll-free government mental health tele-counseling across India (and 112 for national emergency response).',
  ARRAY['india', 'tele-manas', '14416', '112', 'crisis'],
  ARRAY['Call 14416 (or 1800-891-4416) for free 24/7 multilingual mental health support in India.', 'Call 112 immediately for urgent physical safety or medical emergencies.'],
  'Call 14416 for distress or crisis counseling; call 112 or visit a hospital emergency room for immediate physical danger.',
  '14416',
  '24 hours / 7 days (Toll-free)',
  ARRAY['English', 'Tamil', 'Hindi', 'Regional languages'],
  true,
  'Ministry of Health & Family Welfare, Government of India',
  'https://telemanas.mohfw.gov.in/',
  'verified_clinical_source',
  true
),
(
  'au-lifeline-131114',
  'verified_crisis_contact',
  'AU',
  'Australia',
  'crisis_helpline',
  'Lifeline Australia (13 11 14) & 000 Emergency',
  '24/7 confidential crisis support and suicide prevention across Australia.',
  ARRAY['australia', 'lifeline', '13 11 14', '000', 'crisis'],
  ARRAY['Call 13 11 14 anytime for 24/7 crisis support.', 'Call 000 immediately if life is in danger.'],
  'Call 000 for immediate physical emergencies; call 13 11 14 for emotional crisis support.',
  '13 11 14',
  '24 hours / 7 days',
  ARRAY['English'],
  true,
  'Lifeline Australia',
  'https://www.lifeline.org.au/',
  'verified_clinical_source',
  true
),
(
  'ca-988-crisis',
  'verified_crisis_contact',
  'CA',
  'Canada',
  'crisis_helpline',
  '988 Suicide Crisis Helpline (Canada)',
  'Free, confidential 24/7 trauma-informed suicide crisis support across Canada (call 911 for immediate physical emergencies).',
  ARRAY['canada', '988', '911', 'crisis'],
  ARRAY['Call or text 988 anytime across Canada for bilingual support.', 'Call 911 or visit the nearest emergency department if there is immediate physical danger.'],
  'Reach 988 for crisis counseling or 911 for immediate emergency care.',
  '988',
  '24 hours / 7 days (Toll-free)',
  ARRAY['English', 'French'],
  true,
  'Public Health Agency of Canada / 988 Canada',
  'https://988.ca/',
  'verified_clinical_source',
  true
),
(
  'sg-sos-1767',
  'verified_crisis_contact',
  'SG',
  'Singapore',
  'crisis_helpline',
  'Samaritans of Singapore (SOS 1767) & 995/999',
  '24/7 confidential emotional support and suicide prevention hotline in Singapore.',
  ARRAY['singapore', 'sos', '1767', '995', '999', 'crisis'],
  ARRAY['Call 1767 anytime for 24/7 confidential emotional crisis support.', 'Call 995 (Ambulance) or 999 (Police) if anyone is in immediate danger.'],
  'Use 995/999 for immediate danger; use 1767 for urgent emotional support.',
  '1767',
  '24 hours / 7 days (Toll-free)',
  ARRAY['English', 'Tamil', 'Malay', 'Mandarin'],
  true,
  'Samaritans of Singapore (SOS)',
  'https://www.sos.org.sg/',
  'verified_clinical_source',
  true
),
(
  'who-grounding-stress',
  'psychoeducation_guide',
  NULL,
  'Global',
  'stress_grounding',
  'Grounding & Unhooking During Intense Stress or Overwhelm',
  'Practical, low-risk grounding techniques from the World Health Organization’s Doing What Matters in Times of Stress guide to help steady your body during acute overwhelm.',
  ARRAY['stress', 'overwhelmed', 'panic', 'anxious', 'anxiety', 'racing thoughts', 'fear', 'nervous', 'panic attack', 'tension', 'breath'],
  ARRAY[
    'Slow your breathing gently: breathe in comfortably through your nose for 4 seconds, pause briefly, and exhale slowly for 6 seconds.',
    'Notice and name 5 things you can see right now, 4 things you can physically feel (such as your feet flat on the floor), and 3 sounds around you.',
    'Drop your shoulders and press your feet firmly into the ground while reminding yourself where you are in the present moment.',
    'Focus on one small, safe action for the next 10 minutes—such as drinking a glass of water or stepping into a quiet space.'
  ],
  'If intense panic or anxiety persists for weeks, disrupts daily functioning, or feels unmanageable, please consult a qualified physician, counselor, or licensed mental health professional.',
  NULL,
  NULL,
  ARRAY['English', 'Sinhala', 'Tamil'],
  false,
  'World Health Organization (WHO) — Doing What Matters in Times of Stress',
  'https://www.who.int/publications/i/item/9789240003927',
  'verified_clinical_source',
  true
),
(
  'who-low-mood-activation',
  'psychoeducation_guide',
  NULL,
  'Global',
  'low_mood',
  'Supporting Yourself Through Persistent Sadness or Low Energy',
  'Evidence-informed self-care and gentle behavioral activation steps aligned with WHO mhGAP mental wellbeing guidance for low mood and exhaustion.',
  ARRAY['sad', 'depressed', 'depression', 'hopeless', 'empty', 'tired', 'no energy', 'crying', 'unmotivated', 'burnout', 'exhausted'],
  ARRAY[
    'Keep one tiny, achievable anchor in your day—such as washing your face, eating a simple meal, or stepping outside into natural daylight for 5–10 minutes.',
    'Avoid isolating completely: reach out to one trusted friend, family member, or community elder with a brief message—even if you do not feel like explaining everything.',
    'Break overwhelming responsibilities into the smallest single step rather than judging yourself for low energy.',
    'Be gentle with self-criticism; heavy emotions and exhaustion do not mean personal failure.'
  ],
  'If low mood, loss of interest, or sleep/appetite changes last longer than 2 weeks, or if thoughts of hopelessness escalate, seek an assessment from a licensed doctor or mental health professional.',
  NULL,
  NULL,
  ARRAY['English', 'Sinhala', 'Tamil'],
  false,
  'World Health Organization (WHO) — mhGAP Intervention Guide Psychoeducation',
  'https://www.who.int/teams/mental-health-and-substance-use/treatment-care/mental-health-gap-action-programme',
  'verified_clinical_source',
  true
),
(
  'who-sleep-wind-down',
  'psychoeducation_guide',
  NULL,
  'Global',
  'sleep_stress',
  'Calming Nighttime Worry & Restoring Gentle Sleep Routines',
  'Non-pharmacological sleep-hygiene and worry-containment practices grounded in WHO and NHS clinical guidance.',
  ARRAY['sleep', 'insomnia', 'cant sleep', 'nightmare', 'awake', 'night', 'worry', 'overthinking'],
  ARRAY[
    'Keep a steady wake-up time even after a difficult night rather than forcing sleep early.',
    'If racing thoughts keep you awake for more than 20 minutes, sit up briefly in dim light and write worrying thoughts onto paper to revisit tomorrow.',
    'Pause heavy news, conflict messages, and stimulating screens 45–60 minutes before bed.',
    'Try a slow progressive muscle release from your jaw and shoulders down to your hands and feet.'
  ],
  'Speak with a qualified healthcare clinician if poor sleep persists for several weeks or causes daytime distress or safety concerns.',
  NULL,
  NULL,
  ARRAY['English', 'Sinhala', 'Tamil'],
  false,
  'NHS Every Mind Matters / WHO Sleep & Stress Psychoeducation',
  'https://www.nhs.uk/every-mind-matters/mental-health-issues/sleep/',
  'verified_clinical_source',
  true
),
(
  'who-grief-loneliness-connection',
  'psychoeducation_guide',
  NULL,
  'Global',
  'grief_loneliness',
  'Navigating Grief, Loss, Loneliness & Major Life Changes',
  'Compassionate, clinician-reviewed support principles for bereavement, separation, financial shock, and social isolation.',
  ARRAY['grief', 'loss', 'died', 'lonely', 'alone', 'breakup', 'heartbreak', 'family problem', 'financial stress', 'job loss', 'divorce'],
  ARRAY[
    'Allow grief and disappointment to move at their own pace without forcing yourself to feel better immediately.',
    'Lean on safe social anchors—sharing a quiet meal, a walk, or a phone call with a trusted relative, friend, or community support group.',
    'Prioritize basic physical care (hydration, regular food, rest) during periods of shock or bereavement.',
    'Consider structured support groups or licensed counseling where you can process loss safely.'
  ],
  'If grief or loneliness leaves you feeling unsafe or unable to care for daily needs, please connect promptly with a licensed counselor, family doctor, or local support line.',
  NULL,
  NULL,
  ARRAY['English', 'Sinhala', 'Tamil'],
  false,
  'WHO Mental Health & Psychosocial Support (MHPSS) / NHS Bereavement Support',
  'https://www.who.int/health-topics/mental-health',
  'verified_clinical_source',
  true
)
ON CONFLICT (slug) DO UPDATE SET
  resource_type = EXCLUDED.resource_type,
  country_code = EXCLUDED.country_code,
  country_name = EXCLUDED.country_name,
  category = EXCLUDED.category,
  title = EXCLUDED.title,
  summary = EXCLUDED.summary,
  keywords = EXCLUDED.keywords,
  guidance_steps = EXCLUDED.guidance_steps,
  when_to_seek_care = EXCLUDED.when_to_seek_care,
  phone_number = EXCLUDED.phone_number,
  availability_hours = EXCLUDED.availability_hours,
  languages_supported = EXCLUDED.languages_supported,
  is_emergency_line = EXCLUDED.is_emergency_line,
  source_name = EXCLUDED.source_name,
  source_url = EXCLUDED.source_url,
  verification_status = EXCLUDED.verification_status,
  is_verified = EXCLUDED.is_verified,
  updated_at = now();
