import { AccountType, ProductCategory, ServiceProviderType, TaxonomyCategory } from '../types';

export interface AccountTypeOption {
  id: string;
  label: string;
  group:
    | 'Personal'
    | 'Retail Products'
    | 'Local Services & Trades'
    | 'Education & Tutoring'
    | 'Jobs & Hiring';
  description: string;
  accountType: AccountType;
  providerType?: ServiceProviderType;
  retailCategory?: ProductCategory | 'all';
  badge: string;
  placeholderName: string;
  defaultRadiusKm: number;
}

export interface RetailCategoryOption {
  id: ProductCategory | 'all';
  label: string;
  description: string;
  exampleName: string;
}

export const RETAIL_CATEGORY_OPTIONS: RetailCategoryOption[] = [
  {
    id: 'all',
    label: 'All Retail Products',
    description: 'Multi-department general retail store with inventory across multiple product categories.',
    exampleName: 'e.g. City General Superstore'
  },
  {
    id: 'furniture',
    label: 'Furniture & Decor',
    description: 'Home & office furniture, timber pieces, mattresses, lighting, and interior decor.',
    exampleName: 'e.g. Heritage Timber & Decor House'
  },
  {
    id: 'electronics',
    label: 'Consumer Electronics',
    description: 'Mobile phones, computers, audio gear, appliances, cables, and electronic accessories.',
    exampleName: 'e.g. LankaTech Electronics & Appliances'
  },
  {
    id: 'hardware_tools',
    label: 'Hardware & Tools',
    description: 'Power tools, plumbing & electrical fittings, paints, fasteners, and building supplies.',
    exampleName: 'e.g. Apex Hardware & Building Supplies'
  },
  {
    id: 'clothing',
    label: 'Clothing & Apparel',
    description: 'Fashion, footwear, everyday wear, tailoring fabrics, and apparel accessories.',
    exampleName: 'e.g. Ceylon Linen & Apparel Studio'
  },
  {
    id: 'home_kitchen',
    label: 'Home Goods & Kitchen',
    description: 'Cookware, tableware, kitchen storage, household essentials, and home textiles.',
    exampleName: 'e.g. Modern Home & Kitchen Emporium'
  },
  {
    id: 'groceries',
    label: 'Groceries & Pantry',
    description: 'Fresh produce, dry rations, spices, oils, dairy, beverages, and daily household groceries.',
    exampleName: 'e.g. FreshBasket Neighbourhood Grocers'
  }
];

export const getRetailCategoryLabel = (retailCategory?: string | null): string => {
  const match = RETAIL_CATEGORY_OPTIONS.find(r => r.id === retailCategory);
  return match ? match.label : 'All Retail Products';
};

export const ACCOUNT_TYPE_OPTIONS: AccountTypeOption[] = [
  {
    id: 'customer',
    label: 'Customer',
    group: 'Personal',
    description: 'Browse local retail inventory, discover verified service providers, enroll in classes, and apply for jobs.',
    accountType: 'customer',
    badge: 'Customer',
    placeholderName: 'Your Full Name',
    defaultRadiusKm: 15
  },
  // 1. Retail Products
  {
    id: 'store',
    label: 'All Retail Products',
    group: 'Retail Products',
    description: 'Physical retail storefront selling across departments with POS checkout, inventory sync, and delivery.',
    accountType: 'store_admin',
    providerType: 'store',
    retailCategory: 'all',
    badge: 'Retail Store',
    placeholderName: 'e.g. City General Superstore',
    defaultRadiusKm: 5
  },
  {
    id: 'store_furniture',
    label: 'Furniture & Decor',
    group: 'Retail Products',
    description: 'Furniture showroom or decor retailer with POS, dimensional attributes, and local delivery.',
    accountType: 'store_admin',
    providerType: 'store',
    retailCategory: 'furniture',
    badge: 'Furniture Retail',
    placeholderName: 'e.g. Heritage Timber & Decor House',
    defaultRadiusKm: 15
  },
  {
    id: 'store_electronics',
    label: 'Consumer Electronics',
    group: 'Retail Products',
    description: 'Electronics and appliance store with SKU/barcode POS, stock tracking, and warranty specs.',
    accountType: 'store_admin',
    providerType: 'store',
    retailCategory: 'electronics',
    badge: 'Electronics Retail',
    placeholderName: 'e.g. LankaTech Electronics',
    defaultRadiusKm: 10
  },
  {
    id: 'store_hardware_tools',
    label: 'Hardware & Tools',
    group: 'Retail Products',
    description: 'Hardware, electrical, plumbing, and trade tools supplier with shelf inventory and POS.',
    accountType: 'store_admin',
    providerType: 'store',
    retailCategory: 'hardware_tools',
    badge: 'Hardware Retail',
    placeholderName: 'e.g. Apex Hardware & Electricals',
    defaultRadiusKm: 10
  },
  {
    id: 'store_clothing',
    label: 'Clothing & Apparel',
    group: 'Retail Products',
    description: 'Clothing boutique or apparel retailer with POS billing, size/variant tracking, and local delivery.',
    accountType: 'store_admin',
    providerType: 'store',
    retailCategory: 'clothing',
    badge: 'Clothing Retail',
    placeholderName: 'e.g. Ceylon Linen & Apparel',
    defaultRadiusKm: 10
  },
  {
    id: 'store_home_kitchen',
    label: 'Home Goods & Kitchen',
    group: 'Retail Products',
    description: 'Cookware, home living, and kitchenware retailer with inventory management and delivery.',
    accountType: 'store_admin',
    providerType: 'store',
    retailCategory: 'home_kitchen',
    badge: 'Home & Kitchen Retail',
    placeholderName: 'e.g. Modern Home & Kitchen',
    defaultRadiusKm: 10
  },
  {
    id: 'store_groceries',
    label: 'Groceries & Pantry',
    group: 'Retail Products',
    description: 'Supermarket, spice shop, or neighbourhood grocery store with fast barcode POS and local delivery.',
    accountType: 'store_admin',
    providerType: 'store',
    retailCategory: 'groceries',
    badge: 'Grocery Retail',
    placeholderName: 'e.g. FreshBasket Neighbourhood Grocers',
    defaultRadiusKm: 5
  },
  // 2. Local Services & Trades
  {
    id: 'delivery',
    label: 'Delivery & Courier Logistics',
    group: 'Local Services & Trades',
    description: 'Motorbike couriers, van dispatch, freight delivery, and parcel transport with real-time routing.',
    accountType: 'service_provider',
    providerType: 'delivery',
    badge: 'Courier / Delivery',
    placeholderName: 'e.g. SwiftZone Express Logistics',
    defaultRadiusKm: 25
  },
  {
    id: 'driver',
    label: 'Passenger Ride Driver',
    group: 'Local Services & Trades',
    description: 'Licensed passenger driver offering three-wheeler (tuk-tuk), motorbike, compact car, sedan, and van rides.',
    accountType: 'driver',
    providerType: 'driver',
    badge: 'Driver',
    placeholderName: 'e.g. Sunil Perera (Driver)',
    defaultRadiusKm: 30
  },
  {
    id: 'mechanic',
    label: 'Motor Mechanic & Vehicle Repair',
    group: 'Local Services & Trades',
    description: 'Automotive and motorcycle repair, roadside emergency mobile dispatch, tune-ups, and diagnostics.',
    accountType: 'service_provider',
    providerType: 'mechanic',
    badge: 'Motor Mechanic',
    placeholderName: 'e.g. Lanka Precision Auto Care',
    defaultRadiusKm: 20
  },
  {
    id: 'guide',
    label: 'Tour Guide & Travel Planner',
    group: 'Local Services & Trades',
    description: 'Certified tourist guides, wildlife safari drivers, cultural temple excursions, and custom travel planners.',
    accountType: 'service_provider',
    providerType: 'guide',
    badge: 'Tour Guide',
    placeholderName: 'e.g. Heritage Trails & Wildlife Expeditions',
    defaultRadiusKm: 50
  },
  {
    id: 'ayurvedic',
    label: 'Ayurveda & Traditional Healthcare',
    group: 'Local Services & Trades',
    description: 'Registered Ayurvedic physicians, herbal wellness dispensaries, traditional therapeutic consultations.',
    accountType: 'service_provider',
    providerType: 'ayurvedic',
    badge: 'Ayurveda & Wellness',
    placeholderName: 'e.g. Suwatha Traditional Herbal Healthcare',
    defaultRadiusKm: 20
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy & Medicine Shop',
    group: 'Local Services & Trades',
    description: 'Licensed community pharmacies, prescription and OTC healthcare products, first-aid and medical supplies.',
    accountType: 'service_provider',
    providerType: 'pharmacy',
    badge: 'Pharmacy / Medical',
    placeholderName: 'e.g. CityCare Pharmacy & Wellness',
    defaultRadiusKm: 8
  },
  {
    id: 'hospitality',
    label: 'Hotel, Restaurant & Dining',
    group: 'Local Services & Trades',
    description: 'Restaurants, cafes, guesthouses, boutique hotels, catering, and table/room reservations.',
    accountType: 'service_provider',
    providerType: 'hospitality',
    badge: 'Dining & Stay',
    placeholderName: 'e.g. Cinnamon Grove Villa & Bistro',
    defaultRadiusKm: 15
  },
  {
    id: 'carpenter',
    label: 'Carpenter & Woodwork Specialist',
    group: 'Local Services & Trades',
    description: 'Custom furniture, teak and mara woodwork, door and window frames, cabinetry, and timber restoration.',
    accountType: 'service_provider',
    providerType: 'carpenter',
    badge: 'Woodwork Specialist',
    placeholderName: 'e.g. MasterCraft Timber & Joinery',
    defaultRadiusKm: 25
  },
  {
    id: 'architect',
    label: 'Chartered Architect & Design',
    group: 'Local Services & Trades',
    description: 'Chartered architectural design, residential floor plans, interior concepts, and municipal approvals.',
    accountType: 'service_provider',
    providerType: 'architect',
    badge: 'Chartered Architect',
    placeholderName: 'e.g. Studio Urban & Associates',
    defaultRadiusKm: 40
  },
  {
    id: 'engineer',
    label: 'Chartered Engineering Consultation',
    group: 'Local Services & Trades',
    description: 'Civil, structural, electrical, and MEP engineering consultation, site supervision, and structural certifications.',
    accountType: 'service_provider',
    providerType: 'engineer',
    badge: 'Chartered Engineer',
    placeholderName: 'e.g. Vertex Engineering Consult',
    defaultRadiusKm: 40
  },
  {
    id: 'labour',
    label: 'General Labour & Workforce',
    group: 'Local Services & Trades',
    description: 'Skilled and general workforce, masonry helpers, site clearance, loading, unloading, and maintenance crews.',
    accountType: 'service_provider',
    providerType: 'labour',
    badge: 'Labour Services',
    placeholderName: 'e.g. Reliable Hands Labour Contractors',
    defaultRadiusKm: 30
  },
  {
    id: 'beauty_parlour',
    label: 'Beauty Parlour & Bridal Dressing',
    group: 'Local Services & Trades',
    description: 'Women’s beauty care, bridal dressing, facials, skin wellness, mehndi art, and home service appointments.',
    accountType: 'service_provider',
    providerType: 'beauty_parlour',
    badge: 'Beauty Parlour',
    placeholderName: 'e.g. Elegance Bridal & Beauty Lounge',
    defaultRadiusKm: 15
  },
  {
    id: 'salon',
    label: 'Hair & Grooming Salon',
    group: 'Local Services & Trades',
    description: 'Professional hair cutting, styling, grooming, beard styling, hair coloring, and modern salon treatments.',
    accountType: 'service_provider',
    providerType: 'salon',
    badge: 'Hair & Grooming Salon',
    placeholderName: 'e.g. The Barber Club & Hair Studio',
    defaultRadiusKm: 12
  },
  {
    id: 'other',
    label: 'Other Professional Services & Trades',
    group: 'Local Services & Trades',
    description: 'Specialized independent contractors, technicians, consultants, and verified local professionals.',
    accountType: 'service_provider',
    providerType: 'other',
    badge: 'Professional Service',
    placeholderName: 'e.g. ProService Solutions',
    defaultRadiusKm: 20
  },
  // 3. Education & Tutoring
  {
    id: 'tutor',
    label: 'Teacher / Individual Tutor',
    group: 'Education & Tutoring',
    description: 'Qualified educators and private tutors offering 1-on-1, small group, exam prep, or subject-specific tutoring.',
    accountType: 'educational_provider',
    providerType: 'tutor',
    badge: 'Individual Tutor',
    placeholderName: 'e.g. Sunil Perera (A/L Combined Maths)',
    defaultRadiusKm: 25
  },
  {
    id: 'institute',
    label: 'Study Institute & Training Centre',
    group: 'Education & Tutoring',
    description: 'Educational academies, tuition institutes, vocational schools, language labs, and test-prep centres.',
    accountType: 'educational_provider',
    providerType: 'institute',
    badge: 'Study Institute',
    placeholderName: 'e.g. Horizon Higher Education & Tech Academy',
    defaultRadiusKm: 40
  },
  // 4. Jobs & Hiring
  {
    id: 'employer',
    label: 'Employer / Hiring Organization',
    group: 'Jobs & Hiring',
    description: 'Companies, local businesses, and contractors posting open roles, tracking applicants, and recruiting talent.',
    accountType: 'employer',
    providerType: 'employer',
    badge: 'Employer / Recruiter',
    placeholderName: 'e.g. Lanka Logistics & Tech Solutions Ltd',
    defaultRadiusKm: 50
  },
  {
    id: 'job_seeker',
    label: 'Job Seeker / Worker Profile',
    group: 'Jobs & Hiring',
    description: 'Professionals, skilled tradespeople, and workers looking for full-time, part-time, freelance, or contract jobs.',
    accountType: 'job_seeker',
    badge: 'Job Seeker',
    placeholderName: 'Your Full Name / Professional Title',
    defaultRadiusKm: 30
  }
];

export const getAccountTypeOption = (id: string, customOptions?: AccountTypeOption[]): AccountTypeOption => {
  const options = customOptions && customOptions.length > 0 ? customOptions : ACCOUNT_TYPE_OPTIONS;
  return (
    options.find(opt => opt.id === id) ||
    options.find(opt => opt.providerType === id) ||
    options[0]
  );
};

export const getAccountTypeDisplayLabel = (
  accountType?: string,
  providerType?: string,
  retailCategory?: string
): string => {
  if (accountType === 'master_admin') return 'Master Admin';
  if (accountType === 'platform_approver') return 'Platform Approver';
  if (accountType === 'store_admin') {
    const specialty = retailCategory && retailCategory !== 'all' ? getRetailCategoryLabel(retailCategory) : 'All Retail Products';
    return retailCategory && retailCategory !== 'all' ? `Retail Store — ${specialty}` : 'Retail Store (All Products)';
  }
  if (accountType === 'driver' || providerType === 'driver') return 'Passenger Ride Driver';
  if (accountType === 'job_seeker') return 'Job Seeker';
  if (accountType === 'employer') return 'Employer / Hiring Organization';
  if (accountType === 'educational_provider') {
    return providerType === 'institute'
      ? 'Study Institute & Training Centre'
      : 'Teacher / Individual Tutor';
  }
  if (providerType) {
    const match = ACCOUNT_TYPE_OPTIONS.find(o => o.id === providerType || o.providerType === providerType);
    if (match) return match.label;
    return providerType.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }
  if (accountType === 'service_provider') return 'Service Provider';
  return 'Customer';
};

export const getDashboardActionLabel = (
  accountType?: string,
  providerType?: string,
  retailCategory?: string
): string => {
  if (accountType === 'master_admin') return 'Master Admin Console';
  if (accountType === 'platform_approver') return 'Approvals Queue';
  if (accountType === 'store_admin') {
    return retailCategory && retailCategory !== 'all'
      ? `${getRetailCategoryLabel(retailCategory).split('&')[0].trim()} Store Console`
      : 'Retail Store Console';
  }
  if (accountType === 'driver' || providerType === 'driver') return 'Driver Mode';
  if (accountType === 'employer') return 'Employer Hiring Portal';
  if (accountType === 'educational_provider') {
    return providerType === 'institute' ? 'Institute Console' : 'Tutor Console';
  }
  switch (providerType) {
    case 'delivery': return 'Delivery Dispatch Console';
    case 'mechanic': return 'Workshop & Mechanic Console';
    case 'guide': return 'Tour Guide Console';
    case 'ayurvedic': return 'Ayurveda Practice Console';
    case 'pharmacy': return 'Pharmacy Console';
    case 'hospitality': return 'Hospitality & Dining Console';
    case 'carpenter': return 'Carpentry & Woodwork Console';
    case 'architect': return 'Architect & Design Console';
    case 'engineer':
    case 'labour':
      return 'Trades & Consult Console';
    case 'beauty_parlour':
      return 'Beauty & Bridal Console';
    case 'salon':
      return 'Hair & Grooming Salon Console';
    default:
      return 'Service Provider Console';
  }
};

export const buildAccountTypeOptions = (taxonomyCategories?: TaxonomyCategory[]): AccountTypeOption[] => {
  if (!taxonomyCategories || taxonomyCategories.length === 0) {
    return ACCOUNT_TYPE_OPTIONS;
  }

  const customerOpt = ACCOUNT_TYPE_OPTIONS.find(o => o.id === 'customer')!;
  const jobSeekerOpt = ACCOUNT_TYPE_OPTIONS.find(o => o.id === 'job_seeker')!;
  const retailOptions = ACCOUNT_TYPE_OPTIONS.filter(o => o.accountType === 'store_admin');

  const dynamicOptions: AccountTypeOption[] = [customerOpt, ...retailOptions];

  const enabledCategories = taxonomyCategories
    .filter(c => c.is_enabled)
    .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99));

  for (const cat of enabledCategories) {
    if (cat.slug === 'store' || (cat.allowed_roles && cat.allowed_roles.includes('store_admin'))) {
      // Retail options already added cleanly with specialties
      continue;
    }

    const existing = ACCOUNT_TYPE_OPTIONS.find(
      o => (o.id === cat.slug || o.providerType === cat.slug || o.id === cat.id) && o.accountType !== 'store_admin'
    );

    let group: AccountTypeOption['group'] = 'Local Services & Trades';
    let accountType: AccountType = 'service_provider';
    let providerType: ServiceProviderType = (cat.slug as ServiceProviderType) || 'other';

    if (
      cat.slug === 'driver' ||
      (cat.allowed_roles && cat.allowed_roles.includes('driver'))
    ) {
      accountType = 'driver';
      providerType = 'driver';
      group = 'Local Services & Trades';
    } else if (
      cat.group_name === 'Education' ||
      cat.group_name === 'Education & Tutoring' ||
      (cat.allowed_roles && cat.allowed_roles.includes('educational_provider'))
    ) {
      accountType = 'educational_provider';
      providerType = (cat.slug as ServiceProviderType) || 'tutor';
      group = 'Education & Tutoring';
    } else if (
      cat.group_name === 'Jobs & Hiring' ||
      cat.group_name === 'Jobs & Work' ||
      (cat.allowed_roles && cat.allowed_roles.includes('employer'))
    ) {
      accountType = 'employer';
      providerType = (cat.slug as ServiceProviderType) || 'employer';
      group = 'Jobs & Hiring';
    }

    if (existing) {
      dynamicOptions.push({
        ...existing,
        id: cat.slug,
        label: existing.label || cat.name,
        description: cat.description || existing.description,
        group: existing.group || group,
        accountType,
        providerType
      });
    } else {
      dynamicOptions.push({
        id: cat.slug,
        label: cat.name,
        group,
        description: cat.description || `Registered provider offering ${cat.name} services to local customers.`,
        accountType,
        providerType,
        badge: cat.name.split(' ')[0] || 'Service',
        placeholderName: `e.g. Registered ${cat.name}`,
        defaultRadiusKm: 20
      });
    }
  }

  // Ensure all required core options exist even if live taxonomy is a subset
  for (const requiredOpt of ACCOUNT_TYPE_OPTIONS) {
    if (requiredOpt.id === 'customer' || requiredOpt.id === 'job_seeker' || requiredOpt.accountType === 'store_admin') continue;
    const alreadyPresent = dynamicOptions.some(
      o => o.id === requiredOpt.id || (requiredOpt.providerType && o.providerType === requiredOpt.providerType && o.accountType === requiredOpt.accountType)
    );
    if (!alreadyPresent) {
      dynamicOptions.push(requiredOpt);
    }
  }

  if (!dynamicOptions.some(o => o.id === 'job_seeker')) {
    dynamicOptions.push(jobSeekerOpt);
  }

  return dynamicOptions;
};
