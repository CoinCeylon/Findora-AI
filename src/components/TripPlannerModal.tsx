import React, { useState } from 'react';
import { 
  X, 
  Compass, 
  MapPin, 
  Calendar, 
  Clock, 
  Phone, 
  ShieldCheck, 
  Navigation,
  Sparkles,
  CheckCircle2,
  Mic
} from 'lucide-react';
import { MarketplaceService } from '../services/marketplaceService';
import { UnifiedVoiceModal } from './UnifiedVoiceModal';
import { VoiceTranscriptionResult } from '../types';

interface TripPlannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerLocation?: { latitude?: number; longitude?: number; city?: string };
}

export const TripPlannerModal: React.FC<TripPlannerModalProps> = ({
  isOpen,
  onClose,
  customerLocation
}) => {
  const [destination, setDestination] = useState(customerLocation?.city || '');
  const [days, setDays] = useState(2);
  const [travelerType, setTravelerType] = useState('cultural_explorer');
  const [radiusKm, setRadiusKm] = useState(25);
  const [isLoading, setIsLoading] = useState(false);
  const [itinerary, setItinerary] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  if (!isOpen) return null;

  const handleGeneratePlan = async () => {
    if (!destination.trim()) {
      setError('Please enter a destination before building an itinerary.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await MarketplaceService.generateTripPlan({
        destination,
        durationDays: days,
        travelerType,
        customerLocation
      });
      setItinerary((res as any).itinerary || res);
    } catch (err: any) {
      setError(err.message || 'Error generating grounded trip plan');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVoiceConfirmed = async (text: string, result: VoiceTranscriptionResult) => {
    try {
      const data = await MarketplaceService.parseTripVoicePrompt({
        transcript: text,
        language: result.detectedLanguage,
        translatedEnglish: result.translatedEnglish
      });
      if (data.parsed?.destination) {
        setDestination(data.parsed.destination);
      }
      if (data.parsed?.durationDays) {
        setDays(data.parsed.durationDays);
      }
    } catch {
      setDestination(text);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full p-5 sm:p-6 relative text-[#31372B] animate-in fade-in zoom-in-95">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-[#5C6355] hover:text-[#31372B] glass-btn-secondary rounded-xl cursor-pointer"
          aria-label="Close trip planner"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-2 pr-8">
          <div className="p-2 bg-[#31372B] text-[#FAF7EE] rounded-xl">
            <Compass className="w-4 h-4 text-[#F95C4B]" />
          </div>
          <h2 className="font-editorial text-lg sm:text-xl font-semibold text-[#31372B]">
            Quick Trip Planner
          </h2>
        </div>

        <p className="text-xs text-[#5C6355] mb-4">
          Plan itineraries around verified local merchants, guides, and artisans.
        </p>

        {/* Inputs Form */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-[#31372B]">
                Destination
              </label>
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(true)}
                className="text-[11px] text-[#C93B2B] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                title="Speak your trip plans"
              >
                <Mic className="w-3 h-3" />
                <span>Voice</span>
              </button>
            </div>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Kandy, Galle, Colombo"
              className="w-full min-h-[40px] px-3 py-2 glass-input text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#31372B] mb-1">
              Duration (Days)
            </label>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 py-2 glass-input text-xs"
            >
              <option value={1}>1 Day Discovery</option>
              <option value={2}>2 Days Weekend</option>
              <option value={3}>3 Days Exploration</option>
              <option value={5}>5 Days Complete Circuit</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#31372B] mb-1">
              Focus Style
            </label>
            <select
              value={travelerType}
              onChange={(e) => setTravelerType(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 glass-input text-xs"
            >
              <option value="cultural_explorer">Artisan &amp; Cultural Heritage</option>
              <option value="nature_wellness">Ayurveda &amp; Nature Retreat</option>
              <option value="culinary_local">Local Gastronomy &amp; Markets</option>
              <option value="adventure_transport">Active Roadtrip &amp; Guide</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGeneratePlan}
          disabled={isLoading}
          className="w-full min-h-[42px] py-2.5 findora-btn-coral text-xs font-bold rounded-xl flex items-center justify-center gap-2 mb-4 cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isLoading ? 'Building Itinerary...' : 'Build Itinerary'}</span>
        </button>

        {error && (
          <div className="p-3 mb-4 bg-red-500/10 backdrop-blur-md text-red-900 rounded-xl text-xs shadow-[0_6px_18px_-8px_rgba(220,38,38,0.22)]">
            {error}
          </div>
        )}

        {/* Render Generated Itinerary */}
        {itinerary && (
          <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
            <div className="p-3 glass-surface rounded-xl text-xs flex items-center justify-between">
              <div>
                <span className="font-bold text-[#31372B]">{itinerary.destination} Plan</span>
                <span className="text-[#5C6355] ml-2 tabular-nums">
                  · {itinerary.duration_days} Days · {itinerary.total_stops} Verified Stops
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#C93B2B]">
                Verified Partners
              </span>
            </div>

            <div className="space-y-3">
              {(itinerary.days || []).map((d: any) => (
                <div key={d.day_number} className="p-4 glass-surface rounded-xl">
                  <h4 className="font-editorial font-semibold text-base text-[#31372B] mb-3 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#F95C4B]" />
                    {d.title}
                  </h4>

                  <div className="space-y-2">
                    {(d.stops || []).map((stop: any) => (
                      <div key={stop.order} className="flex items-start gap-2.5 p-2.5 glass-card rounded-xl text-xs">
                        <span className="w-5 h-5 rounded-full bg-[#31372B] text-[#FAF7EE] flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 tabular-nums">
                          {stop.order}
                        </span>
                        <div className="grow">
                          <div className="font-bold text-[#31372B] flex items-center justify-between gap-2">
                            <span>{stop.name}</span>
                            <span className="text-[11px] font-medium text-[#C93B2B] shrink-0">
                              {stop.category}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#5C6355] flex items-center gap-1.5 mt-1">
                            <MapPin className="w-3 h-3 text-[#F95C4B] shrink-0" />
                            <span>{stop.address || stop.city}</span>
                            {stop.distance_km != null && (
                              <span className="tabular-nums">· {stop.distance_km.toFixed(1)} km</span>
                            )}
                          </div>
                          {stop.phone && (
                            <div className="text-[11px] text-[#5C6355] mt-1 flex items-center gap-1">
                              <Phone className="w-3 h-3" />
                              <span>{stop.phone}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <UnifiedVoiceModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onConfirm={handleVoiceConfirmed}
        title="Speak Your Trip Plan"
        subtitle="Automatic language detection for Sinhala, Tamil, English & local attractions"
        actionButtonLabel="Apply Trip Plan"
      />
    </div>
  );
};
