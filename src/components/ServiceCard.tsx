import React from 'react';
import { 
  Wrench, 
  Truck, 
  Compass, 
  HeartHandshake, 
  Utensils, 
  Hammer, 
  Sparkles, 
  Scissors,
  Pill,
  DraftingCompass,
  HardHat,
  Users,
  GraduationCap,
  BookOpen,
  Briefcase,
  Store,
  Laptop,
  MapPin, 
  Clock, 
  Phone, 
  ShieldCheck, 
  Zap,
  AlertCircle,
  Star
} from 'lucide-react';
import { ServiceListing, ServiceProvider } from '../types';

interface ServiceCardProps {
  service: ServiceListing;
  provider?: ServiceProvider;
  onSelect: (service: ServiceListing) => void;
}

export const ServiceCard: React.FC<ServiceCardProps> = ({ service, provider, onSelect }) => {
  const [imageError, setImageError] = React.useState(false);

  React.useEffect(() => {
    setImageError(false);
  }, [service.imageUrl]);

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'delivery': return <Truck className="w-4 h-4" />;
      case 'mechanic': return <Wrench className="w-4 h-4" />;
      case 'guide': return <Compass className="w-4 h-4" />;
      case 'ayurvedic': return <HeartHandshake className="w-4 h-4" />;
      case 'pharmacy': return <Pill className="w-4 h-4" />;
      case 'hospitality': return <Utensils className="w-4 h-4" />;
      case 'trades':
      case 'carpenter': return <Hammer className="w-4 h-4" />;
      case 'architect': return <DraftingCompass className="w-4 h-4" />;
      case 'engineer': return <HardHat className="w-4 h-4" />;
      case 'labour': return <Users className="w-4 h-4" />;
      case 'beauty':
      case 'beauty_parlour': return <Sparkles className="w-4 h-4" />;
      case 'salon': return <Scissors className="w-4 h-4" />;
      case 'tutor':
      case 'education': return <GraduationCap className="w-4 h-4" />;
      case 'institute': return <BookOpen className="w-4 h-4" />;
      case 'tech': return <Laptop className="w-4 h-4" />;
      case 'retail':
      case 'store': return <Store className="w-4 h-4" />;
      case 'jobs': return <Briefcase className="w-4 h-4" />;
      default: return <Briefcase className="w-4 h-4" />;
    }
  };

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'delivery': return 'Courier & Delivery';
      case 'mechanic': return 'Vehicle Repair & Mechanic';
      case 'guide': return 'Local Guide & Tour';
      case 'ayurvedic': return 'Ayurvedic & Wellness';
      case 'pharmacy': return 'Pharmacy & Medicines';
      case 'hospitality': return 'Hotel & Restaurant';
      case 'carpenter': return 'Carpentry & Woodwork';
      case 'architect': return 'Architect & Design';
      case 'engineer': return 'Engineering Services';
      case 'labour': return 'General Labour';
      case 'trades': return 'Carpentry, Engineering & Trades';
      case 'beauty':
      case 'beauty_parlour': return 'Beauty Parlour';
      case 'salon': return 'Salon & Hair Care';
      case 'tutor':
      case 'education': return 'Tutor & Academic';
      case 'institute': return 'Tuition Institute';
      case 'jobs': return 'Job Openings';
      default: return (category || 'service').replace(/_/g, ' ');
    }
  };

  const formattedPrice = service.basePrice > 0 
    ? `${service.currency || 'LKR'} ${service.basePrice.toLocaleString()}`
    : 'Custom Quote';

  const priceTypeBadge = {
    fixed: 'Fixed Rate',
    hourly: 'Hourly Rate',
    range: 'Price Range',
    quote: 'On Inquiry'
  }[service.priceType || 'fixed'];

  const providerName = service.providerName || provider?.name || provider?.businessName || '';
  const providerLocation = provider?.city || provider?.physicalAddress || '';
  const distanceText = service.distanceKm != null ? `${service.distanceKm.toFixed(1)} km away` : null;
  const categoryLabel = getCategoryLabel(service.category);

  return (
    <div 
      onClick={() => onSelect(service)}
      className="group findora-glass hover:bg-[#FAF7EE]/65 hover:-translate-y-0.5 rounded-3xl flex flex-col h-full min-w-0 w-full transition-all duration-300 cursor-pointer hover:shadow-[0_26px_54px_-16px_rgba(49,55,43,0.14)] relative overflow-hidden text-[#31372B]"
    >
      {/* 1. Uniform 4:3 Media Area */}
      <div className="relative w-full aspect-[4/3] bg-[#F6F4F1]/65 overflow-hidden shrink-0">
        {service.imageUrl && !imageError ? (
          <img 
            src={service.imageUrl} 
            alt={service.title} 
            onError={() => setImageError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]" 
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 text-center bg-gradient-to-br from-[#FAF7EE]/60 to-[#E8DEC8]/45">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7EE]/72 backdrop-blur-xl text-[#F95C4B] flex items-center justify-center shadow-sm">
              {getCategoryIcon(service.category)}
            </div>
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#5C6355] line-clamp-1">
              {categoryLabel}
            </span>
          </div>
        )}

        {/* Single Non-Overlapping Service Highlight Tag */}
        {(service.emergency_service || service.instant_booking) && (
          <div className="absolute bottom-2.5 right-2.5 z-10 pointer-events-none">
            {service.emergency_service ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F95C4B]/88 backdrop-blur-xl text-[#FAF7EE] text-[10px] font-bold rounded-xl shadow-sm" title="24/7 Emergency Service Available">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>Emergency</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FAF7EE]/72 backdrop-blur-xl text-[#31372B] text-[10px] font-semibold rounded-xl shadow-sm" title="Instant Confirmation">
                <Zap className="w-3 h-3 text-[#F95C4B] shrink-0" />
                <span>Direct</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* 2. Card Body Area */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5 min-w-0">
        <div className="min-w-0">
          {/* Category Header */}
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase text-[#F95C4B] min-w-0 mb-1.5">
            <span className="shrink-0">{getCategoryIcon(service.category)}</span>
            <span className="truncate">{categoryLabel}</span>
          </div>

          {/* Title */}
          <h3
            className="font-bold text-sm text-[#31372B] line-clamp-2 min-h-[2.5rem] leading-snug group-hover:text-[#F95C4B] transition-colors break-words"
            title={service.title}
          >
            {service.title}
          </h3>
          
          {/* Description */}
          <p className="text-xs text-[#5C6355] mt-1 line-clamp-2 min-h-[2.25rem] leading-snug">
            {service.description || 'Verified local professional offering specialized services.'}
          </p>

          {/* Real Service Rating Summary */}
          <div className="flex items-center gap-1.5 text-[11px] text-[#5C6355] mt-1.5 tabular-nums">
            {(service.reviewCount ?? 0) > 0 && service.averageRating != null ? (
              <>
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                <span className="font-bold text-[#31372B] font-mono">
                  {Number(service.averageRating).toFixed(1)}
                </span>
                <span className="text-[#31372B]/25">·</span>
                <span className="truncate">
                  {service.reviewCount} {service.reviewCount === 1 ? 'review' : 'reviews'}
                </span>
              </>
            ) : (
              <>
                <Star className="w-3.5 h-3.5 text-[#31372B]/25 shrink-0" />
                <span>No reviews yet</span>
              </>
            )}
          </div>
        </div>

        {/* Provider & Location Row */}
        <div className="pt-2.5 flex items-center justify-between gap-2 text-xs text-[#5C6355] mt-auto min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {providerName ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#31372B] min-w-0">
                <ShieldCheck className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
                <span className="truncate" title={providerName}>{providerName}</span>
              </span>
            ) : providerLocation ? (
              <span className="truncate">{providerLocation}</span>
            ) : (
              <span className="truncate">Verified Provider</span>
            )}
          </div>
          {(distanceText || (!distanceText && providerName && providerLocation)) && (
            <span className="flex items-center gap-1 text-[11px] font-mono text-[#5C6355] shrink-0 max-w-[44%] truncate">
              <MapPin className="w-3 h-3 text-[#F95C4B] shrink-0" />
              <span className="truncate">{distanceText || providerLocation}</span>
            </span>
          )}
        </div>
      </div>

      {/* 3. Card Footer */}
      <div className="p-4 pt-3 mt-auto bg-[#FAF7EE]/28 flex items-center justify-between gap-2.5 min-w-0">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] text-[#5C6355] uppercase tracking-wider font-semibold truncate">
            {priceTypeBadge}
          </div>
          <div className="text-sm font-bold text-[#31372B] font-mono tabular-nums truncate" title={formattedPrice}>
            {formattedPrice}
          </div>
        </div>

        <button 
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(service);
          }}
          className="min-h-[44px] sm:min-h-[38px] px-4 py-2 findora-btn-coral text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <Phone className="w-3.5 h-3.5 shrink-0" />
          <span>Connect</span>
        </button>
      </div>
    </div>
  );
};
