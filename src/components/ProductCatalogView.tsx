import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  Search,
  SlidersHorizontal,
  X,
  ShoppingBag,
  Bookmark,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Check,
  Info,
  Coins,
  Camera,
  Mic,
  HeartHandshake,
  Compass,
  Wrench,
  Truck,
  Utensils,
  Hammer,
  Sparkles,
  MapPin,
  Layers,
  Pill,
  Cpu,
  HardHat,
  Scissors,
  GraduationCap,
  Building2,
  BookOpen,
  Clock,
  DraftingCompass,
  Briefcase,
  Users,
  Apple,
  Shirt,
  Laptop,
  Armchair,
  CookingPot,
  Car,
  Sprout,
  Heart,
  HeartPulse,
  Clapperboard,
  Radar,
  Hand,
  Store as StoreIcon,
  ArrowLeft,
  Star,
  Loader2,
} from 'lucide-react';
import { getRetailCategoryIconComponent } from '../utils/categoryIcons';
import { ProductCard } from './ProductCard';
import { ServiceCard } from './ServiceCard';
import { VisualSearchModal } from './VisualSearchModal';
import { VoiceSearchModal } from './VoiceSearchModal';
import { EducationEnrollModal } from './EducationEnrollModal';
import { JobApplyModal } from './JobApplyModal';
import { EducationClass, JobPosting } from '../types';
import { MarketplaceService } from '../services/marketplaceService';
import { sanitizeUserErrorMessage, FRIENDLY_LISTINGS_ERROR } from '../utils/safeErrorMessages';
import { formatCurrencyAmount } from '../utils/currencyService';

interface CategoryOption {
  id: string;
  label: string;
  group: 'all' | 'retail' | 'services' | 'education' | 'jobs';
  type: 'all' | 'product' | 'service' | 'education' | 'job';
  productCategoryKey?: string;
  serviceCategoryKey?: string;
  icon: React.ReactNode;
}

interface RoleRailCard {
  id: string;
  label: string;
  subtitle: string;
  group: 'all' | 'retail' | 'services' | 'education' | 'jobs';
  type: 'all' | 'product' | 'service' | 'education' | 'job';
  productCategoryKey?: string;
  serviceCategoryKey?: string;
  keywords: string[];
  icon: React.ReactNode;
}

interface ProductCatalogViewProps {
  initialTab?: 'all' | 'product' | 'service' | 'education' | 'job';
}

export const ProductCatalogView: React.FC<ProductCatalogViewProps> = ({ initialTab }) => {
  const {
    products,
    isProductsLoading,
    productsError,
    loadProducts,
    categories,
    filteredProducts,
    stores,
    storesError,
    loadStores,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    filterAttributes,
    clearFilterAttributes,
    onlyInStock,
    setOnlyInStock,
    onlyLocalDelivery,
    setOnlyLocalDelivery,
    priceRange,
    setPriceRange,
    sortOption,
    setSortOption,
    location,
    setIsLocationModalOpen,
    globalCurrency,
    setIsCurrencyModalOpen,
    basket,
    addToBasket,
    openProductDetail,
    openServiceDetail,
    savedProductIds,
    toggleSaveProduct,
    setActiveView,
    serviceProviders,
    serviceListings,
    isServicesLoading,
    servicesError,
    providersError,
    loadServiceProviders,
    loadServiceListings,
    isDiscoveryLoading,
    discoveryError,
    discoveryFilterType,
    setDiscoveryFilterType,
    discoveryCategory,
    setDiscoveryCategory,
    loadDiscoveryItems,
    taxonomyCategories,
  } = useApp();

  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [categorySearchQuery, setCategorySearchQuery] = useState('');
  const [focusedRoleId, setFocusedRoleId] = useState<string | null>(null);
  const [isVisualSearchOpen, setIsVisualSearchOpen] = useState(false);
  const [isVoiceSearchOpen, setIsVoiceSearchOpen] = useState(false);
  const [selectedClassForEnroll, setSelectedClassForEnroll] = useState<EducationClass | null>(null);
  const [selectedJobForApply, setSelectedJobForApply] = useState<JobPosting | null>(null);
  const [educationClasses, setEducationClasses] = useState<EducationClass[]>([]);
  const [jobPostings, setJobPostings] = useState<JobPosting[]>([]);
  const [isExtraLoading, setIsExtraLoading] = useState<boolean>(true);
  const [extraFetchError, setExtraFetchError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [brokenEduImages, setBrokenEduImages] = useState<Record<string, boolean>>({});

  const categoryDropdownRef = useRef<HTMLDivElement>(null);
  const categorySearchInputRef = useRef<HTMLInputElement>(null);
  const roleCarouselRef = useRef<HTMLDivElement>(null);

  const totalBasketCount = basket.reduce((acc, item) => acc + item.quantity, 0);

  useEffect(() => {
    if (initialTab) {
      setDiscoveryFilterType(initialTab);
      if (initialTab === 'education') setFocusedRoleId('education');
      else if (initialTab === 'job') setFocusedRoleId('jobs');
      else if (initialTab === 'product') setFocusedRoleId('retail_stores');
    }
  }, [initialTab, setDiscoveryFilterType]);

  const loadExtraMarketplaceData = React.useCallback(async () => {
    setIsExtraLoading(true);
    setExtraFetchError(null);
    try {
      const [cls, jbs] = await Promise.all([
        MarketplaceService.fetchEducationClasses(),
        MarketplaceService.fetchJobs(),
      ]);
      setEducationClasses(cls || []);
      setJobPostings(jbs || []);
    } catch (err: any) {
      setEducationClasses([]);
      setJobPostings([]);
      setExtraFetchError(sanitizeUserErrorMessage(err, FRIENDLY_LISTINGS_ERROR));
    } finally {
      setIsExtraLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExtraMarketplaceData();
  }, [loadExtraMarketplaceData]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target as Node)) {
        setIsCategoryDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsCategoryDropdownOpen(false);
      }
    };

    if (isCategoryDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCategoryDropdownOpen]);

  const handleToggleBookmark = (productId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = toggleSaveProduct(productId);
    if (res.requiresAuth) {
      setAuthNotice('Sign in or create an account to save favorite items and access your saved collection across devices.');
      setTimeout(() => setAuthNotice(null), 6000);
    }
  };

  const renderTaxonomyIcon = (iconName?: string, className: string = 'w-4 h-4') => {
    switch (iconName?.toLowerCase()) {
      case 'truck': return <Truck className={className} />;
      case 'wrench': return <Wrench className={className} />;
      case 'compass': return <Compass className={className} />;
      case 'hearthandshake': return <HeartHandshake className={className} />;
      case 'pill': return <Pill className={className} />;
      case 'utensils': return <Utensils className={className} />;
      case 'hammer': return <Hammer className={className} />;
      case 'draftingcompass': return <DraftingCompass className={className} />;
      case 'cpu': return <Cpu className={className} />;
      case 'hardhat': return <HardHat className={className} />;
      case 'users': return <Users className={className} />;
      case 'sparkles': return <Sparkles className={className} />;
      case 'scissors': return <Scissors className={className} />;
      case 'graduationcap': return <GraduationCap className={className} />;
      case 'bookopen': return <BookOpen className={className} />;
      case 'briefcase': return <Briefcase className={className} />;
      case 'building':
      case 'building2': return <Building2 className={className} />;
      case 'apple': return <Apple className={className} />;
      case 'shirt': return <Shirt className={className} />;
      case 'laptop': return <Laptop className={className} />;
      case 'armchair': return <Armchair className={className} />;
      case 'cookingpot': return <CookingPot className={className} />;
      case 'shoppingbag': return <ShoppingBag className={className} />;
      default: return <Wrench className={className} />;
    }
  };

  // Complete List of All Available Product & Service Categories built from shared database taxonomy
  const categoryOptions: CategoryOption[] = useMemo(() => {
    const opts: CategoryOption[] = [
      {
        id: 'all',
        label: 'All Products & Services',
        group: 'all',
        type: 'all',
        icon: <Layers className="w-4 h-4 text-[#31372B]" />,
      },
      {
        id: 'retail_all',
        label: 'All Retail Products',
        group: 'retail',
        type: 'product',
        productCategoryKey: 'all',
        icon: <ShoppingBag className="w-4 h-4 text-[#31372B]" />,
      },
      ...categories.map((c) => {
        const CatIcon = getRetailCategoryIconComponent(c.id);
        return {
          id: `retail_${c.id}`,
          label: c.name,
          group: 'retail' as const,
          type: 'product' as const,
          productCategoryKey: c.id,
          icon: <CatIcon className="w-4 h-4 text-[#31372B]/80" />,
        };
      }),
    ];

    const enabledTaxonomy = taxonomyCategories.filter(c => c.is_enabled);

    if (enabledTaxonomy.length > 0) {
      const serviceCats = enabledTaxonomy.filter(c => {
        const group = c.group_name || '';
        return group !== 'Retail' && group !== 'Education' && group !== 'Jobs & Hiring' && group !== 'Jobs & Work' && c.slug !== 'store';
      });

      serviceCats.forEach(c => {
        opts.push({
          id: `srv_${c.slug}`,
          label: c.name,
          group: 'services',
          type: 'service',
          serviceCategoryKey: c.slug,
          icon: renderTaxonomyIcon(c.icon, 'w-4 h-4 text-[#31372B]'),
        });
      });

      opts.push({
        id: 'edu_all',
        label: 'All Education & Classes',
        group: 'education',
        type: 'education',
        serviceCategoryKey: 'all',
        icon: <GraduationCap className="w-4 h-4 text-[#31372B]" />,
      });
      const eduCats = enabledTaxonomy.filter(
        c => c.group_name === 'Education' || c.group_name === 'Education & Tutoring'
      );
      eduCats.forEach(c => {
        opts.push({
          id: `edu_${c.slug}`,
          label: c.name,
          group: 'education',
          type: 'education',
          serviceCategoryKey: c.slug,
          icon: renderTaxonomyIcon(c.icon, 'w-4 h-4 text-[#31372B]'),
        });
      });

      opts.push({
        id: 'job_all',
        label: 'All Jobs & Recruitment',
        group: 'jobs',
        type: 'job',
        serviceCategoryKey: 'all',
        icon: <Briefcase className="w-4 h-4 text-[#31372B]" />,
      });
      const jobCats = enabledTaxonomy.filter(c => c.group_name === 'Jobs & Hiring' || c.group_name === 'Jobs & Work');
      jobCats.forEach(c => {
        opts.push({
          id: `job_${c.slug}`,
          label: c.name,
          group: 'jobs',
          type: 'job',
          serviceCategoryKey: c.slug,
          icon: renderTaxonomyIcon(c.icon, 'w-4 h-4 text-[#31372B]'),
        });
      });
    } else {
      opts.push(
        { id: 'srv_delivery', label: 'Delivery & Courier Logistics', group: 'services', type: 'service', serviceCategoryKey: 'delivery', icon: <Truck className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_mechanic', label: 'Motor Mechanic & Vehicle Repair', group: 'services', type: 'service', serviceCategoryKey: 'mechanic', icon: <Wrench className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_guide', label: 'Tour Guide & Travel Planner', group: 'services', type: 'service', serviceCategoryKey: 'guide', icon: <Compass className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_ayurvedic', label: 'Ayurveda & Traditional Healthcare', group: 'services', type: 'service', serviceCategoryKey: 'ayurvedic', icon: <HeartHandshake className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_pharmacy', label: 'Pharmacy & Medicine Shop', group: 'services', type: 'service', serviceCategoryKey: 'pharmacy', icon: <Pill className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_hospitality', label: 'Hospitality & Villas', group: 'services', type: 'service', serviceCategoryKey: 'hospitality', icon: <Utensils className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_carpenter', label: 'Carpenter & Woodwork Specialist', group: 'services', type: 'service', serviceCategoryKey: 'carpenter', icon: <Hammer className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_architect', label: 'Architect & Design', group: 'services', type: 'service', serviceCategoryKey: 'architect', icon: <DraftingCompass className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_engineer', label: 'Engineering Consultation', group: 'services', type: 'service', serviceCategoryKey: 'engineer', icon: <HardHat className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_labour', label: 'Skilled Labour & Workforce', group: 'services', type: 'service', serviceCategoryKey: 'labour', icon: <Users className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_beauty_parlour', label: 'Beauty Parlour & Bridal Dressing', group: 'services', type: 'service', serviceCategoryKey: 'beauty_parlour', icon: <Sparkles className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_salon', label: 'Hair & Grooming Salon', group: 'services', type: 'service', serviceCategoryKey: 'salon', icon: <Scissors className="w-4 h-4 text-[#31372B]" /> },
        { id: 'srv_other', label: 'Other Professional Services & Trades', group: 'services', type: 'service', serviceCategoryKey: 'other', icon: <Briefcase className="w-4 h-4 text-[#31372B]" /> },
        { id: 'edu_all', label: 'All Education & Classes', group: 'education', type: 'education', serviceCategoryKey: 'all', icon: <GraduationCap className="w-4 h-4 text-[#31372B]" /> },
        { id: 'job_all', label: 'All Jobs & Recruitment', group: 'jobs', type: 'job', serviceCategoryKey: 'all', icon: <Briefcase className="w-4 h-4 text-[#31372B]" /> }
      );
    }

    return opts;
  }, [taxonomyCategories, categories]);

  // 7 Minimal Quick-Access Mini-Cards directly below Search Bar
  const quickAccessMiniCards = useMemo(
    () => [
      {
        id: 'ayurveda',
        title: 'Ayurveda',
        hint: 'Herbs & clinics',
        view: 'ayurveda' as const,
        icon: <HeartHandshake className="w-4 h-4" />,
      },
      {
        id: 'trip_planner',
        title: 'Trip Planner',
        hint: 'Custom routes',
        view: 'trip_planner' as const,
        icon: <Compass className="w-4 h-4" />,
      },
      {
        id: 'rides',
        title: 'Book a Ride',
        hint: 'Tuk, car & van',
        view: 'rides' as const,
        icon: <Car className="w-4 h-4" />,
      },
      {
        id: 'crop_health',
        title: 'Crop Health',
        hint: 'Leaf scan & care',
        view: 'crop_health' as const,
        icon: <Sprout className="w-4 h-4" />,
      },
      {
        id: 'mental_wellbeing',
        title: 'Wellbeing',
        hint: 'Private AI care',
        view: 'mental_wellbeing' as const,
        icon: <Heart className="w-4 h-4" />,
      },
      {
        id: 'lost_found',
        title: 'Lost & Found',
        hint: 'Island recovery',
        view: 'lost_found' as const,
        icon: <Radar className="w-4 h-4" />,
      },
      {
        id: 'rentals',
        title: 'Rentals',
        hint: 'Homes, land, cars',
        view: 'rentals' as const,
        icon: <Building2 className="w-4 h-4" />,
      },
      {
        id: 'sign_language',
        title: 'Sign Studio',
        hint: 'Voice & text avatar',
        view: 'sign_language' as const,
        icon: <Hand className="w-4 h-4" />,
      },
      {
        id: 'first_aid',
        title: 'First Aid',
        hint: '24/7 AI triage',
        view: 'first_aid' as const,
        icon: <HeartPulse className="w-4 h-4" />,
      },
      {
        id: 'streaming',
        title: 'Streaming',
        hint: 'Watch & live talk',
        view: 'streaming' as const,
        icon: <Clapperboard className="w-4 h-4" />,
      },
    ],
    []
  );

  // Curated Horizontal Service & Role Cards + Any Dynamic Supabase Taxonomy Roles
  const baseRoleCards: RoleRailCard[] = useMemo(() => {
    const coreCards: RoleRailCard[] = [
      {
        id: 'all',
        label: 'All',
        subtitle: 'Complete local feed',
        group: 'all',
        type: 'all',
        keywords: ['all', 'everything', 'marketplace', 'discover'],
        icon: <Layers className="w-4 h-4" />,
      },
      {
        id: 'retail_stores',
        label: 'Retail Stores',
        subtitle: 'Verified shelves & groceries',
        group: 'retail',
        type: 'product',
        productCategoryKey: 'all',
        keywords: ['retail', 'store', 'shop', 'grocery', 'supermarket', 'product', 'produce', 'electronics', 'clothing', 'spices', 'rice'],
        icon: <StoreIcon className="w-4 h-4" />,
      },
      {
        id: 'architect',
        label: 'Architects',
        subtitle: 'Chartered plans & interiors',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'architect',
        keywords: ['architect', 'architecture', 'blueprint', 'house plan', 'floorplan', 'interior', 'design', 'building'],
        icon: <DraftingCompass className="w-4 h-4" />,
      },
      {
        id: 'carpenter',
        label: 'Carpenters',
        subtitle: 'Woodwork & custom joinery',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'carpenter',
        keywords: ['carpenter', 'carpentry', 'wood', 'timber', 'furniture', 'teak', 'cabinet', 'door', 'roof'],
        icon: <Hammer className="w-4 h-4" />,
      },
      {
        id: 'mechanic',
        label: 'Mechanics',
        subtitle: 'Auto & engine repair',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'mechanic',
        keywords: ['mechanic', 'repair', 'garage', 'engine', 'car', 'motorcycle', 'bike', 'brake', 'oil', 'vehicle', 'tyre'],
        icon: <Wrench className="w-4 h-4" />,
      },
      {
        id: 'beauty_parlour',
        label: 'Beauty Parlours',
        subtitle: 'Bridal, facial & skincare',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'beauty_parlour',
        keywords: ['beauty', 'parlour', 'parlor', 'bridal', 'makeup', 'facial', 'skincare', 'manicure', 'pedicure', 'dressing'],
        icon: <Sparkles className="w-4 h-4" />,
      },
      {
        id: 'salon',
        label: 'Salons',
        subtitle: 'Hair styling & grooming',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'salon',
        keywords: ['salon', 'hair', 'barber', 'haircut', 'grooming', 'beard', 'keratin', 'color'],
        icon: <Scissors className="w-4 h-4" />,
      },
      {
        id: 'hospitality',
        label: 'Hospitality & Villas',
        subtitle: 'Stays, dining & resorts',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'hospitality',
        keywords: ['hospitality', 'villa', 'hotel', 'restaurant', 'dining', 'resort', 'stay', 'room', 'guest', 'catering'],
        icon: <Utensils className="w-4 h-4" />,
      },
      {
        id: 'delivery',
        label: 'Delivery',
        subtitle: 'Courier & same-day riders',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'delivery',
        keywords: ['delivery', 'courier', 'parcel', 'express', 'logistics', 'shipping', 'pickup'],
        icon: <Truck className="w-4 h-4" />,
      },
      {
        id: 'guide',
        label: 'Tour Guides',
        subtitle: 'Local heritage & safaris',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'guide',
        keywords: ['tour', 'guide', 'travel', 'safari', 'heritage', 'excursion', 'kandy', 'ella', 'sigiriya'],
        icon: <Compass className="w-4 h-4" />,
      },
      {
        id: 'ayurvedic',
        label: 'Ayurvedic Clinics',
        subtitle: 'Traditional practitioners',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'ayurvedic',
        keywords: ['ayurvedic', 'ayurveda', 'herbal', 'doctor', 'clinic', 'panchakarma', 'oil', 'traditional'],
        icon: <HeartHandshake className="w-4 h-4" />,
      },
      {
        id: 'pharmacy',
        label: 'Pharmacies',
        subtitle: 'Medicines & wellness',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'pharmacy',
        keywords: ['pharmacy', 'medicine', 'prescription', 'chemist', 'tablet', 'healthcare', 'drug'],
        icon: <Pill className="w-4 h-4" />,
      },
      {
        id: 'engineer',
        label: 'Engineers',
        subtitle: 'Structural, solar & MEP',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'engineer',
        keywords: ['engineer', 'engineering', 'structural', 'civil', 'electrical', 'solar', 'inspection', 'qs'],
        icon: <HardHat className="w-4 h-4" />,
      },
      {
        id: 'labour',
        label: 'Skilled Labour',
        subtitle: 'Masons, electricians & trade',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'labour',
        keywords: ['labour', 'labor', 'mason', 'electrician', 'plumber', 'welder', 'painter', 'handyman', 'tiling'],
        icon: <Users className="w-4 h-4" />,
      },
      {
        id: 'education',
        label: 'Education',
        subtitle: 'Tutors, classes & institutes',
        group: 'education',
        type: 'education',
        serviceCategoryKey: 'all',
        keywords: ['education', 'tutor', 'class', 'tuition', 'maths', 'science', 'english', 'o/l', 'a/l', 'institute', 'course'],
        icon: <GraduationCap className="w-4 h-4" />,
      },
      {
        id: 'jobs',
        label: 'Jobs',
        subtitle: 'Verified local openings',
        group: 'jobs',
        type: 'job',
        serviceCategoryKey: 'all',
        keywords: ['job', 'jobs', 'hiring', 'career', 'vacancy', 'salary', 'employment', 'work', 'recruitment'],
        icon: <Briefcase className="w-4 h-4" />,
      },
      {
        id: 'other',
        label: 'Other Services',
        subtitle: 'Specialized consultants',
        group: 'services',
        type: 'service',
        serviceCategoryKey: 'other',
        keywords: ['other', 'service', 'specialist', 'consulting', 'freelance', 'legal', 'photography'],
        icon: <Sparkles className="w-4 h-4" />,
      },
    ];

    const knownKeys = new Set(coreCards.map(c => c.serviceCategoryKey || c.id));
    taxonomyCategories
      .filter(t => t.is_enabled && t.slug && !knownKeys.has(t.slug) && t.slug !== 'store')
      .forEach(t => {
        const groupName = (t.group_name || '').toLowerCase();
        if (groupName.includes('education')) {
          coreCards.push({
            id: `edu_${t.slug}`,
            label: t.name,
            subtitle: 'Education specialty',
            group: 'education',
            type: 'education',
            serviceCategoryKey: t.slug,
            keywords: [t.name.toLowerCase(), t.slug.toLowerCase()],
            icon: renderTaxonomyIcon(t.icon, 'w-4 h-4'),
          });
        } else if (groupName.includes('job')) {
          coreCards.push({
            id: `job_${t.slug}`,
            label: t.name,
            subtitle: 'Hiring category',
            group: 'jobs',
            type: 'job',
            serviceCategoryKey: t.slug,
            keywords: [t.name.toLowerCase(), t.slug.toLowerCase()],
            icon: renderTaxonomyIcon(t.icon, 'w-4 h-4'),
          });
        } else {
          coreCards.push({
            id: `srv_${t.slug}`,
            label: t.name,
            subtitle: 'Local specialists',
            group: 'services',
            type: 'service',
            serviceCategoryKey: t.slug,
            keywords: [t.name.toLowerCase(), t.slug.toLowerCase()],
            icon: renderTaxonomyIcon(t.icon, 'w-4 h-4'),
          });
        }
      });

    return coreCards;
  }, [taxonomyCategories]);

  // Live service matching helper
  const matchesServiceRole = React.useCallback((srv: any, catKey: string) => {
    if (!catKey || catKey === 'all') return true;
    const catLower = catKey.toLowerCase();
    const srvCat = (srv.category || '').toLowerCase();
    const textContent = `${srv.title || ''} ${srv.description || ''} ${srv.providerName || ''}`.toLowerCase();

    return (
      srvCat === catLower ||
      (catLower === 'guide' && (srvCat === 'guide' || srvCat === 'tourism' || textContent.includes('tour') || textContent.includes('guide'))) ||
      (catLower === 'delivery' && (srvCat === 'delivery' || srvCat === 'logistics' || textContent.includes('delivery') || textContent.includes('courier'))) ||
      (catLower === 'mechanic' && (srvCat === 'mechanic' || srvCat === 'technical' || textContent.includes('mechanic') || textContent.includes('repair') || textContent.includes('auto'))) ||
      (catLower === 'ayurvedic' && (srvCat === 'ayurvedic' || srvCat === 'healthcare' || textContent.includes('ayurved') || textContent.includes('herbal'))) ||
      (catLower === 'pharmacy' && (srvCat === 'pharmacy' || srvCat === 'healthcare' || textContent.includes('pharmacy') || textContent.includes('medicine'))) ||
      (catLower === 'hospitality' && (srvCat === 'hospitality' || textContent.includes('hotel') || textContent.includes('restaurant') || textContent.includes('villa') || textContent.includes('dining'))) ||
      (catLower === 'carpenter' && (srvCat === 'carpenter' || (srvCat === 'trades' && (textContent.includes('carpenter') || textContent.includes('carpentry'))))) ||
      ((catLower === 'architect' || catLower === 'architecture') && (srvCat === 'architect' || srvCat === 'trades' || textContent.includes('architect'))) ||
      ((catLower === 'engineer' || catLower === 'engineering') && (srvCat === 'engineer' || srvCat === 'trades' || textContent.includes('engineer'))) ||
      (catLower === 'labour' && (srvCat === 'labour' || srvCat === 'trades' || textContent.includes('labour') || textContent.includes('labor'))) ||
      (catLower === 'beauty_parlour' && (srvCat === 'beauty_parlour' || srvCat === 'beauty' || textContent.includes('parlour') || textContent.includes('parlor') || textContent.includes('bridal'))) ||
      (catLower === 'salon' && (srvCat === 'salon' || srvCat === 'beauty' || textContent.includes('salon') || textContent.includes('hair') || textContent.includes('grooming'))) ||
      (catLower === 'other' && (srvCat === 'other' || srvCat === 'trades' || srvCat === 'professional'))
    );
  }, []);

  // Filtered services based on category and search query
  const filteredServices = useMemo(() => {
    return serviceListings
      .filter(srv => {
        if (discoveryCategory !== 'all' && !matchesServiceRole(srv, discoveryCategory)) {
          return false;
        }
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const match =
            (srv.title && srv.title.toLowerCase().includes(q)) ||
            (srv.description && srv.description.toLowerCase().includes(q)) ||
            (srv.providerName && srv.providerName.toLowerCase().includes(q)) ||
            (srv.category && srv.category.toLowerCase().includes(q));
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortOption === 'rating_desc') {
          const countA = a.reviewCount ?? 0;
          const countB = b.reviewCount ?? 0;
          const hasRatingA = countA > 0 && a.averageRating != null;
          const hasRatingB = countB > 0 && b.averageRating != null;
          if (hasRatingA !== hasRatingB) return hasRatingA ? -1 : 1;
          if (hasRatingA && hasRatingB) {
            const diff = Number(b.averageRating) - Number(a.averageRating);
            if (diff !== 0) return diff;
            if (countB !== countA) return countB - countA;
          }
          return 0;
        }
        if (sortOption === 'price_asc' || sortOption === 'price_desc') {
          const priceA = a.basePrice ?? 0;
          const priceB = b.basePrice ?? 0;
          return sortOption === 'price_asc' ? priceA - priceB : priceB - priceA;
        }
        if (sortOption === 'distance') {
          const dA = a.distanceKm ?? 999999;
          const dB = b.distanceKm ?? 999999;
          return dA - dB;
        }
        return 0;
      });
  }, [serviceListings, discoveryCategory, searchQuery, sortOption, matchesServiceRole]);

  // Filtered education classes based on category and search query
  const filteredEducation = useMemo(() => {
    return educationClasses.filter(c => {
      if (discoveryCategory !== 'all') {
        const catLower = discoveryCategory.toLowerCase();
        const providerSubType = String(c.provider?.providerType || (c.provider as any)?.provider_type || '').toLowerCase();
        const text = `${c.title || ''} ${c.subject || ''} ${c.level || ''} ${c.teacher_name || ''} ${c.institution_name || ''}`.toLowerCase();
        const matches =
          catLower === 'education' ||
          (catLower === 'tutor' && (providerSubType === 'tutor' || (!providerSubType && !c.institution_name))) ||
          (catLower === 'institute' && (providerSubType === 'institute' || (!providerSubType && Boolean(c.institution_name)))) ||
          (catLower === 'tutor_maths' && text.includes('math')) ||
          (catLower === 'tutor_science' && (text.includes('science') || text.includes('physics') || text.includes('chemistry') || text.includes('bio'))) ||
          (catLower === 'tutor_languages' && (text.includes('english') || text.includes('language') || text.includes('ielts'))) ||
          (catLower === 'tech_coding' && (text.includes('code') || text.includes('program') || text.includes('python') || text.includes('tech')));
        if (!matches) return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchTitle = c.title?.toLowerCase().includes(q);
        const matchSubject = c.subject?.toLowerCase().includes(q);
        const matchTeacher = c.teacher_name?.toLowerCase().includes(q);
        const matchLevel = c.level?.toLowerCase().includes(q);
        const matchInst = c.institution_name?.toLowerCase().includes(q);
        if (!matchTitle && !matchSubject && !matchTeacher && !matchLevel && !matchInst) return false;
      }
      return true;
    });
  }, [educationClasses, discoveryCategory, searchQuery]);

  // Filtered jobs based on category and search query
  const filteredJobs = useMemo(() => {
    return jobPostings.filter(j => {
      if (discoveryCategory !== 'all') {
        const catLower = discoveryCategory.toLowerCase();
        const roleCat = (j.role_category || '').toLowerCase();
        const text = `${j.title || ''} ${j.description || ''} ${j.company_name || ''} ${roleCat}`.toLowerCase();
        const matches =
          catLower === 'jobs' ||
          catLower === 'job' ||
          catLower === 'employer' ||
          (catLower === 'job_tech' && (text.includes('tech') || text.includes('software') || text.includes('developer'))) ||
          (catLower === 'job_retail' && (text.includes('retail') || text.includes('store') || text.includes('cashier') || text.includes('sales'))) ||
          (catLower === 'job_trades' && (text.includes('trade') || text.includes('mechanic') || text.includes('electrician') || text.includes('mason') || text.includes('carpenter'))) ||
          (catLower === 'job_hospitality' && (text.includes('hotel') || text.includes('chef') || text.includes('restaurant') || text.includes('waiter'))) ||
          (catLower === 'job_education' && (text.includes('teach') || text.includes('tutor') || text.includes('lecturer') || text.includes('school')));
        if (!matches) return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchTitle = j.title?.toLowerCase().includes(q);
        const matchCompany = j.company_name?.toLowerCase().includes(q);
        const matchCat = j.role_category?.toLowerCase().includes(q);
        const matchDesc = j.description?.toLowerCase().includes(q);
        if (!matchTitle && !matchCompany && !matchCat && !matchDesc) return false;
      }
      return true;
    });
  }, [jobPostings, discoveryCategory, searchQuery]);

  const rawProductDomainError = productsError || storesError;
  const rawServiceDomainError = servicesError || providersError;
  const rawExtraDomainError = extraFetchError;

  const productDomainError = rawProductDomainError
    ? sanitizeUserErrorMessage(rawProductDomainError, FRIENDLY_LISTINGS_ERROR)
    : null;
  const serviceDomainError = rawServiceDomainError
    ? sanitizeUserErrorMessage(rawServiceDomainError, FRIENDLY_LISTINGS_ERROR)
    : null;
  const extraDomainError = rawExtraDomainError
    ? sanitizeUserErrorMessage(rawExtraDomainError, FRIENDLY_LISTINGS_ERROR)
    : null;
  const sanitizedDiscoveryError = discoveryError
    ? sanitizeUserErrorMessage(discoveryError, FRIENDLY_LISTINGS_ERROR)
    : null;

  const visibleProducts = productDomainError ? [] : filteredProducts;
  const visibleServices = serviceDomainError ? [] : filteredServices;
  const visibleEducation = extraDomainError ? [] : filteredEducation;
  const visibleJobs = extraDomainError ? [] : filteredJobs;

  // Compute dynamic relevance score + live item tally for every Role Card when user searches
  const scoredRoleCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    const enriched = baseRoleCards.map((card, originalIndex) => {
      // Count real live items inside this role card (subject to active searchQuery if present)
      let liveCount = 0;
      if (card.id === 'all') {
        liveCount = visibleProducts.length + visibleServices.length + visibleEducation.length + visibleJobs.length;
      } else if (card.id === 'retail_stores') {
        liveCount = visibleProducts.length;
      } else if (card.group === 'services' && card.serviceCategoryKey) {
        const srvMatches = visibleServices.filter(s => matchesServiceRole(s, card.serviceCategoryKey!)).length;
        const providerMatches = serviceProviders.filter(p => {
          const pt = String(p.providerType || p.provider_type || '').toLowerCase();
          const key = card.serviceCategoryKey!.toLowerCase();
          const matchRole = pt === key || (key === 'beauty_parlour' && pt === 'beauty');
          if (!matchRole) return false;
          if (!q) return true;
          const pText = `${p.businessName || p.name || ''} ${p.description || ''} ${p.city || ''}`.toLowerCase();
          return pText.includes(q);
        }).length;
        liveCount = Math.max(srvMatches, providerMatches);
      } else if (card.group === 'education') {
        liveCount = visibleEducation.length;
      } else if (card.group === 'jobs') {
        liveCount = visibleJobs.length;
      }

      // Compute search relevance score for bubbling matching role cards to the front
      let score = 0;
      if (q && card.id !== 'all') {
        const labelLower = card.label.toLowerCase();
        if (labelLower === q || card.serviceCategoryKey === q) {
          score += 120;
        } else if (labelLower.includes(q)) {
          score += 75;
        }
        tokens.forEach(tok => {
          if (labelLower.includes(tok)) score += 30;
          if (card.keywords.some(kw => kw.includes(tok) || tok.includes(kw))) score += 24;
        });
        if (liveCount > 0) {
          score += 20 + Math.min(liveCount, 10);
        }
      }

      return {
        card,
        liveCount,
        score,
        isHighlighted: q.length > 0 && score > 0 && card.id !== 'all',
        originalIndex,
      };
    });

    if (!q) {
      return enriched;
    }

    // Bubble matching role cards cleanly behind 'All' while preserving original order for ties
    return [...enriched].sort((a, b) => {
      if (a.card.id === 'all') return -1;
      if (b.card.id === 'all') return 1;
      if (b.score !== a.score) return b.score - a.score;
      return a.originalIndex - b.originalIndex;
    });
  }, [baseRoleCards, searchQuery, visibleProducts.length, visibleServices, visibleEducation.length, visibleJobs.length, serviceProviders, matchesServiceRole]);

  // Matching Verified Provider Highlights (strictly real verified serviceProviders matching current query/role)
  const matchingProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activeRoleKey = discoveryFilterType === 'service' && discoveryCategory !== 'all'
      ? discoveryCategory.toLowerCase()
      : null;

    if (!q && !activeRoleKey) return [];

    return serviceProviders
      .filter(p => {
        if (p.status && p.status !== 'approved') return false;
        const pt = String(p.providerType || p.provider_type || '').toLowerCase();
        if (activeRoleKey) {
          const matchesActive =
            pt === activeRoleKey ||
            (activeRoleKey === 'beauty_parlour' && pt === 'beauty') ||
            (activeRoleKey === 'architect' && pt.includes('architect')) ||
            (activeRoleKey === 'carpenter' && pt.includes('carpenter')) ||
            (activeRoleKey === 'mechanic' && pt.includes('mechanic'));
          if (!matchesActive) return false;
        }
        if (q) {
          const text = `${p.businessName || ''} ${p.name || ''} ${p.description || ''} ${p.city || ''} ${pt}`.toLowerCase();
          return text.includes(q);
        }
        return true;
      })
      .slice(0, 6);
  }, [serviceProviders, searchQuery, discoveryFilterType, discoveryCategory]);

  // Featured Local Showcase (real verified stores & top in-stock products — zero fabricated data)
  const featuredStoreSpotlights = useMemo(() => {
    if (discoveryFilterType !== 'all' || searchQuery.trim() || stores.length === 0) return [];
    const approvedStores = stores.filter(s => s.status === 'approved');
    const sourceStores = approvedStores.length > 0 ? approvedStores : stores;

    return sourceStores.slice(0, 4).map(store => {
      const storeProducts = products.filter(p => p.storeId === store.id && p.stockState !== 'out_of_stock');
      const heroProduct = storeProducts[0];
      return {
        store,
        productCount: storeProducts.length,
        heroProduct,
      };
    });
  }, [stores, products, discoveryFilterType, searchQuery]);

  // Active role card definition for Focused Role View banner
  const activeRoleCard = useMemo(() => {
    if (focusedRoleId) {
      const found = baseRoleCards.find(c => c.id === focusedRoleId);
      if (found && found.id !== 'all') return found;
    }
    if (discoveryFilterType === 'product' && selectedCategory === 'all') {
      return baseRoleCards.find(c => c.id === 'retail_stores') || null;
    }
    if (discoveryFilterType === 'service' && discoveryCategory !== 'all') {
      return baseRoleCards.find(c => c.serviceCategoryKey === discoveryCategory) || null;
    }
    if (discoveryFilterType === 'education') {
      return baseRoleCards.find(c => c.id === 'education') || null;
    }
    if (discoveryFilterType === 'job') {
      return baseRoleCards.find(c => c.id === 'jobs') || null;
    }
    return null;
  }, [focusedRoleId, baseRoleCards, discoveryFilterType, selectedCategory, discoveryCategory]);

  const handleSelectRoleCard = (card: RoleRailCard) => {
    if (card.id === 'all') {
      setFocusedRoleId(null);
      setDiscoveryFilterType('all');
      setSelectedCategory('all');
      setDiscoveryCategory('all');
      return;
    }
    setFocusedRoleId(card.id);
    if (card.group === 'retail') {
      setDiscoveryFilterType('product');
      setSelectedCategory((card.productCategoryKey as any) || 'all');
      setDiscoveryCategory('all');
    } else if (card.group === 'services') {
      setDiscoveryFilterType('service');
      setDiscoveryCategory(card.serviceCategoryKey || 'all');
      setSelectedCategory('all');
    } else if (card.group === 'education') {
      setDiscoveryFilterType('education');
      setDiscoveryCategory(card.serviceCategoryKey || 'all');
      setSelectedCategory('all');
    } else if (card.group === 'jobs') {
      setDiscoveryFilterType('job');
      setDiscoveryCategory(card.serviceCategoryKey || 'all');
      setSelectedCategory('all');
    }
  };

  // Current active category label & icon for dropdown & modals
  const getCurrentCategorySelection = () => {
    if (discoveryFilterType === 'all') {
      return {
        id: 'all',
        label: 'All Marketplace Listings',
        icon: <Layers className="w-3.5 h-3.5 text-[#31372B]" />,
      };
    }
    if (discoveryFilterType === 'product') {
      if (selectedCategory === 'all') {
        return {
          id: 'retail_all',
          label: 'Retail Products',
          icon: <ShoppingBag className="w-3.5 h-3.5 text-[#31372B]" />,
        };
      }
      const matched = categories.find(c => c.id === selectedCategory);
      const CatIcon = matched ? getRetailCategoryIconComponent(matched.id) : ShoppingBag;
      return {
        id: `retail_${selectedCategory}`,
        label: matched ? matched.name : 'Retail Products',
        icon: <CatIcon className="w-3.5 h-3.5 text-[#31372B]" />,
      };
    }
    if (discoveryFilterType === 'service') {
      const matchOpt = categoryOptions.find(opt => opt.serviceCategoryKey === discoveryCategory);
      if (matchOpt) {
        return { id: matchOpt.id, label: matchOpt.label, icon: matchOpt.icon };
      }
      return {
        id: `srv_${discoveryCategory}`,
        label: discoveryCategory === 'all' ? 'All Local Services' : discoveryCategory.replace(/_/g, ' '),
        icon: <Wrench className="w-3.5 h-3.5 text-[#31372B]" />,
      };
    }
    if (discoveryFilterType === 'education') {
      const matchOpt = categoryOptions.find(opt => opt.serviceCategoryKey === discoveryCategory && opt.group === 'education');
      if (matchOpt) {
        return { id: matchOpt.id, label: matchOpt.label, icon: matchOpt.icon };
      }
      return {
        id: 'edu_all',
        label: 'Education & Tutoring',
        icon: <GraduationCap className="w-3.5 h-3.5 text-[#31372B]" />,
      };
    }
    if (discoveryFilterType === 'job') {
      const matchOpt = categoryOptions.find(opt => opt.serviceCategoryKey === discoveryCategory && opt.group === 'jobs');
      if (matchOpt) {
        return { id: matchOpt.id, label: matchOpt.label, icon: matchOpt.icon };
      }
      return {
        id: 'job_all',
        label: 'Jobs & Recruitment',
        icon: <Briefcase className="w-3.5 h-3.5 text-[#31372B]" />,
      };
    }
    return {
      id: 'all',
      label: 'All Marketplace Listings',
      icon: <Layers className="w-3.5 h-3.5 text-[#31372B]" />,
    };
  };

  const currentSelection = getCurrentCategorySelection();

  const handleSelectCategory = (option: CategoryOption) => {
    if (option.id === 'all') {
      setFocusedRoleId(null);
      setDiscoveryFilterType('all');
      setSelectedCategory('all');
      setDiscoveryCategory('all');
    } else if (option.group === 'retail') {
      setFocusedRoleId('retail_stores');
      setDiscoveryFilterType('product');
      setSelectedCategory((option.productCategoryKey as any) || 'all');
      setDiscoveryCategory('all');
    } else if (option.group === 'services') {
      setFocusedRoleId(option.serviceCategoryKey || null);
      setDiscoveryFilterType('service');
      setDiscoveryCategory(option.serviceCategoryKey || 'all');
      setSelectedCategory('all');
    } else if (option.group === 'education') {
      setFocusedRoleId('education');
      setDiscoveryFilterType('education');
      setDiscoveryCategory(option.serviceCategoryKey || 'all');
      setSelectedCategory('all');
    } else if (option.group === 'jobs') {
      setFocusedRoleId('jobs');
      setDiscoveryFilterType('job');
      setDiscoveryCategory(option.serviceCategoryKey || 'all');
      setSelectedCategory('all');
    }
    setIsCategoryDropdownOpen(false);
  };

  const activeTabError =
    discoveryFilterType === 'product'
      ? productDomainError
      : discoveryFilterType === 'service'
      ? serviceDomainError
      : discoveryFilterType === 'education' || discoveryFilterType === 'job'
      ? extraDomainError
      : productDomainError || serviceDomainError || extraDomainError || sanitizedDiscoveryError;

  const isCatalogLoading =
    discoveryFilterType === 'product'
      ? isProductsLoading
      : discoveryFilterType === 'service'
      ? isServicesLoading
      : discoveryFilterType === 'education' || discoveryFilterType === 'job'
      ? isExtraLoading
      : isProductsLoading || isServicesLoading || isDiscoveryLoading || isExtraLoading;

  const totalResultsCount =
    discoveryFilterType === 'product'
      ? visibleProducts.length
      : discoveryFilterType === 'service'
      ? visibleServices.length
      : discoveryFilterType === 'education'
      ? visibleEducation.length
      : discoveryFilterType === 'job'
      ? visibleJobs.length
      : visibleProducts.length + visibleServices.length + visibleEducation.length + visibleJobs.length;

  const activeFiltersCount =
    (discoveryFilterType !== 'all' || selectedCategory !== 'all' || discoveryCategory !== 'all' ? 1 : 0) +
    (searchQuery ? 1 : 0) +
    (onlyInStock ? 1 : 0) +
    (onlyLocalDelivery ? 1 : 0) +
    Object.keys(filterAttributes).length;

  const handleClearAll = () => {
    setFocusedRoleId(null);
    setDiscoveryFilterType('all');
    setSelectedCategory('all');
    setDiscoveryCategory('all');
    setSearchQuery('');
    setOnlyInStock(false);
    setOnlyLocalDelivery(false);
    clearFilterAttributes();
    const cur = globalCurrency.displayCurrency;
    const defaultMax = cur === 'LKR' ? 500000 : cur === 'JPY' ? 200000 : cur === 'INR' ? 150000 : 2500;
    setPriceRange([0, defaultMax]);
  };

  const scrollRoleCarousel = (dir: 'left' | 'right') => {
    if (!roleCarouselRef.current) return;
    const delta = dir === 'left' ? -320 : 320;
    roleCarouselRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Auth notice banner */}
      {authNotice && (
        <div className="findora-glass text-[#31372B] p-3.5 sm:p-4 rounded-2xl text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bookmark className="w-4 h-4 text-[#F95C4B] shrink-0" />
            <span>{authNotice}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('auth')}
              className="min-h-[36px] px-4 py-1.5 findora-btn-coral rounded-xl font-bold cursor-pointer whitespace-nowrap"
            >
              Sign In &rarr;
            </button>
            <button
              type="button"
              onClick={() => setAuthNotice(null)}
              className="text-[#5C6355] hover:text-[#31372B] px-1.5 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* 1. CLEAN NAVBAR-FREE COMMAND WORKSPACE (Compact Back/Home + Master Search Bar + Utility Controls) */}
      <section className="space-y-3.5 text-[#31372B]">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="inline-flex items-center gap-2 h-11 px-4 rounded-2xl backdrop-blur-2xl bg-[#FAF7EE]/48 hover:bg-[#FAF7EE]/72 text-[#31372B] text-xs font-semibold transition-all cursor-pointer shadow-[0_8px_24px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.65)] shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>Home</span>
          </button>

          <div className="flex items-center gap-2 min-w-0 justify-end">
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className="inline-flex items-center gap-1.5 h-11 px-4 rounded-2xl backdrop-blur-2xl bg-[#FAF7EE]/48 hover:bg-[#FAF7EE]/72 text-[#31372B] text-xs font-semibold transition-all cursor-pointer min-w-0 shadow-[0_8px_24px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]"
              title="Change service location"
            >
              <MapPin className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
              <span className="truncate max-w-[115px] sm:max-w-[200px]">{location.city}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCurrencyModalOpen(true)}
              className="inline-flex items-center gap-1.5 h-11 px-4 rounded-2xl backdrop-blur-2xl bg-[#FAF7EE]/48 hover:bg-[#FAF7EE]/72 text-[#31372B] text-xs font-mono font-bold transition-all cursor-pointer shrink-0 shadow-[0_8px_24px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]"
              title="Change display currency"
            >
              <Coins className="w-3.5 h-3.5 text-[#F95C4B]" />
              <span>{globalCurrency.displayCurrency}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('basket')}
              className="hidden md:inline-flex items-center gap-1.5 h-11 px-4 rounded-2xl findora-btn-obsidian text-xs font-semibold cursor-pointer relative shrink-0"
              aria-label={`Cart (${totalBasketCount} items)`}
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#F95C4B]" />
              <span>Cart</span>
              {totalBasketCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-mono font-bold tabular-nums">
                  {totalBasketCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* MASTER SEARCH BAR */}
        <div className="findora-glass-elevated focus-within:ring-2 focus-within:ring-[#F95C4B]/35 rounded-3xl p-2 sm:p-2.5 transition-all">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 min-h-[46px] px-3">
              <Search className="w-4.5 h-4.5 text-[#F95C4B] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products, services, or stores..."
                aria-label="Master discovery search"
                className="w-full py-2 bg-transparent text-sm sm:text-base text-[#31372B] placeholder:text-[#5C6355]/80 focus:outline-none min-w-0 font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1.5 rounded-xl text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/8 cursor-pointer shrink-0"
                  aria-label="Clear search query"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 px-1 sm:px-0 pt-2 sm:pt-0 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsVoiceSearchOpen(true)}
                  className="h-11 px-3.5 findora-btn-coral rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="Voice Search (Sinhala, Tamil, English)"
                >
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Voice</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsVisualSearchOpen(true)}
                  className="h-11 px-3.5 glass-btn-secondary rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="Visual Photo Search"
                >
                  <Camera className="w-4 h-4 text-[#F95C4B] shrink-0" />
                  <span>Visual</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen(prev => !prev)}
                className={`h-11 px-3.5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-all ${
                  isFilterDrawerOpen || activeFiltersCount > 0
                    ? 'bg-[#31372B]/88 backdrop-blur-xl text-[#FAF7EE] shadow-[0_10px_24px_-8px_rgba(49,55,43,0.28)]'
                    : 'bg-[#FAF7EE]/55 backdrop-blur-xl text-[#31372B] hover:bg-[#FAF7EE]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
                }`}
                aria-expanded={isFilterDrawerOpen}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
                <span>Filters{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. QUICK-ACCESS HUB: 10 Minimal Icon-Accented Mini-Cards */}
      <section aria-label="Quick access tools">
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {quickAccessMiniCards.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.view)}
              className="group h-[84px] sm:h-[86px] px-2 py-2.5 rounded-3xl backdrop-blur-2xl bg-[#FAF7EE]/42 hover:bg-[#FAF7EE]/72 shadow-[0_12px_28px_-14px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.65)] hover:shadow-[0_18px_36px_-14px_rgba(49,55,43,0.16)] flex flex-col items-center justify-center gap-1.5 text-center transition-all cursor-pointer min-w-0"
            >
              <div className="w-9 h-9 rounded-2xl bg-[#F95C4B]/12 group-hover:bg-[#F95C4B] text-[#F95C4B] group-hover:text-[#FAF7EE] flex items-center justify-center shrink-0 transition-colors">
                {item.icon}
              </div>
              <span className="text-[11px] sm:text-xs font-bold text-[#31372B] whitespace-nowrap truncate w-full leading-tight">
                {item.title}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. HORIZONTAL SCROLLABLE SERVICE & ROLE CARDS CAROUSEL */}
      <section className="space-y-2.5" aria-label="Explore services and roles">
        <div className="flex items-center justify-between gap-3 px-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] text-[#5C6355] truncate">
              {searchQuery.trim()
                ? 'Matching Services & Roles'
                : 'Explore Services, Stores & Opportunities'}
            </h2>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scrollRoleCarousel('left')}
              className="w-8 h-8 rounded-full bg-[#FAF7EE]/48 backdrop-blur-xl hover:bg-[#31372B] text-[#31372B] hover:text-[#FAF7EE] shadow-[0_6px_16px_-6px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.6)] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Scroll service roles left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRoleCarousel('right')}
              className="w-8 h-8 rounded-full bg-[#FAF7EE]/48 backdrop-blur-xl hover:bg-[#31372B] text-[#31372B] hover:text-[#FAF7EE] shadow-[0_6px_16px_-6px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.6)] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Scroll service roles right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={roleCarouselRef}
          className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {scoredRoleCards.map(({ card, liveCount, isHighlighted }) => {
            const isSelected =
              (card.id === 'all' && discoveryFilterType === 'all' && !activeRoleCard) ||
              (activeRoleCard?.id === card.id);

            return (
              <button
                key={card.id}
                type="button"
                onClick={() => handleSelectRoleCard(card)}
                className={`snap-start shrink-0 w-[164px] sm:w-[180px] rounded-3xl p-3 sm:p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'bg-[#31372B]/90 backdrop-blur-2xl text-[#FAF7EE] shadow-[0_16px_34px_-12px_rgba(49,55,43,0.34)]'
                    : isHighlighted
                    ? 'bg-[#FAF7EE]/72 backdrop-blur-2xl text-[#31372B] shadow-[0_14px_30px_-12px_rgba(249,92,75,0.22),inset_0_1px_0_rgba(255,255,255,0.75)]'
                    : 'backdrop-blur-2xl bg-[#FAF7EE]/42 hover:bg-[#FAF7EE]/72 text-[#31372B] shadow-[0_10px_26px_-12px_rgba(49,55,43,0.10),inset_0_1px_0_rgba(255,255,255,0.6)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-[#F95C4B] text-[#FAF7EE]'
                        : isHighlighted
                        ? 'bg-[#F95C4B]/15 text-[#F95C4B]'
                        : 'bg-[#E8DEC8]/45 text-[#31372B]'
                    }`}
                  >
                    {card.icon}
                  </div>
                  <span
                    className={`text-[11px] font-mono font-bold tabular-nums ${
                      isSelected ? 'text-[#FAF7EE]/85' : isHighlighted ? 'text-[#C93B2B]' : 'text-[#5C6355]'
                    }`}
                  >
                    {liveCount}
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="text-xs font-bold leading-snug truncate">
                    {card.label}
                  </div>
                  <div
                    className={`text-[11px] truncate mt-0.5 ${
                      isSelected ? 'text-[#FAF7EE]/75' : 'text-[#5C6355]'
                    }`}
                  >
                    {card.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* FOCUSED ROLE HERO BANNER (Shown when a specific Role Card is selected) */}
      {activeRoleCard && (
        <div className="findora-glass-elevated rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#31372B] text-[#F95C4B] flex items-center justify-center shrink-0">
              {activeRoleCard.icon}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectRoleCard(baseRoleCards[0])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>All Discovery</span>
                </button>
                <span className="text-[#31372B]/25">·</span>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#5C6355] truncate">
                  {location.city}
                </span>
              </div>
              <h1 className="font-editorial text-lg sm:text-xl font-bold text-[#31372B] truncate mt-0.5">
                {activeRoleCard.label}
              </h1>
              <p className="text-xs text-[#5C6355] truncate">
                {activeRoleCard.subtitle} · {totalResultsCount} verified match{totalResultsCount === 1 ? '' : 'es'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSelectRoleCard(baseRoleCards[0])}
            className="min-h-[40px] px-4 py-2 glass-btn-secondary rounded-2xl text-xs font-semibold cursor-pointer self-start sm:self-center whitespace-nowrap"
          >
            Back to All Discovery
          </button>
        </div>
      )}

      {/* COLLAPSIBLE FILTER & CATEGORY DRAWER */}
      {isFilterDrawerOpen && (
        <div className="findora-glass rounded-3xl p-4 sm:p-5 space-y-4 text-[#31372B]">
          <div className="flex items-center justify-between pb-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider font-mono">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#F95C4B]" />
              <span>Refine Results</span>
            </div>
            <div className="flex items-center gap-3">
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-xs font-bold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Reset All
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[#5C6355] hover:text-[#31372B] cursor-pointer"
                aria-label="Close filters drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            {/* Category Taxonomy Picker */}
            <div className="space-y-1.5" ref={categoryDropdownRef}>
              <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#5C6355]">
                Department / Category
              </label>
              <div className="relative">
                <button
                  type="button"
                  id="marketplace-category-select-btn"
                  onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                  aria-expanded={isCategoryDropdownOpen}
                  aria-haspopup="listbox"
                  className="w-full min-h-[42px] px-3.5 glass-input text-xs font-semibold text-[#31372B] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="shrink-0 text-[#F95C4B]">{currentSelection.icon}</span>
                    <span className="truncate">{currentSelection.label}</span>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-[#5C6355] shrink-0 transition-transform ${isCategoryDropdownOpen ? 'rotate-180 text-[#F95C4B]' : ''}`} />
                </button>

                {isCategoryDropdownOpen && (
                  <div
                    role="listbox"
                    aria-labelledby="marketplace-category-select-btn"
                    className="absolute left-0 top-full mt-2 z-30 w-full sm:w-80 max-h-[360px] overflow-hidden flex flex-col findora-glass-elevated rounded-3xl text-xs text-[#31372B]"
                  >
                    <div className="p-2.5 bg-[#FAF7EE]/45 flex items-center gap-2">
                      <Search className="w-3.5 h-3.5 text-[#5C6355] shrink-0" />
                      <input
                        ref={categorySearchInputRef}
                        type="text"
                        value={categorySearchQuery}
                        onChange={(e) => setCategorySearchQuery(e.target.value)}
                        placeholder="Filter categories..."
                        className="w-full text-xs bg-transparent outline-none text-[#31372B] placeholder-[#5C6355]"
                      />
                    </div>
                    <div className="overflow-y-auto space-y-0.5 p-1.5 flex-1">
                      {categoryOptions
                        .filter(opt => !categorySearchQuery || opt.label.toLowerCase().includes(categorySearchQuery.toLowerCase()))
                        .map(opt => {
                          const isSelected = currentSelection.id === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => handleSelectCategory(opt)}
                              className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${
                                isSelected ? 'bg-[#31372B] text-[#FAF7EE] font-bold' : 'hover:bg-[#31372B]/[0.05] text-[#31372B]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="shrink-0">{opt.icon}</span>
                                <span className="truncate">{opt.label}</span>
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Fulfilment & Stock */}
            <div className="space-y-2">
              <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#5C6355]">
                Fulfilment &amp; Availability
              </label>
              <label className="flex items-center gap-2 text-xs text-[#31372B] cursor-pointer min-h-[28px]">
                <input
                  type="checkbox"
                  checked={onlyLocalDelivery}
                  onChange={(e) => setOnlyLocalDelivery(e.target.checked)}
                  className="rounded accent-[#F95C4B]"
                />
                <span>Delivers to {location.postalCode || location.city} only</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-[#31372B] cursor-pointer min-h-[28px]">
                <input
                  type="checkbox"
                  checked={onlyInStock}
                  onChange={(e) => setOnlyInStock(e.target.checked)}
                  className="rounded accent-[#F95C4B]"
                />
                <span>In Stock Only</span>
              </label>
            </div>

            {/* Price Ceiling */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider">
                <span className="text-[#5C6355]">Max Price</span>
                <span className="text-[#C93B2B] tabular-nums">
                  {formatCurrencyAmount(priceRange[1], globalCurrency.displayCurrency)}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={globalCurrency.displayCurrency === 'LKR' ? 500000 : globalCurrency.displayCurrency === 'JPY' ? 200000 : 2500}
                step={globalCurrency.displayCurrency === 'LKR' ? 500 : globalCurrency.displayCurrency === 'JPY' ? 100 : 10}
                value={priceRange[1]}
                onChange={(e) => setPriceRange([priceRange[0], Number(e.target.value)])}
                className="w-full accent-[#F95C4B] cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* 4. UNIFIED TOOLBAR: Mode Tabs + Result Tally + Sort */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[
            { id: 'all', label: 'All' },
            { id: 'product', label: 'Products' },
            { id: 'service', label: 'Services' },
            { id: 'education', label: 'Education' },
            { id: 'job', label: 'Jobs' },
          ].map((tab) => {
            const isTabActive = discoveryFilterType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setDiscoveryFilterType(tab.id as any);
                  if (tab.id === 'all') {
                    setFocusedRoleId(null);
                    setSelectedCategory('all');
                    setDiscoveryCategory('all');
                  } else if (tab.id === 'product') {
                    setFocusedRoleId('retail_stores');
                    setDiscoveryCategory('all');
                  } else if (tab.id === 'service') {
                    setFocusedRoleId(null);
                    setSelectedCategory('all');
                  } else if (tab.id === 'education') {
                    setFocusedRoleId('education');
                    setSelectedCategory('all');
                    setDiscoveryCategory('all');
                  } else if (tab.id === 'job') {
                    setFocusedRoleId('jobs');
                    setSelectedCategory('all');
                    setDiscoveryCategory('all');
                  }
                }}
                className={`min-h-[38px] px-4 py-1.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isTabActive
                    ? 'findora-btn-obsidian'
                    : 'bg-[#FAF7EE]/45 backdrop-blur-xl hover:bg-[#FAF7EE]/75 text-[#5C6355] hover:text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 text-xs shrink-0">
          <span className="text-[#5C6355] font-mono whitespace-nowrap">
            <strong className="text-[#31372B] tabular-nums">{totalResultsCount}</strong> results
          </span>
          <select
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value as any)}
            className="min-h-[38px] px-3 py-1.5 glass-input text-xs font-medium text-[#31372B] cursor-pointer"
            aria-label="Sort marketplace results"
          >
            <option value="recommended">Recommended</option>
            <option value="rating_desc">Highest Rated</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* 5. UNIFIED DYNAMIC RESULTS FEED */}
      <section className="space-y-7">
        {activeTabError && totalResultsCount > 0 && (
          <div className="p-4 findora-glass rounded-3xl text-xs text-[#31372B] flex items-center justify-between gap-3">
            <div>
              <strong className="block font-bold">Catalog Notice</strong>
              <span className="text-[#5C6355]">Some listings couldn&apos;t be loaded right now. Please try again.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                void loadProducts();
                void loadStores();
                void loadServiceProviders();
                void loadServiceListings();
                void loadDiscoveryItems();
                void loadExtraMarketplaceData();
              }}
              className="min-h-[36px] px-4 py-1.5 findora-btn-coral rounded-xl font-bold shrink-0 cursor-pointer text-xs whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        )}

        {isCatalogLoading ? (
          <div className="findora-glass rounded-3xl p-12 text-center text-[#31372B] space-y-3">
            <Loader2 className="w-8 h-8 text-[#F95C4B] animate-spin mx-auto" />
            <h2 className="font-editorial text-base font-bold text-[#31372B]">Loading marketplace items...</h2>
            <p className="text-xs text-[#5C6355]">Fetching verified listings.</p>
          </div>
        ) : activeTabError && totalResultsCount === 0 ? (
          <div className="findora-glass rounded-3xl p-8 sm:p-12 text-center text-[#31372B] space-y-3.5">
            <Info className="w-10 h-10 text-[#F95C4B] mx-auto" />
            <h2 className="font-editorial text-lg font-bold text-[#31372B]">
              We couldn&rsquo;t load listings right now
            </h2>
            <p className="text-xs text-[#5C6355] max-w-md mx-auto leading-relaxed">
              {activeTabError || FRIENDLY_LISTINGS_ERROR}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  void loadProducts();
                  void loadStores();
                  void loadServiceProviders();
                  void loadServiceListings();
                  void loadDiscoveryItems();
                  void loadExtraMarketplaceData();
                }}
                className="min-h-[40px] px-5 py-2 findora-btn-coral rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          </div>
        ) : totalResultsCount === 0 && matchingProviders.length === 0 ? (
          <div className="findora-glass rounded-2xl p-8 sm:p-12 text-center text-[#31372B] space-y-3.5">
            <Info className="w-10 h-10 text-[#F95C4B] mx-auto" />
            <h2 className="font-editorial text-lg font-bold text-[#31372B]">
              No listings found in &ldquo;{currentSelection.label}&rdquo;
            </h2>
            <p className="text-xs text-[#5C6355] max-w-md mx-auto leading-relaxed">
              No verified merchants or providers currently match this search or filter in {location.city}.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={handleClearAll}
                className="min-h-[40px] px-5 py-2 findora-btn-coral rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Reset to All Discovery
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Featured Local Showcase (Real Verified Stores Spotlight) */}
            {featuredStoreSpotlights.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#F95C4B]" />
                    <h3 className="font-bold text-xs sm:text-sm text-[#31372B] uppercase tracking-wider font-mono">
                      Featured Local Storefronts
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedRoleId('retail_stores');
                      setDiscoveryFilterType('product');
                    }}
                    className="text-xs text-[#C93B2B] hover:underline font-semibold cursor-pointer"
                  >
                    Browse shelves &rarr;
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch">
                  {featuredStoreSpotlights.map(({ store, productCount, heroProduct }) => (
                    <div
                      key={store.id}
                      onClick={() => {
                        if (heroProduct) {
                          openProductDetail(heroProduct.id);
                        } else {
                          setFocusedRoleId('retail_stores');
                          setDiscoveryFilterType('product');
                        }
                      }}
                      className="findora-glass glass-card-hover rounded-2xl p-4 flex flex-col justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-[#31372B] truncate">
                            {store.name}
                          </h4>
                          <p className="text-xs text-[#5C6355] truncate mt-0.5">
                            {store.location?.city || location.city} · {productCount} item{productCount === 1 ? '' : 's'} ready
                          </p>
                        </div>
                        <div className="w-8 h-8 rounded-xl bg-[#E8DEC8]/60 text-[#31372B] flex items-center justify-center shrink-0">
                          <StoreIcon className="w-4 h-4 text-[#F95C4B]" />
                        </div>
                      </div>
                      {store.description && (
                        <p className="text-xs text-[#5C6355] line-clamp-2 leading-relaxed">
                          {store.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Matching Provider Highlights */}
            {matchingProviders.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#F95C4B]" />
                  <h3 className="font-bold text-xs sm:text-sm text-[#31372B] uppercase tracking-wider font-mono">
                    Verified Specialists ({matchingProviders.length})
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 items-stretch">
                  {matchingProviders.map(provider => {
                    const firstListing = serviceListings.find(s => s.providerId === provider.id);
                    return (
                      <div
                        key={provider.id}
                        onClick={() => {
                          if (firstListing) {
                            openServiceDetail(firstListing);
                          } else {
                            setDiscoveryFilterType('service');
                            setDiscoveryCategory(String(provider.providerType || 'all'));
                          }
                        }}
                        className="findora-glass glass-card-hover rounded-2xl p-4 flex flex-col justify-between gap-2.5 cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-[#31372B] truncate">
                              {provider.businessName || provider.name}
                            </h4>
                            <p className="text-xs text-[#5C6355] truncate mt-0.5 capitalize">
                              {String(provider.providerType || 'specialist').replace(/_/g, ' ')} · {provider.city || location.city}
                            </p>
                          </div>
                          {provider.rating != null && provider.rating > 0 && (
                            <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#31372B] shrink-0">
                              <Star className="w-3.5 h-3.5 text-[#F95C4B] fill-[#F95C4B]" />
                              <span>{Number(provider.rating).toFixed(1)}</span>
                            </span>
                          )}
                        </div>
                        {provider.description && (
                          <p className="text-xs text-[#5C6355] line-clamp-2 leading-relaxed">
                            {provider.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Product Section */}
            {(discoveryFilterType === 'all' || discoveryFilterType === 'product') && visibleProducts.length > 0 && (
              <div>
                {discoveryFilterType === 'all' && (
                  <div className="flex items-center justify-between gap-2 flex-wrap min-w-0 mb-4 pb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShoppingBag className="w-4 h-4 text-[#F95C4B] shrink-0" />
                      <h3 className="font-bold text-sm text-[#31372B] uppercase tracking-wider font-mono truncate">
                        Retail Products &amp; Groceries ({visibleProducts.length})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusedRoleId('retail_stores');
                        setDiscoveryFilterType('product');
                        setDiscoveryCategory('all');
                      }}
                      className="text-xs text-[#C93B2B] hover:underline font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      View all products &rarr;
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 items-stretch">
                  {visibleProducts.map((product) => {
                    const parentStore = stores.find(s => s.id === product.storeId);
                    return (
                      <ProductCard
                        key={product.id}
                        product={product}
                        store={parentStore}
                        isSaved={savedProductIds.includes(product.id)}
                        onToggleBookmark={handleToggleBookmark}
                        onQuickView={openProductDetail}
                        onAddToCart={addToBasket}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Service Section */}
            {(discoveryFilterType === 'all' || discoveryFilterType === 'service') && visibleServices.length > 0 && (
              <div>
                {discoveryFilterType === 'all' && (
                  <div className="flex items-center justify-between gap-2 flex-wrap min-w-0 mb-4 pt-2 pb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <Wrench className="w-4 h-4 text-[#F95C4B] shrink-0" />
                      <h3 className="font-bold text-sm text-[#31372B] uppercase tracking-wider font-mono truncate">
                        Local Services &amp; Trades ({visibleServices.length})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscoveryFilterType('service');
                        setSelectedCategory('all');
                      }}
                      className="text-xs text-[#C93B2B] hover:underline font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      View all services &rarr;
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 items-stretch">
                  {visibleServices.map((service) => {
                    const provider = serviceProviders.find(p => p.id === service.providerId);
                    return (
                      <ServiceCard
                        key={service.id}
                        service={service}
                        provider={provider}
                        onSelect={(srv) => openServiceDetail(srv)}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {discoveryFilterType === 'all' && visibleServices.length === 0 && serviceDomainError && (
              <div className="findora-glass rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Wrench className="w-5 h-5 text-[#F95C4B] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[#31372B]">Local Services &amp; Trades</h3>
                    <p className="text-xs text-[#5C6355] mt-0.5">{serviceDomainError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void loadServiceProviders();
                    void loadServiceListings();
                    void loadDiscoveryItems();
                  }}
                  className="min-h-[38px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Education & Tutoring Section */}
            {(discoveryFilterType === 'all' || discoveryFilterType === 'education') && visibleEducation.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-2 flex-wrap min-w-0 mb-4 pt-2 pb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <GraduationCap className="w-4 h-4 text-[#F95C4B] shrink-0" />
                    <h3 className="font-bold text-sm text-[#31372B] uppercase tracking-wider font-mono truncate">
                      Education, Tutors &amp; Classes ({visibleEducation.length})
                    </h3>
                  </div>
                  {discoveryFilterType === 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFocusedRoleId('education');
                        setDiscoveryFilterType('education');
                        setSelectedCategory('all');
                      }}
                      className="text-xs text-[#C93B2B] hover:underline font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      View all classes &rarr;
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 items-stretch">
                  {visibleEducation.map((cls) => {
                    const hasEduImg = Boolean(cls.image_url) && !brokenEduImages[cls.id];
                    return (
                      <div
                        key={cls.id}
                        className="findora-glass glass-card-hover rounded-3xl overflow-hidden flex flex-col justify-between h-full min-w-0 w-full group"
                      >
                        <div className="relative aspect-4/3 w-full bg-[#F6F4F1]/60 overflow-hidden shrink-0">
                          {hasEduImg ? (
                            <img
                              src={cls.image_url}
                              alt={cls.title}
                              onError={() => setBrokenEduImages(prev => ({ ...prev, [cls.id]: true }))}
                              className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-4 text-center bg-gradient-to-br from-[#FAF7EE]/70 to-[#E8DEC8]/40">
                              <div className="w-10 h-10 rounded-xl bg-[#FAF7EE]/75 backdrop-blur-xl text-[#F95C4B] flex items-center justify-center shadow-xs">
                                <GraduationCap className="w-4 h-4" />
                              </div>
                              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#5C6355] truncate max-w-full">
                                {cls.subject || cls.level}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3.5 min-w-0">
                          <div className="space-y-2 min-w-0">
                            <div className="flex items-start justify-between gap-2 min-w-0">
                              <span className="text-[11px] font-mono text-[#C93B2B] uppercase font-semibold truncate min-w-0">
                                {cls.level} · {cls.format.replace('_', ' ')}
                              </span>
                              <span className="text-xs font-bold font-mono text-[#31372B] tabular-nums shrink-0">
                                {cls.currency} {cls.fee.toLocaleString()}{' '}
                                <span className="text-[10px] font-normal text-[#5C6355]">
                                  /{cls.fee_type === 'per_class' ? 'class' : 'month'}
                                </span>
                              </span>
                            </div>

                            <div className="min-w-0">
                              <h4 className="text-sm font-bold text-[#31372B] leading-snug line-clamp-2 break-words">{cls.title}</h4>
                              <p className="text-xs font-medium text-[#5C6355] mt-0.5 truncate">
                                {cls.teacher_name} {cls.institution_name ? `· ${cls.institution_name}` : ''}
                              </p>
                            </div>

                            {cls.schedule_details && (
                              <div className="flex items-center gap-1.5 text-xs text-[#5C6355] min-w-0">
                                <Clock className="w-3.5 h-3.5 shrink-0 text-[#F95C4B]" />
                                <span className="truncate">{cls.schedule_details}</span>
                              </div>
                            )}

                            {cls.syllabus && (
                              <p className="text-[11px] text-[#5C6355] line-clamp-2 pt-1.5">
                                {cls.syllabus}
                              </p>
                            )}
                          </div>

                          <div className="pt-3 px-1 flex items-center justify-between gap-2 mt-auto">
                            <span className="text-[11px] font-mono text-[#5C6355] tabular-nums truncate">
                              Enrolled: <strong className="text-[#31372B]">{cls.enrolled_count || 0}</strong>{cls.max_students ? ` / ${cls.max_students}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedClassForEnroll(cls)}
                              className="min-h-[40px] sm:min-h-[36px] px-4 py-1.5 findora-btn-coral text-xs font-bold rounded-xl cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              Enroll
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Jobs & Recruitment Section */}
            {(discoveryFilterType === 'all' || discoveryFilterType === 'job') && visibleJobs.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-2 flex-wrap min-w-0 mb-4 pt-2 pb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 text-[#F95C4B] shrink-0" />
                    <h3 className="font-bold text-sm text-[#31372B] uppercase tracking-wider font-mono truncate">
                      Job Openings &amp; Recruitment ({visibleJobs.length})
                    </h3>
                  </div>
                  {discoveryFilterType === 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFocusedRoleId('jobs');
                        setDiscoveryFilterType('job');
                        setSelectedCategory('all');
                      }}
                      className="text-xs text-[#C93B2B] hover:underline font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      View all jobs &rarr;
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 items-stretch">
                  {visibleJobs.map((j) => (
                    <div
                      key={j.id}
                      className="findora-glass glass-card-hover rounded-3xl p-4 sm:p-5 flex flex-col justify-between h-full min-w-0 w-full space-y-3.5"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <span className="text-[11px] font-mono text-[#C93B2B] uppercase font-semibold truncate min-w-0">
                            {j.employment_type.replace('_', ' ')} · {j.remote_type.replace('_', ' ')}
                          </span>
                          {j.pay_min != null && (
                            <span className="text-xs font-bold font-mono text-[#31372B] tabular-nums shrink-0">
                              {j.currency} {j.pay_min.toLocaleString()}{j.pay_max ? ` - ${j.pay_max.toLocaleString()}` : '+'}
                              <span className="text-[10px] font-normal text-[#5C6355]">/{j.pay_period}</span>
                            </span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-[#31372B] leading-snug line-clamp-2 break-words">{j.title}</h4>
                          <p className="text-xs font-medium text-[#5C6355] mt-0.5 truncate">
                            {j.company_name} {j.city ? `· ${j.city}` : ''}
                          </p>
                        </div>

                        <p className="text-[11px] text-[#5C6355] line-clamp-2 pt-1">
                          {j.description}
                        </p>
                      </div>

                      <div className="pt-3 flex items-center justify-between gap-2 mt-auto">
                        <span className="text-[11px] font-mono text-[#5C6355] tabular-nums truncate">
                          Applicants: <strong className="text-[#31372B]">{j.applicant_count || 0}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedJobForApply(j)}
                          className="min-h-[40px] sm:min-h-[36px] px-4 py-1.5 findora-btn-coral text-xs font-bold rounded-xl cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Apply Now
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* MODALS */}
      <VisualSearchModal
        isOpen={isVisualSearchOpen}
        onClose={() => setIsVisualSearchOpen(false)}
        selectedCategory={currentSelection.id}
        categoryLabel={currentSelection.label}
        categoryGroup={discoveryFilterType}
        categoryType={discoveryFilterType}
        serviceCategoryKey={discoveryCategory !== 'all' ? discoveryCategory : undefined}
        onOpenVoiceSearch={() => {
          setIsVisualSearchOpen(false);
          setIsVoiceSearchOpen(true);
        }}
      />

      <VoiceSearchModal
        isOpen={isVoiceSearchOpen}
        onClose={() => setIsVoiceSearchOpen(false)}
        customerLocation={location}
        selectedCategory={currentSelection.id}
        categoryLabel={currentSelection.label}
        categoryGroup={discoveryFilterType}
        categoryType={discoveryFilterType}
        serviceCategoryKey={discoveryCategory !== 'all' ? discoveryCategory : undefined}
        onApplySearchQuery={(queryText) => {
          setSearchQuery(queryText);
        }}
        onSelectResult={(queryText) => {
          setSearchQuery(queryText);
        }}
      />

      <EducationEnrollModal
        educationClass={selectedClassForEnroll}
        onClose={() => setSelectedClassForEnroll(null)}
        onSuccess={() => {
          MarketplaceService.fetchEducationClasses().then(cls => setEducationClasses(cls || []));
        }}
      />

      <JobApplyModal
        job={selectedJobForApply}
        onClose={() => setSelectedJobForApply(null)}
        onSuccess={() => {
          MarketplaceService.fetchJobs().then(jbs => setJobPostings(jbs || []));
        }}
      />
    </div>
  );
};
