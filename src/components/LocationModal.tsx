import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  X, 
  MapPin, 
  CheckCircle2, 
  AlertCircle, 
  Globe, 
  Search, 
  Building2, 
  Truck,
  Sparkles,
  Coins,
  Map as MapIcon,
  Layers
} from 'lucide-react';

import { 
  PRESET_LOCATIONS, 
  SUPPORTED_COUNTRIES, 
  SUPPORTED_CURRENCIES,
  PresetLocation
} from '../data/referenceData';
import { GoogleMapPinPicker, PinLocationResult } from './RealGoogleMapPinPicker';

export const LocationModal: React.FC = () => {
  const { 
    isLocationModalOpen, 
    setIsLocationModalOpen, 
    setIsCurrencyModalOpen,
    globalCurrency: appGlobalCurrency,
    setGlobalCurrency: updateGlobalCurrency,
    location, 
    setLocation,
    stores,
    customerPreferences,
    setCustomerPreferences,
    isStoreEligibleForAddress
  } = useApp();

  // Active Mode Tab: 'map' (Interactive Map Pin) or 'global'
  const [activeTab, setActiveTab] = useState<'map' | 'global'>('map');

  // International Form State
  const [globalCountry, setGlobalCountry] = useState(
    location.country.toLowerCase().includes('sri lanka') ? 'United Kingdom' : location.country
  );
  const [globalCity, setGlobalCity] = useState(
    location.country.toLowerCase().includes('sri lanka') ? 'London' : location.city
  );
  const [globalPostalCode, setGlobalPostalCode] = useState(
    location.country.toLowerCase().includes('sri lanka') ? 'SW1A 1AA' : location.postalCode
  );
  const [formCurrency, setFormCurrency] = useState(
    location.country.toLowerCase().includes('sri lanka') ? 'GBP' : location.currency
  );
  const [countrySearch, setCountrySearch] = useState('');
  const [currencySearch, setCurrencySearch] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<'idle' | 'verified' | 'unrecognized'>('verified');

  if (!isLocationModalOpen) return null;

  // Handle Google Map Pin confirmation
  const handleConfirmMapPin = (pin: PinLocationResult) => {
    setLocation({
      country: pin.country || 'Sri Lanka',
      countryCode: pin.country === 'Sri Lanka' ? 'LK' : location.countryCode,
      region: pin.formattedAddress || `${pin.city}, ${pin.country}`,
      province: pin.province || location.province,
      district: pin.district || location.district,
      city: pin.city || location.city,
      postalCode: pin.postalCode || location.postalCode,
      currency: location.currency,
      latitude: pin.latitude,
      longitude: pin.longitude,
      formattedAddress: pin.formattedAddress,
      placeId: pin.placeId,
      hasPinLocation: true,
      isVerifiedPostal: Boolean(pin.postalCode)
    });

    setCustomerPreferences(prev => {
      const addressId = `addr_map_${Date.now()}`;
      const newAddress = {
        id: addressId,
        label: `${pin.city || 'Delivery'} Pin`,
        street: pin.formattedAddress,
        city: pin.city,
        postalCode: pin.postalCode,
        country: pin.country,
        latitude: pin.latitude,
        longitude: pin.longitude,
        placeId: pin.placeId,
        isDefault: true
      };
      return {
        ...prev,
        savedAddresses: [
          newAddress,
          ...prev.savedAddresses.map(a => ({ ...a, isDefault: false }))
        ]
      };
    });

    setIsLocationModalOpen(false);
  };


  // Handle Global Benchmark Form Apply
  const handleApplyGlobal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPostal = globalPostalCode.trim().toUpperCase();
    const countryObj = SUPPORTED_COUNTRIES.find(c => c.name.toLowerCase() === globalCountry.toLowerCase()) || SUPPORTED_COUNTRIES[0];

    setLocation({
      country: globalCountry,
      countryCode: countryObj.code,
      region: globalCity,
      city: globalCity,
      postalCode: cleanPostal,
      currency: formCurrency,
      isVerifiedPostal: verificationStatus === 'verified',
      isManualEntry: false
    });

    updateGlobalCurrency({ displayCurrency: formCurrency });

    setCustomerPreferences(prev => ({
      ...prev,
      displayCurrency: formCurrency
    }));

    setIsLocationModalOpen(false);
  };

  const applyPreset = (preset: PresetLocation) => {
    if (preset.country === 'Sri Lanka') {
      setActiveTab('map');
      return;
    }
    setGlobalCountry(preset.country);
    setGlobalCity(preset.city);
    setGlobalPostalCode(preset.postalCode);
    setFormCurrency(preset.currency);
    setVerificationStatus('verified');
  };

  const filteredCountries = SUPPORTED_COUNTRIES.filter(c => 
    c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
    c.code.toLowerCase().includes(countrySearch.toLowerCase())
  );

  const filteredCurrencies = SUPPORTED_CURRENCIES.filter(c => 
    c.name.toLowerCase().includes(currencySearch.toLowerCase()) ||
    c.code.toLowerCase().includes(currencySearch.toLowerCase())
  );

  const globalServingStoresCount = stores.filter(
    s => s.status === 'approved' && isStoreEligibleForAddress(s, globalPostalCode)
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className="findora-glass-elevated text-[#31372B] rounded-3xl max-w-2xl w-full overflow-hidden max-h-[92dvh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-dialog-title"
      >
        <div className="px-5 py-4 flex items-center justify-between bg-[#FAF7EE]/55 backdrop-blur-2xl shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 glass-surface text-[#C93B2B] rounded-2xl flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h2 id="location-dialog-title" className="font-editorial text-lg font-bold text-[#31372B] tracking-tight">
                Select Delivery Location
              </h2>
              <p className="text-xs text-[#5C6355]">
                Set your location to view nearby stores and delivery coverage.
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsLocationModalOpen(false)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/8 rounded-xl transition-colors cursor-pointer"
            aria-label="Close location dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 px-4 sm:px-6 py-2.5 bg-[#F6F4F1]/45 backdrop-blur-xl text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`py-2.5 px-3 rounded-xl text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] whitespace-nowrap ${
              activeTab === 'map'
                ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                : 'glass-surface text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="leading-tight">Interactive Map</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('global')}
            className={`py-2.5 px-3 rounded-xl text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] whitespace-nowrap ${
              activeTab === 'global'
                ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                : 'glass-surface text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span className="leading-tight">Global Hubs</span>
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto grow space-y-4 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] sm:pb-6">
          {activeTab === 'map' && (
            <GoogleMapPinPicker
              initialLat={location.latitude}
              initialLng={location.longitude}
              initialAddress={location.formattedAddress || `${location.city}, ${location.country}`}
              initialHasSelection={Boolean(location.hasPinLocation && location.latitude != null && location.longitude != null)}
              title="Interactive Pin & Address Search"
              subtitle="Search for an address or click the map to set your pin."
              confirmButtonText="Confirm Delivery Location"
              onConfirm={handleConfirmMapPin}
              onCancel={() => setIsLocationModalOpen(false)}
            />
          )}

          {activeTab === 'global' && (
            <form onSubmit={handleApplyGlobal} className="space-y-4 text-xs">
              <div>
                <label className="block text-xs font-semibold text-[#5C6355] mb-2">
                  Benchmark Hubs
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PRESET_LOCATIONS.filter(p => p.country !== 'Sri Lanka').map(p => (
                    <button
                      type="button"
                      key={p.label}
                      onClick={() => applyPreset(p)}
                      className={`p-3 text-left rounded-2xl text-xs transition-all cursor-pointer ${
                        globalCity === p.city && globalPostalCode === p.postalCode
                          ? 'findora-btn-obsidian text-[#FAF7EE] font-semibold shadow-sm'
                          : 'glass-surface hover:bg-[#FAF7EE]/75 text-[#31372B]'
                      }`}
                    >
                      <div className="font-bold">{p.city}</div>
                      <div className={`text-[11px] font-mono tabular-nums ${globalCity === p.city && globalPostalCode === p.postalCode ? 'text-[#FAF7EE]/80' : 'text-[#5C6355]'}`}>
                        {p.postalCode} · {p.currency}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold text-[#31372B]">Country</label>
                <select
                  value={globalCountry}
                  onChange={(e) => {
                    const sel = SUPPORTED_COUNTRIES.find(c => c.name === e.target.value);
                    setGlobalCountry(e.target.value);
                    if (sel) {
                      setFormCurrency(sel.defaultCurrency);
                      if (sel.regions[0]) {
                        setGlobalCity(sel.regions[0].city);
                        setGlobalPostalCode(sel.regions[0].postal);
                      }
                    }
                  }}
                  className="w-full px-3.5 py-2.5 glass-input"
                >
                  {SUPPORTED_COUNTRIES.filter(c => c.name !== 'Sri Lanka').map(c => (
                    <option key={c.code} value={c.name}>
                      {c.name} ({c.code}) — {c.hasStores ? 'Local Stores Available' : 'No Local Stores'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">City</label>
                  <input
                    type="text"
                    value={globalCity}
                    onChange={(e) => setGlobalCity(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 glass-input"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Postal Code</label>
                  <input
                    type="text"
                    value={globalPostalCode}
                    onChange={(e) => setGlobalPostalCode(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 glass-input font-mono uppercase"
                  />
                </div>
              </div>

              <div className="p-3.5 glass-surface rounded-2xl flex items-center justify-between text-xs">
                <span className="text-[#5C6355]">
                  Stores serving <strong className="text-[#31372B]">{globalPostalCode}</strong>
                </span>
                <span className="font-mono font-bold text-[#31372B] tabular-nums">
                  {globalServingStoresCount} store{globalServingStoresCount === 1 ? '' : 's'}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-[#31372B]">
                    Display Currency
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLocationModalOpen(false);
                      setIsCurrencyModalOpen(true);
                    }}
                    className="text-xs text-[#C93B2B] hover:text-[#31372B] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Currency Settings</span>
                  </button>
                </div>
                <select
                  value={formCurrency}
                  onChange={(e) => setFormCurrency(e.target.value)}
                  className="w-full px-3.5 py-2.5 glass-input font-medium"
                >
                  {filteredCurrencies.map(cur => (
                    <option key={cur.code} value={cur.code}>
                      {cur.code} — {cur.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(false)}
                  className="px-4 py-2.5 min-h-[40px] glass-btn-secondary text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 min-h-[40px] findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Apply Location
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
