import React, { useState } from 'react';
import { 
  X, 
  HeartHandshake, 
  AlertTriangle, 
  ShieldAlert, 
  Leaf, 
  MapPin, 
  Phone, 
  Search,
  ExternalLink,
  Mic
} from 'lucide-react';
import { MarketplaceService } from '../services/marketplaceService';
import { UnifiedVoiceModal } from './UnifiedVoiceModal';

interface AyurvedicSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerLocation?: { latitude?: number; longitude?: number; city?: string };
}

export const AyurvedicSearchModal: React.FC<AyurvedicSearchModalProps> = ({
  isOpen,
  onClose,
  customerLocation
}) => {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  if (!isOpen) return null;

  const handleSearch = async (searchStr: string) => {
    if (!searchStr.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await MarketplaceService.executeAyurvedicSearch(searchStr, customerLocation);
      setResults(res);
    } catch (err: any) {
      setError(err.message || 'Error processing traditional medicine query');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="findora-glass-elevated rounded-3xl max-w-xl w-full p-5 sm:p-6 relative text-[#31372B] animate-in fade-in zoom-in-95">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-[#5C6355] hover:text-[#31372B] glass-btn-secondary rounded-xl cursor-pointer"
          aria-label="Close Ayurvedic search"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-3 pr-8">
          <div className="p-2 bg-[#31372B] text-[#FAF7EE] rounded-xl">
            <HeartHandshake className="w-4 h-4 text-[#F95C4B]" />
          </div>
          <h2 className="font-editorial text-lg sm:text-xl font-semibold text-[#31372B]">
            Ayurveda &amp; Traditional Medicine
          </h2>
        </div>

        {/* Educational Disclaimer Banner */}
        <div className="p-3 glass-surface rounded-xl text-xs text-[#5C6355] mb-4 flex items-start gap-2">
          <Leaf className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
          <div>
            <strong className="text-[#31372B]">Educational Notice:</strong> Connects you with registered indigenous practitioners and herbal shops. Not clinical diagnosis or medical prescription.
          </div>
        </div>

        {/* Search Input */}
        <form 
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(query);
          }}
          className="flex items-center gap-2 mb-4"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search herbs, symptoms, or remedies (e.g. Gotu Kola, කොහොඹ)..."
            className="grow min-h-[42px] px-3.5 py-2 glass-input text-xs placeholder-[#5C6355]/70"
          />
          <button
            type="button"
            onClick={() => setIsVoiceModalOpen(true)}
            className="min-h-[42px] p-2.5 glass-btn-secondary rounded-xl text-[#F95C4B] cursor-pointer shrink-0"
            title="Voice Search (Sinhala, Tamil, English)"
            aria-label="Voice Search"
          >
            <Mic className="w-4 h-4" />
          </button>
          <button
            type="submit"
            disabled={isLoading || !query.trim()}
            className="min-h-[42px] px-4 py-2.5 findora-btn-coral text-xs font-semibold rounded-xl disabled:opacity-50 shrink-0 cursor-pointer whitespace-nowrap"
          >
            {isLoading ? 'Searching...' : 'Explore'}
          </button>
        </form>

        {/* Quick Herb Presets */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {['Gotu Kola', 'Kothalahimbutu', 'Komarika', 'Neem / Kohomba', 'Iramusu', 'Welpenela'].map((herb) => (
            <button
              key={herb}
              type="button"
              onClick={() => {
                setQuery(herb);
                handleSearch(herb);
              }}
              className="px-2.5 py-1.5 glass-btn-secondary text-[#31372B] rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              {herb}
            </button>
          ))}
        </div>

        {/* Error notification */}
        {error && (
          <div className="p-3 mb-4 bg-red-500/10 backdrop-blur-md text-red-900 rounded-xl text-xs shadow-[0_6px_18px_-8px_rgba(220,38,38,0.22)]">
            {error}
          </div>
        )}

        {/* Emergency Warning Triggered */}
        {results?.hasEmergencyWarning && (
          <div className="p-4 bg-red-500/12 backdrop-blur-md text-red-950 rounded-xl space-y-2.5 mb-4 shadow-[0_10px_28px_-10px_rgba(220,38,38,0.26)]">
            <div className="flex items-center gap-2 font-bold text-sm text-red-900">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
              <span>URGENT MEDICAL NOTICE</span>
            </div>
            <p className="text-xs leading-relaxed text-red-900">
              {results.emergencyNotice}
            </p>
            <div className="text-xs font-bold bg-red-600 text-white p-2.5 rounded-lg text-center">
              Emergency Hotline: Call 1990 (Suwa Seriya Ambulance)
            </div>
          </div>
        )}

        {/* Matched Herbs & Botanical Knowledge */}
        {results && !results.hasEmergencyWarning && (
          <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
            {results.herbs?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-[#5C6355] mb-2">
                  Botanical Reference
                </h4>
                <div className="space-y-2">
                  {results.herbs.map((h: any, idx: number) => (
                    <div key={idx} className="p-3 glass-surface rounded-xl text-xs">
                      <div className="font-bold text-sm text-[#31372B] capitalize mb-0.5">
                        {h.name}
                      </div>
                      <div className="text-[11px] text-[#C93B2B] font-medium mb-1">
                        {h.botanical} · {h.sinhala} · {h.tamil}
                      </div>
                      <p className="text-xs text-[#5C6355]">{h.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Registered Ayurvedic Providers */}
            <div>
              <h4 className="text-xs font-semibold text-[#5C6355] mb-2 tabular-nums">
                Verified Practitioners &amp; Herbal Shops ({results.providers?.length || 0})
              </h4>
              {results.providers?.length === 0 ? (
                <div className="p-4 glass-surface rounded-xl text-xs text-center text-[#5C6355]">
                  No registered traditional medicine providers within current radius.
                </div>
              ) : (
                <div className="space-y-2">
                  {results.providers.map((p: any) => (
                    <div key={p.id} className="p-3 glass-card rounded-xl text-xs flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-[#31372B]">{p.business_name}</div>
                        <div className="text-[11px] text-[#5C6355] flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-[#F95C4B]" />
                          <span>{p.city || p.address}</span>
                          {p.distance_km != null && <span className="tabular-nums">· {p.distance_km.toFixed(1)} km</span>}
                        </div>
                      </div>
                      {p.phone && (
                        <a
                          href={`tel:${p.phone}`}
                          className="min-h-[36px] px-3 py-1.5 findora-btn-coral font-semibold text-xs rounded-lg flex items-center gap-1 shrink-0 whitespace-nowrap"
                        >
                          <Phone className="w-3 h-3" />
                          <span>Call</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <UnifiedVoiceModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onConfirm={(text) => {
          setQuery(text);
          handleSearch(text);
        }}
        title="Ayurvedic Voice Search"
        subtitle="Automatic language detection for Sinhala, Tamil, English & traditional medicine names"
        actionButtonLabel="Search Remedies"
      />
    </div>
  );
};
