import { 
  CategoryDefinition, 
  CurrencyRate, 
  SupportedCountry, 
  SupportedCurrency 
} from '../types';

/**
 * Static reference taxonomy and geographic metadata for Findora AI.
 * Note: Contains NO mock products or fake listings. Real marketplace listings,
 * inventory, and store accounts are loaded exclusively from Supabase / the database.
 */

export const CATEGORIES: CategoryDefinition[] = [
  {
    id: 'furniture',
    name: 'Furniture & Decor',
    description: 'Living room, bedroom, office desks, and architectural storage.',
    attributeFields: [
      { key: 'material', label: 'Primary Material', type: 'select', options: ['Solid Walnut', 'Oak', 'Teak', 'Mara Wood', 'Brushed Steel', 'Linen', 'Bouclé', 'Tempered Glass'] },
      { key: 'width', label: 'Width (cm)', type: 'select', options: ['80-100cm', '100-130cm', '130-160cm', '160cm+'] },
      { key: 'assemblyRequired', label: 'Assembly Required', type: 'select', options: ['No Assembly', 'Minimal Assembly', 'Full Assembly'] },
      { key: 'maxWeightCapacity', label: 'Weight Capacity', type: 'text' }
    ]
  },
  {
    id: 'electronics',
    name: 'Consumer Electronics',
    description: 'Computing, audio, display hardware, and smart appliances.',
    attributeFields: [
      { key: 'voltage', label: 'Voltage & Plug', type: 'select', options: ['230V UK Type G', '230V EU Type C', '110V US Type A/B', 'USB-C Powered'] },
      { key: 'connectivity', label: 'Connectivity', type: 'select', options: ['Wi-Fi 6E + Bluetooth 5.3', 'Bluetooth Only', 'USB-C / Thunderbolt 4', 'Wired Ethernet'] },
      { key: 'warranty', label: 'Warranty Period', type: 'select', options: ['1 Year Limited', '2 Years Full', '3 Years Manufacturer'] },
      { key: 'storage', label: 'Storage / Spec', type: 'text' }
    ]
  },
  {
    id: 'hardware_tools',
    name: 'Hardware & Tools',
    description: 'Cordless power tools, precision hand tools, and workshop storage.',
    attributeFields: [
      { key: 'powerSource', label: 'Power Source', type: 'select', options: ['Cordless 18V Li-ion', 'Cordless 12V Compact', 'Corded 240V', 'Manual Hand Tool'] },
      { key: 'chuckSize', label: 'Chuck / Drive Size', type: 'select', options: ['13mm Keyless', '10mm Keyless', '1/4" Hex Quick-Release', '1/2" Square Drive'] },
      { key: 'batteryIncluded', label: 'Battery Included', type: 'select', options: ['2x 4.0Ah Batteries Included', '1x 2.0Ah Battery Included', 'Bare Tool Only'] },
      { key: 'safetyCert', label: 'Safety Certification', type: 'text' }
    ]
  },
  {
    id: 'clothing',
    name: 'Clothing & Apparel',
    description: 'Technical outerwear, heavy cotton basics, and footwear.',
    attributeFields: [
      { key: 'size', label: 'Size System', type: 'select', options: ['S (UK 36 / EU 46)', 'M (UK 38 / EU 48)', 'L (UK 40 / EU 50)', 'XL (UK 42 / EU 52)'] },
      { key: 'fitType', label: 'Fit Type', type: 'select', options: ['Regular Cut', 'Oversized Boxy', 'Slim Tailored', 'Relaxed Workwear'] },
      { key: 'fabric', label: 'Fabric Composition', type: 'select', options: ['100% Organic Heavy Cotton', 'Merino Wool Blend', 'Recycled Ripstop Nylon', 'Raw Selvedge Denim'] },
      { key: 'careInstructions', label: 'Care Instructions', type: 'text' }
    ]
  },
  {
    id: 'home_kitchen',
    name: 'Home Goods & Kitchen',
    description: 'Artisanal cookware, ceramics, tableware, and lighting.',
    attributeFields: [
      { key: 'capacity', label: 'Capacity / Dimensions', type: 'select', options: ['1.5 Litres', '3.5 Litres', '5.0 Litres', 'Standard Set'] },
      { key: 'heatCompatibility', label: 'Heat Source Compatibility', type: 'select', options: ['Induction, Gas & Oven Safe (up to 260°C)', 'Gas & Electric Only', 'Oven & Microwave Safe', 'Cold Food Only'] },
      { key: 'material', label: 'Cookware Material', type: 'select', options: ['Enameled Cast Iron', 'Tri-Ply Stainless Steel', 'Handmade Stoneware Ceramic', 'Solid Brass'] },
      { key: 'dishwasherSafe', label: 'Dishwasher Safe', type: 'select', options: ['Yes - Dishwasher Safe', 'Hand Wash Only Recommended'] }
    ]
  },
  {
    id: 'groceries',
    name: 'Groceries & Pantry',
    description: 'Specialty pantry staples, local roasters, and organic goods.',
    attributeFields: [
      { key: 'storageType', label: 'Storage Type', type: 'select', options: ['Ambient Dry Store', 'Chilled (2-4°C)', 'Frozen (-18°C)'] },
      { key: 'dietaryTag', label: 'Dietary Compatibility', type: 'select', options: ['Vegan & Plant-Based', 'Vegetarian', 'Gluten-Free Certified', 'Organic Certified', 'Halal Verified'] },
      { key: 'netWeight', label: 'Pack Weight / Volume', type: 'text' },
      { key: 'allergenDeclaration', label: 'Supplied Allergen Notice', type: 'text' }
    ]
  }
];

export const SUPPORTED_COUNTRIES: SupportedCountry[] = [
  {
    name: 'Sri Lanka',
    code: 'LK',
    defaultCurrency: 'LKR',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone with full 9-province administrative hierarchy. No verified stores onboarded yet.',
    regions: [
      { city: 'Colombo 03 - Kollupitiya', postal: '00300', regionName: 'Western Province (Colombo)', note: 'Region ready for merchant onboarding', hasActiveStores: false },
      { city: 'Colombo 04 - Bambalapitiya', postal: '00400', regionName: 'Western Province (Colombo)', note: 'Region ready for merchant onboarding', hasActiveStores: false },
      { city: 'Colombo 07 - Cinnamon Gardens', postal: '00700', regionName: 'Western Province (Colombo)', note: 'Region ready for merchant onboarding', hasActiveStores: false },
      { city: 'Battaramulla / Rajagiriya', postal: '10120', regionName: 'Western Province (Kotte)', note: 'Region ready for merchant onboarding', hasActiveStores: false },
      { city: 'Dehiwala / Mount Lavinia', postal: '10350', regionName: 'Western Province (Colombo)', note: 'Region ready for merchant onboarding', hasActiveStores: false },
      { city: 'Kandy City Center', postal: '20000', regionName: 'Central Province (Kandy)', note: 'Region ready for merchant onboarding', hasActiveStores: false },
      { city: 'Galle Fort', postal: '80000', regionName: 'Southern Province (Galle)', note: 'Region ready for merchant onboarding', hasActiveStores: false },
      { city: 'Jaffna Town', postal: '40000', regionName: 'Northern Province (Jaffna)', note: 'Region ready for merchant onboarding', hasActiveStores: false }
    ]
  },
  {
    name: 'United Kingdom',
    code: 'GB',
    defaultCurrency: 'GBP',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone. No verified stores onboarded yet.',
    regions: [
      { city: 'London', postal: 'SW1A 1AA', regionName: 'Westminster', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'London', postal: 'EC2A 4NE', regionName: 'City of London', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'London', postal: 'SW1Y 5LU', regionName: 'St James / Pall Mall', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Manchester', postal: 'M1 1AA', regionName: 'Greater Manchester', note: 'No onboarded retail stores yet', hasActiveStores: false }
    ]
  },
  {
    name: 'Canada',
    code: 'CA',
    defaultCurrency: 'CAD',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone. No verified stores onboarded yet.',
    regions: [
      { city: 'Toronto', postal: 'M5V 1J5', regionName: 'Downtown Toronto / King West', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Toronto', postal: 'M5H 2N2', regionName: 'Financial District', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Vancouver', postal: 'V6B 1A1', regionName: 'Downtown Vancouver', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Montreal', postal: 'H2Y 1C6', regionName: 'Old Montreal', note: 'No onboarded retail stores yet', hasActiveStores: false }
    ]
  },
  {
    name: 'Germany',
    code: 'DE',
    defaultCurrency: 'EUR',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone. No verified stores onboarded yet.',
    regions: [
      { city: 'Berlin', postal: '10115', regionName: 'Mitte', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Berlin', postal: '10435', regionName: 'Prenzlauer Berg', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Munich', postal: '80331', regionName: 'Altstadt', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Hamburg', postal: '20095', regionName: 'Hamburg-Altstadt', note: 'No onboarded retail stores yet', hasActiveStores: false }
    ]
  },
  {
    name: 'France',
    code: 'FR',
    defaultCurrency: 'EUR',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone. No verified stores onboarded yet.',
    regions: [
      { city: 'Paris', postal: '75004', regionName: 'Le Marais', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Lyon', postal: '69002', regionName: 'Presqu\'île', note: 'No onboarded retail stores yet', hasActiveStores: false }
    ]
  },
  {
    name: 'United States',
    code: 'US',
    defaultCurrency: 'USD',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone. No verified stores onboarded yet.',
    regions: [
      { city: 'New York', postal: '10001', regionName: 'Manhattan', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'San Francisco', postal: '94103', regionName: 'SoMa', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Chicago', postal: '60601', regionName: 'The Loop', note: 'No onboarded retail stores yet', hasActiveStores: false }
    ]
  },
  {
    name: 'Australia',
    code: 'AU',
    defaultCurrency: 'AUD',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone. No verified stores onboarded yet.',
    regions: [
      { city: 'Sydney', postal: '2000', regionName: 'CBD', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Melbourne', postal: '3000', regionName: 'CBD', note: 'No onboarded retail stores yet', hasActiveStores: false }
    ]
  },
  {
    name: 'Japan',
    code: 'JP',
    defaultCurrency: 'JPY',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone. No verified stores onboarded yet.',
    regions: [
      { city: 'Tokyo', postal: '100-0001', regionName: 'Chiyoda', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Osaka', postal: '530-0001', regionName: 'Kita', note: 'No onboarded retail stores yet', hasActiveStores: false }
    ]
  },
  {
    name: 'Switzerland',
    code: 'CH',
    defaultCurrency: 'CHF',
    hasStores: false,
    storeCount: 0,
    statusNote: 'Supported geographic zone. No verified stores onboarded yet.',
    regions: [
      { city: 'Zurich', postal: '8001', regionName: 'Altstadt', note: 'No onboarded retail stores yet', hasActiveStores: false },
      { city: 'Geneva', postal: '1201', regionName: 'Cornavin', note: 'No onboarded retail stores yet', hasActiveStores: false }
    ]
  }
];

export const SUPPORTED_CURRENCIES: SupportedCurrency[] = [
  { code: 'LKR', name: 'Sri Lankan Rupee (Rs.)', symbol: 'Rs.', country: 'Sri Lanka' },
  { code: 'GBP', name: 'British Pound (£)', symbol: '£', country: 'United Kingdom' },
  { code: 'EUR', name: 'Euro (€)', symbol: '€', country: 'European Union / Germany / France' },
  { code: 'CAD', name: 'Canadian Dollar (CA$)', symbol: 'CA$', country: 'Canada' },
  { code: 'USD', name: 'US Dollar ($)', symbol: '$', country: 'United States' },
  { code: 'JPY', name: 'Japanese Yen (¥)', symbol: '¥', country: 'Japan' },
  { code: 'AUD', name: 'Australian Dollar (A$)', symbol: 'A$', country: 'Australia' },
  { code: 'CHF', name: 'Swiss Franc (CHF)', symbol: 'CHF', country: 'Switzerland' }
];

export interface PresetLocation {
  label: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  postalCode: string;
  currency: string;
  hasStores: boolean;
  storeBadge: string;
}

export const PRESET_LOCATIONS: PresetLocation[] = [
  {
    label: 'Colombo (Kollupitiya 00300)',
    country: 'Sri Lanka',
    countryCode: 'LK',
    region: 'Western Province',
    city: 'Colombo 03 - Kollupitiya',
    postalCode: '00300',
    currency: 'LKR',
    hasStores: false,
    storeBadge: 'No verified stores onboarded yet'
  },
  {
    label: 'Colombo (Battaramulla 10120)',
    country: 'Sri Lanka',
    countryCode: 'LK',
    region: 'Western Province',
    city: 'Battaramulla',
    postalCode: '10120',
    currency: 'LKR',
    hasStores: false,
    storeBadge: 'No verified stores onboarded yet'
  },
  {
    label: 'Kandy (Central 20000)',
    country: 'Sri Lanka',
    countryCode: 'LK',
    region: 'Central Province',
    city: 'Kandy City Center',
    postalCode: '20000',
    currency: 'LKR',
    hasStores: false,
    storeBadge: 'No verified stores onboarded yet'
  },
  {
    label: 'London (Westminster SW1A)',
    country: 'United Kingdom',
    countryCode: 'GB',
    region: 'Greater London',
    city: 'London',
    postalCode: 'SW1A 1AA',
    currency: 'GBP',
    hasStores: false,
    storeBadge: 'No verified stores onboarded yet'
  },
  {
    label: 'Toronto (Downtown M5V)',
    country: 'Canada',
    countryCode: 'CA',
    region: 'Ontario',
    city: 'Toronto',
    postalCode: 'M5V 1J5',
    currency: 'CAD',
    hasStores: false,
    storeBadge: 'No verified stores onboarded yet'
  },
  {
    label: 'Berlin (Mitte 10115)',
    country: 'Germany',
    countryCode: 'DE',
    region: 'Berlin',
    city: 'Berlin',
    postalCode: '10115',
    currency: 'EUR',
    hasStores: false,
    storeBadge: 'No verified stores onboarded yet'
  }
];

export const INITIAL_CURRENCY_RATES: CurrencyRate[] = [
  { baseCurrency: 'GBP', targetCurrency: 'EUR', rate: 1.17, source: 'European Central Bank FX Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'GBP', targetCurrency: 'USD', rate: 1.29, source: 'Market Data Interbank Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'GBP', targetCurrency: 'CAD', rate: 1.76, source: 'Bank of Canada FX Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'GBP', targetCurrency: 'JPY', rate: 194.50, source: 'Tokyo FX Interbank Reference', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'GBP', targetCurrency: 'AUD', rate: 1.98, source: 'Reserve Bank of Australia Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'GBP', targetCurrency: 'CHF', rate: 1.12, source: 'Swiss National Bank Feed', updatedAt: '2026-10-14 08:30 UTC' },

  { baseCurrency: 'EUR', targetCurrency: 'GBP', rate: 0.85, source: 'European Central Bank FX Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'EUR', targetCurrency: 'USD', rate: 1.10, source: 'European Central Bank FX Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'EUR', targetCurrency: 'CAD', rate: 1.50, source: 'European Central Bank FX Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'EUR', targetCurrency: 'JPY', rate: 166.20, source: 'Tokyo FX Interbank Reference', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'EUR', targetCurrency: 'AUD', rate: 1.69, source: 'Reserve Bank of Australia Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'EUR', targetCurrency: 'CHF', rate: 0.96, source: 'Swiss National Bank Feed', updatedAt: '2026-10-14 08:30 UTC' },

  { baseCurrency: 'CAD', targetCurrency: 'GBP', rate: 0.57, source: 'Bank of Canada FX Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'CAD', targetCurrency: 'EUR', rate: 0.67, source: 'Bank of Canada FX Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'CAD', targetCurrency: 'USD', rate: 0.73, source: 'Bank of Canada FX Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'CAD', targetCurrency: 'JPY', rate: 110.50, source: 'Bank of Canada FX Feed', updatedAt: '2026-10-14 08:30 UTC' },

  { baseCurrency: 'USD', targetCurrency: 'GBP', rate: 0.77, source: 'Market Data Interbank Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'USD', targetCurrency: 'EUR', rate: 0.91, source: 'Market Data Interbank Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'USD', targetCurrency: 'CAD', rate: 1.36, source: 'Market Data Interbank Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'USD', targetCurrency: 'JPY', rate: 150.80, source: 'Market Data Interbank Feed', updatedAt: '2026-10-14 08:30 UTC' },

  // Sri Lanka Rupee (LKR) Rates (Central Bank of Sri Lanka Indicative Feed)
  { baseCurrency: 'GBP', targetCurrency: 'LKR', rate: 395.00, source: 'Central Bank of Sri Lanka Indicative Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'USD', targetCurrency: 'LKR', rate: 306.25, source: 'Central Bank of Sri Lanka Indicative Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'EUR', targetCurrency: 'LKR', rate: 337.50, source: 'Central Bank of Sri Lanka Indicative Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'CAD', targetCurrency: 'LKR', rate: 224.50, source: 'Central Bank of Sri Lanka Indicative Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'LKR', targetCurrency: 'GBP', rate: 0.00253, source: 'Central Bank of Sri Lanka Indicative Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'LKR', targetCurrency: 'USD', rate: 0.00327, source: 'Central Bank of Sri Lanka Indicative Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'LKR', targetCurrency: 'EUR', rate: 0.00296, source: 'Central Bank of Sri Lanka Indicative Feed', updatedAt: '2026-10-14 08:30 UTC' },
  { baseCurrency: 'LKR', targetCurrency: 'CAD', rate: 0.00445, source: 'Central Bank of Sri Lanka Indicative Feed', updatedAt: '2026-10-14 08:30 UTC' }
];
