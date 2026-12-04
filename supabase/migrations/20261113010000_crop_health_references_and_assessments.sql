-- Migration: 20261113010000_crop_health_references_and_assessments.sql
-- Description: Dedicated, normalized verified agricultural disease & crop health reference knowledge base
--              plus consent-gated crop health assessment summary logs (strictly separated from human health and traditional medicine tables).

CREATE TABLE IF NOT EXISTS public.crop_disease_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  crop_name TEXT NOT NULL,
  crop_aliases TEXT[] NOT NULL DEFAULT '{}',
  condition_name TEXT NOT NULL,
  scientific_or_causal_agent TEXT,
  condition_type TEXT NOT NULL CHECK (
    condition_type IN (
      'fungal',
      'bacterial',
      'viral',
      'pest',
      'nutrient_deficiency',
      'environmental_stress'
    )
  ),
  affected_parts TEXT[] NOT NULL DEFAULT '{}',
  symptom_keywords TEXT[] NOT NULL DEFAULT '{}',
  diagnostic_indicators TEXT NOT NULL,
  cultural_and_ipm_practices TEXT[] NOT NULL DEFAULT '{}',
  verified_active_ingredients TEXT[] NOT NULL DEFAULT '{}',
  verified_supply_categories TEXT[] NOT NULL DEFAULT '{}',
  safety_and_ppe_notes TEXT NOT NULL,
  extension_referral_note TEXT NOT NULL,
  source_citation TEXT NOT NULL,
  source_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'verified_extension' CHECK (
    verification_status IN ('verified_extension', 'pending_review', 'deprecated')
  ),
  is_verified_reference BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cdr_crop_name ON public.crop_disease_references(crop_name);
CREATE INDEX IF NOT EXISTS idx_cdr_condition_type ON public.crop_disease_references(condition_type);
CREATE INDEX IF NOT EXISTS idx_cdr_crop_aliases ON public.crop_disease_references USING GIN(crop_aliases);
CREATE INDEX IF NOT EXISTS idx_cdr_symptom_keywords ON public.crop_disease_references USING GIN(symptom_keywords);
CREATE INDEX IF NOT EXISTS idx_cdr_verified_status ON public.crop_disease_references(verification_status, is_verified_reference);

ALTER TABLE public.crop_disease_references ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read verified crop disease references" ON public.crop_disease_references;
CREATE POLICY "Public can read verified crop disease references"
  ON public.crop_disease_references
  FOR SELECT
  TO anon, authenticated
  USING (is_verified_reference = true AND verification_status = 'verified_extension');

GRANT SELECT ON public.crop_disease_references TO anon, authenticated;
GRANT ALL ON public.crop_disease_references TO service_role;

-- Consent-gated metadata assessment log (never stores raw user crop images)
CREATE TABLE IF NOT EXISTS public.crop_health_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  crop_input TEXT,
  likely_crop TEXT,
  affected_part TEXT,
  symptom_description TEXT,
  confidence_level TEXT,
  is_inconclusive BOOLEAN NOT NULL DEFAULT false,
  matched_reference_ids UUID[] NOT NULL DEFAULT '{}',
  location_city TEXT,
  location_country TEXT,
  consent_given BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cha_user_id ON public.crop_health_assessments(user_id);
CREATE INDEX IF NOT EXISTS idx_cha_created_at ON public.crop_health_assessments(created_at DESC);

ALTER TABLE public.crop_health_assessments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own crop health assessments" ON public.crop_health_assessments;
CREATE POLICY "Users can view their own crop health assessments"
  ON public.crop_health_assessments
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own consented crop health assessments" ON public.crop_health_assessments;
CREATE POLICY "Users can insert their own consented crop health assessments"
  ON public.crop_health_assessments
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND consent_given = true);

GRANT SELECT, INSERT ON public.crop_health_assessments TO authenticated;
GRANT ALL ON public.crop_health_assessments TO service_role;

-- Seed verified agricultural extension records (Department of Agriculture Sri Lanka, IRRI, CRI, CABI Plantwise, FAO)
INSERT INTO public.crop_disease_references (
  slug,
  crop_name,
  crop_aliases,
  condition_name,
  scientific_or_causal_agent,
  condition_type,
  affected_parts,
  symptom_keywords,
  diagnostic_indicators,
  cultural_and_ipm_practices,
  verified_active_ingredients,
  verified_supply_categories,
  safety_and_ppe_notes,
  extension_referral_note,
  source_citation,
  source_url,
  verification_status,
  is_verified_reference
) VALUES
(
  'rice-blast',
  'Rice / Paddy',
  ARRAY['rice', 'paddy', 'oryza sativa', 'vee', 'nel'],
  'Rice Blast (Leaf & Neck Blast)',
  'Magnaporthe oryzae (Pyricularia oryzae)',
  'fungal',
  ARRAY['leaf', 'collar', 'neck', 'panicle', 'node'],
  ARRAY['spindle', 'diamond', 'lesion', 'gray center', 'brown margin', 'blast', 'neck rot', 'leaf spot', 'necrotic'],
  'Diamond- or spindle-shaped lesions with whitish-to-gray centers and dark brown or reddish-brown borders on leaves; dark necrotic rotting at the panicle base (neck blast) causing empty chaffy grains.',
  ARRAY[
    'Plant DOA-recommended blast-resistant rice varieties suited to the agro-ecological zone.',
    'Avoid excessive nitrogen fertilizer top-dressing, which increases succulent leaf susceptibility.',
    'Maintain uniform water management and avoid prolonged field drought stress.',
    'Remove infected crop stubble and weed hosts along bunds after harvest.'
  ],
  ARRAY['Tricyclazole', 'Isoprothiolane', 'Azoxystrobin', 'Carbendazim'],
  ARRAY['fungicide', 'rice fungicide', 'tricyclazole', 'azoxystrobin'],
  'If chemical control is confirmed necessary, use only products registered locally for paddy blast. Follow the exact label rate, pre-harvest interval, and wear chemical-resistant gloves, mask, goggles, and protective clothing.',
  'Severe leaf or neck blast can cause major yield loss. Consult your local Department of Agriculture (DOA) Agricultural Instructor or call 1920 Krushi Advisory before spraying.',
  'Department of Agriculture Sri Lanka (RRDI Batalagoda) / IRRI Rice Knowledge Bank',
  'https://www.knowledgebank.irri.org/training/fact-sheets/pest-management/diseases/item/blast-leaf-collar',
  'verified_extension',
  true
),
(
  'rice-brown-spot',
  'Rice / Paddy',
  ARRAY['rice', 'paddy', 'oryza sativa', 'vee', 'nel'],
  'Rice Brown Spot',
  'Bipolaris oryzae (Cochliobolus miyabeanus)',
  'fungal',
  ARRAY['leaf', 'sheath', 'grain', 'coleoptile'],
  ARRAY['oval brown spot', 'yellow halo', 'sesame spot', 'brown lesion', 'nutrient stress', 'discolored grain'],
  'Circular to oval dark-brown lesions (sesame-seed appearance) often surrounded by a yellow halo on leaves, frequently associated with soil potassium/silicon deficiency or water stress.',
  ARRAY[
    'Address underlying soil nutrient deficiencies (especially potassium, phosphorus, and silicon) and ensure balanced fertilization.',
    'Use healthy certified seed or recommended warm-water/fungicide seed treatment before sowing.',
    'Maintain consistent irrigation rather than alternating wet-dry drought stress.',
    'Incorporate rice straw or compost properly to improve soil fertility.'
  ],
  ARRAY['Mancozeb', 'Propiconazole', 'Azoxystrobin', 'Copper hydroxide'],
  ARRAY['fungicide', 'mancozeb', 'potassium fertilizer', 'muriate of potash'],
  'Chemical seed or foliar treatment should follow registered local labels, PPE guidelines (gloves, mask, eye protection), and water-source buffer precautions.',
  'Because Brown Spot strongly signals soil nutrient or water stress, request soil nutrient advice from your local Agricultural Instructor (DOA) or 1920 helpline.',
  'IRRI Rice Knowledge Bank / Department of Agriculture Sri Lanka',
  'https://www.knowledgebank.irri.org/training/fact-sheets/pest-management/diseases/item/brown-spot',
  'verified_extension',
  true
),
(
  'tomato-early-blight',
  'Tomato',
  ARRAY['tomato', 'thakkali', 'thakkali', 'solanum lycopersicum'],
  'Tomato Early Blight',
  'Alternaria solani',
  'fungal',
  ARRAY['older leaf', 'leaf', 'stem', 'fruit'],
  ARRAY['concentric rings', 'target board', 'bullseye', 'lower leaf', 'yellowing', 'brown spot', 'defoliation'],
  'Dark brown spots with distinct concentric "target-board" rings starting on older lower leaves, accompanied by surrounding yellow tissue and gradual upward defoliation.',
  ARRAY[
    'Prune heavily infected lower leaves cleanly and dispose of them away from the field (do not compost diseased foliage).',
    'Mulch soil surface to prevent soil-borne spore splash onto lower leaves during rain or overhead watering.',
    'Avoid overhead irrigation in the late afternoon; water at the root zone in the morning.',
    'Rotate away from solanaceous crops (tomato, potato, chili, brinjal) for at least 2–3 seasons.'
  ],
  ARRAY['Mancozeb', 'Chlorothalonil', 'Copper oxychloride', 'Copper hydroxide', 'Azoxystrobin'],
  ARRAY['fungicide', 'copper fungicide', 'mancozeb', 'chlorothalonil'],
  'Always read registered fungicide labels for crop eligibility, pre-harvest intervals on fruiting tomatoes, and wear protective gloves, mask, and eye protection.',
  'Confirm disease progression with a local extension officer or agronomist if stem collar lesions or fruit rot appear.',
  'CABI Plantwise Knowledge Bank / FAO Integrated Pest Management',
  'https://www.plantwise.org/KnowledgeBank/',
  'verified_extension',
  true
),
(
  'tomato-potato-late-blight',
  'Tomato & Potato',
  ARRAY['tomato', 'potato', 'thakkali', 'ala', 'solanum lycopersicum', 'solanum tuberosum'],
  'Late Blight',
  'Phytophthora infestans',
  'fungal',
  ARRAY['leaf', 'stem', 'fruit', 'tuber'],
  ARRAY['water-soaked', 'greasy lesion', 'white mold underside', 'rapid wilting', 'dark brown blotch', 'black stem'],
  'Irregular pale-green to dark water-soaked blotches on leaves and stems that expand rapidly in cool, wet, humid weather, often showing a fine white cottony ring on the leaf underside.',
  ARRAY[
    'Inspect fields daily during cool, misty, or rainy periods; rogue and destroy severely blighted plants immediately to slow spread.',
    'Improve airflow via proper plant spacing and staking; avoid excessive overhead irrigation.',
    'Use certified disease-free seed potatoes or resistant varieties where locally available.',
    'Destroy cull piles and volunteer tomato/potato plants after harvest.'
  ],
  ARRAY['Mancozeb', 'Metalaxyl-M + Mancozeb', 'Cymoxanil', 'Copper hydroxide'],
  ARRAY['fungicide', 'copper fungicide', 'mancozeb'],
  'Late blight spreads rapidly; rotate fungicide modes of action per local resistance-management guidelines and strictly observe pre-harvest intervals and PPE.',
  'Contact your nearest Department of Agriculture extension center or 1920 Krushi Advisory immediately during outbreaks to avoid neighborhood-wide loss.',
  'Department of Agriculture Sri Lanka / CABI Plantwise / CIP',
  'https://www.plantwise.org/KnowledgeBank/',
  'verified_extension',
  true
),
(
  'chili-leaf-curl-complex',
  'Chili / Pepper',
  ARRAY['chili', 'chilli', 'pepper', 'capsicum', 'miris', 'milagai'],
  'Chili Leaf Curl Complex (Thrips / Mites / Viral Complex)',
  'Scirtothrips dorsalis / Polyphagotarsonemus latus / Begomovirus',
  'pest',
  ARRAY['young leaf', 'shoot', 'bud', 'leaf'],
  ARRAY['upward curl', 'downward curl', 'boat shape', 'crinkled', 'stunted', 'bronze underside', 'thrips', 'mites', 'mosaic'],
  'Upward boat-shaped curling of young leaves (typical of thrips) or downward curling with glossy/bronzed underside (broad mites), frequently combined with stunting and mosaic mottling from whitefly-transmitted virus.',
  ARRAY[
    'Monitor leaf undersides with a hand lens to distinguish thrips (elongated) from broad mites (tiny translucent) and whiteflies before selecting control.',
    'Use blue or yellow sticky traps for monitoring and reducing adult thrips and whitefly populations.',
    'Remove and safely destroy severely virus-stunted plants early so they do not act as inoculum reservoirs.',
    'Maintain weed-free field borders and avoid continuous planting next to older infested chili fields.'
  ],
  ARRAY['Neem oil / Azadirachtin', 'Abamectin', 'Sulfur', 'Spinosad', 'Imidacloprid'],
  ARRAY['neem oil', 'sticky trap', 'miticide', 'insecticide', 'sulfur'],
  'Do not spray broad-spectrum insecticides unnecessarily, as this destroys beneficial predators and worsens mite outbreaks. Use targeted miticides/botanicals strictly per label with full PPE and pollinator precautions.',
  'Because viral curl cannot be cured by sprays and thrips vs. mites need different treatments, consult a local DOA Agricultural Instructor for correct pest identification.',
  'Department of Agriculture Sri Lanka (HORDI Gannoruwa) / AVRDC World Vegetable Center',
  'https://doa.gov.lk/',
  'verified_extension',
  true
),
(
  'coconut-bud-rot',
  'Coconut',
  ARRAY['coconut', 'pol', 'thennai', 'cocos nucifera'],
  'Coconut Bud Rot',
  'Phytophthora palmivora',
  'fungal',
  ARRAY['spindle leaf', 'crown', 'bud', 'frond'],
  ARRAY['withered central leaf', 'spear leaf rot', 'yellowing spindle', 'foul smell crown', 'drooping young frond'],
  'Pale yellowing and wilting of the central unopened spear/spindle leaf, which easily pulls out with a foul-smelling soft rot at the base while older outer fronds remain green initially.',
  ARRAY[
    'Improve drainage in waterlogged coconut basins and avoid deep collar planting.',
    'For early-stage infection where the growing bud is still alive, carefully remove decayed outer tissue and apply protective crown treatment per CRI protocol.',
    'If the central growing point is completely decayed, fell and burn or deeply bury the crown to protect neighboring palms.'
  ],
  ARRAY['Copper oxychloride', 'Bordeaux mixture', 'Metalaxyl'],
  ARRAY['copper fungicide', 'fungicide', 'bordeaux'],
  'Crown work involves height hazards and concentrated copper sprays; wear gloves, eye shield, mask, and follow Coconut Research Institute safety rules.',
  'Report suspected Bud Rot immediately to your regional Coconut Development Officer (Coconut Cultivation Board / CRI Sri Lanka) for supervised palm sanitation.',
  'Coconut Research Institute (CRI) Sri Lanka / FAO',
  'https://cri.gov.lk/',
  'verified_extension',
  true
),
(
  'crop-potassium-magnesium-deficiency',
  'General Crops & Coconut',
  ARRAY['coconut', 'banana', 'rice', 'tomato', 'chili', 'general crop', 'unknown'],
  'Potassium or Magnesium Nutrient Deficiency',
  'Abiotic Nutritional Deficiency (K / Mg)',
  'nutrient_deficiency',
  ARRAY['older leaf', 'leaf margin', 'leaf tip'],
  ARRAY['marginal scorch', 'yellow leaf edge', 'interveinal yellowing', 'older leaves yellow', 'tip burn', 'orange leaflet'],
  'Uniform yellowing/browning along older leaf margins and tips (Potassium deficiency) or distinct yellow striping between green leaf veins on older leaves (Magnesium deficiency), without sunken fungal fruiting bodies or insect feeding.',
  ARRAY[
    'Collect a representative soil or leaf sample for nutrient testing before heavy fertilizer application.',
    'Apply balanced split applications of potassium (MOP/SOP) or magnesium (Kieserite / Dolomite) according to crop stage and soil pH.',
    'Incorporate organic compost and maintain moisture so roots can absorb nutrients effectively.'
  ],
  ARRAY['Muriate of Potash (MOP)', 'Dolomite', 'Magnesium sulfate / Kieserite', 'NPK Balanced Fertilizer'],
  ARRAY['fertilizer', 'potash', 'dolomite', 'micronutrient', 'compost'],
  'Avoid over-application of soluble fertilizers near water bodies or dry root zones; store dry fertilizers safely away from children and moisture.',
  'Rule out root-rot or wilt pathogens with a local Agricultural Instructor before attributing symptoms solely to nutrient deficiency.',
  'FAO Plant Nutrition Guidelines / Department of Agriculture Sri Lanka',
  'https://www.fao.org/',
  'verified_extension',
  true
),
(
  'banana-sigatoka-leaf-spot',
  'Banana',
  ARRAY['banana', 'plantain', 'kesel', 'vazhai', 'musa'],
  'Banana Sigatoka Leaf Spot (Yellow / Black Sigatoka)',
  'Pseudocercospora fijiensis / Pseudocercospora musicola',
  'fungal',
  ARRAY['leaf', 'foliage'],
  ARRAY['rusty streaks', 'reddish brown streak', 'black leaf spot', 'yellow margin', 'leaf drying', 'premature ripening'],
  'Tiny pale yellow or reddish-brown streaks parallel to leaf veins that elongate into dark brown-to-black necrotic patches with yellow halos, coalescing to dry large sections of banana leaves.',
  ARRAY[
    'De-leafing: Promptly trim heavily spotted leaves or necrotic leaf sections to reduce spore load inside the plantation.',
    'Ensure proper field drainage and weed control to lower canopy humidity.',
    'Maintain healthy potassium nutrition and optimal plant spacing.'
  ],
  ARRAY['Propiconazole', 'Mancozeb', 'Azoxystrobin', 'Horticultural mineral oil'],
  ARRAY['fungicide', 'mancozeb', 'potassium fertilizer'],
  'Rotate systemic and protectant fungicides as advised by local extension services and follow pre-harvest intervals and PPE requirements.',
  'Consult your regional DOA officer to distinguish Black Sigatoka from Fusarium Wilt (Panama disease), as Fusarium causes internal pseudostem vascular browning and cannot be sprayed away.',
  'DOA Sri Lanka / Bioversity International / CABI Plantwise',
  'https://www.plantwise.org/KnowledgeBank/',
  'verified_extension',
  true
),
(
  'cucurbit-okra-powdery-mildew',
  'Cucurbits, Okra & Beans',
  ARRAY['cucumber', 'pumpkin', 'gourd', 'melon', 'okra', 'bandakka', 'beans', 'chili', 'tomato'],
  'Powdery Mildew',
  'Podosphaera xanthii / Erysiphe spp.',
  'fungal',
  ARRAY['upper leaf', 'underside leaf', 'petiole', 'stem'],
  ARRAY['white powder', 'flour dust', 'talcum coating', 'white patches', 'curling dry leaf'],
  'Superficial white powdery talc-like fungal patches starting on upper or lower leaf surfaces, gradually yellowing and shriveling infected leaves during warm days and cool humid nights.',
  ARRAY[
    'Remove severely coated old leaves early and improve air circulation around trellised vines.',
    'Avoid excess nitrogen fertilization and crowding.',
    'Apply water sprays only early in the morning so foliage dries before nightfall.'
  ],
  ARRAY['Wettable Sulfur', 'Azoxystrobin', 'Potassium bicarbonate', 'Neem oil / Azadirachtin'],
  ARRAY['sulfur', 'fungicide', 'neem oil', 'horticultural oil'],
  'Do not apply sulfur sprays when ambient temperatures exceed 32°C or within 2 weeks of oil sprays, as leaf scorching can occur. Wear gloves, mask, and eye protection.',
  'Check with your local agricultural advisor for crop-safe sulfur or biological control timing on sensitive cucurbit varieties.',
  'CABI Plantwise / FAO IPM Guidelines',
  'https://www.plantwise.org/KnowledgeBank/',
  'verified_extension',
  true
),
(
  'sap-sucking-aphids-whitefly',
  'Vegetables & Field Crops',
  ARRAY['tomato', 'chili', 'brinjal', 'eggplant', 'okra', 'beans', 'cabbage', 'cucumber', 'general crop', 'unknown'],
  'Aphids & Whitefly Infestation (with Sooty Mold)',
  'Aphis gossypii / Myzus persicae / Bemisia tabaci',
  'pest',
  ARRAY['leaf underside', 'young shoot', 'stem', 'flower'],
  ARRAY['sticky honeydew', 'sooty mold', 'black coating', 'tiny white flies', 'clusters of soft insects', 'ant trails', 'curling shoots'],
  'Clusters of tiny soft-bodied insects (aphids) or tiny white winged insects flying when disturbed (whiteflies) on leaf undersides and tender shoots, often with sticky honeydew and black sooty mold.',
  ARRAY[
    'Inspect leaf undersides before treating; preserve natural enemies such as ladybird beetles and lacewings.',
    'Install yellow sticky traps near plant canopy height to capture adult whiteflies and winged aphids.',
    'Prune heavily colonized shoot tips and spray water jets to dislodge small colonies.',
    'Control ant tending if honeydew is attracting ants that shield aphids from predators.'
  ],
  ARRAY['Neem oil / Azadirachtin', 'Insecticidal potassium soap', 'Imidacloprid', 'Thiamethoxam'],
  ARRAY['neem oil', 'sticky trap', 'insecticidal soap', 'insecticide'],
  'Neonicotinoid sprays harm bees and pollinators—never apply during flowering when bees are foraging. Always wear PPE and obey label waiting periods.',
  'Consult a local agricultural extension officer if leaf yellowing/mosaic suggests viral transmission by whiteflies.',
  'FAO Integrated Pest Management / CABI Plantwise',
  'https://www.plantwise.org/KnowledgeBank/',
  'verified_extension',
  true
)
ON CONFLICT (slug) DO UPDATE SET
  crop_name = EXCLUDED.crop_name,
  crop_aliases = EXCLUDED.crop_aliases,
  condition_name = EXCLUDED.condition_name,
  scientific_or_causal_agent = EXCLUDED.scientific_or_causal_agent,
  condition_type = EXCLUDED.condition_type,
  affected_parts = EXCLUDED.affected_parts,
  symptom_keywords = EXCLUDED.symptom_keywords,
  diagnostic_indicators = EXCLUDED.diagnostic_indicators,
  cultural_and_ipm_practices = EXCLUDED.cultural_and_ipm_practices,
  verified_active_ingredients = EXCLUDED.verified_active_ingredients,
  verified_supply_categories = EXCLUDED.verified_supply_categories,
  safety_and_ppe_notes = EXCLUDED.safety_and_ppe_notes,
  extension_referral_note = EXCLUDED.extension_referral_note,
  source_citation = EXCLUDED.source_citation,
  source_url = EXCLUDED.source_url,
  verification_status = EXCLUDED.verification_status,
  is_verified_reference = EXCLUDED.is_verified_reference,
  updated_at = now();
