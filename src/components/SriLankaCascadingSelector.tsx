import React, { useState, useEffect, useMemo } from 'react';
import { 
  GEO_PROVINCES,
  GEO_DISTRICTS,
  GEO_DS_DIVISIONS,
  GEO_GN_DIVISIONS,
  GeoProvince,
  GeoDistrict,
  GeoDSDivision,
  GeoGNDivision,
  getGeoProvinces,
  getGeoDistricts,
  getGeoDSDivisions,
  getGeoGNDivisions,
  searchAllSriLankaGeo,
  SriLankaLocationRecord
} from '../data/sriLankaLocations';
import { 
  MapPin, 
  Search, 
  CheckCircle2, 
  AlertCircle, 
  ChevronDown, 
  Check, 
  Layers, 
  Building2, 
  RotateCcw,
  Info,
  HelpCircle
} from 'lucide-react';
import { UserLocation, Store } from '../types';

export interface SriLankaLocationSelection {
  country: string;
  countryCode: string;
  province: string;
  district: string;
  dsDivision: string;
  gnDivision: string;
  city: string;
  postalCode: string;
  currency: string;
  provinceId: string;
  districtId: string;
  dsDivisionId: string;
  gnDivisionId: string;
  locationId: string;
  isVerifiedPostal: boolean;
  isManualEntry: boolean;
  saveToProfile?: boolean;
  addressLabel?: string;
}

interface SriLankaCascadingSelectorProps {
  currentLocation?: Partial<UserLocation>;
  stores?: Store[];
  isStoreEligibleForAddress?: (store: Store, postalCode: string) => boolean;
  onSelectLocation: (location: SriLankaLocationSelection) => void;
  onCancel?: () => void;
  mode?: 'customer' | 'store_admin';
}

export const SriLankaCascadingSelector: React.FC<SriLankaCascadingSelectorProps> = ({
  currentLocation,
  stores = [],
  isStoreEligibleForAddress,
  onSelectLocation,
  onCancel,
  mode = 'customer'
}) => {
  // Cascading Selection State across the 4-tier Official Hierarchy:
  // Province (9) -> District (25) -> DS Division (331) -> GN Division / Town
  const [selectedProvinceId, setSelectedProvinceId] = useState<string>(
    currentLocation?.provinceId || 'lk-wp'
  );
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>(
    currentLocation?.districtId || 'lk-wp-col'
  );
  const [selectedDsDivisionId, setSelectedDsDivisionId] = useState<string>(
    currentLocation?.dsDivisionId || 'lk-wp-col-thi'
  );
  const [selectedGnDivisionId, setSelectedGnDivisionId] = useState<string>(
    currentLocation?.gnDivisionId || 'lk-wp-col-thi-gn03'
  );

  // Manual / Unverified Entry Toggle & Form State
  const [isManualEntry, setIsManualEntry] = useState<boolean>(
    currentLocation?.isManualEntry || false
  );
  const [manualProvince, setManualProvince] = useState(currentLocation?.province || '');
  const [manualDistrict, setManualDistrict] = useState(currentLocation?.district || '');
  const [manualDsDivision, setManualDsDivision] = useState(currentLocation?.dsDivision || '');
  const [manualGnDivision, setManualGnDivision] = useState(currentLocation?.gnDivision || currentLocation?.city || '');
  const [manualPostalCode, setManualPostalCode] = useState(currentLocation?.postalCode || '');
  const [manualError, setManualError] = useState<string | null>(null);

  // Fast Universal Search across all 3 languages (English, Sinhala, Tamil)
  const [universalSearchQuery, setUniversalSearchQuery] = useState('');
  const [isSearchActive, setIsSearchActive] = useState(false);

  // Active Open Dropdown Tracker: 'province' | 'district' | 'ds' | 'gn' | null
  const [openDropdown, setOpenDropdown] = useState<'province' | 'district' | 'ds' | 'gn' | null>(null);

  // Individual search filters inside each dropdown
  const [provinceSearch, setProvinceSearch] = useState('');
  const [districtSearch, setDistrictSearch] = useState('');
  const [dsSearch, setDsSearch] = useState('');
  const [gnSearch, setGnSearch] = useState('');

  // Customer Profile save preferences
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [profileLabel, setProfileLabel] = useState('Home (Sri Lanka)');

  // Initialize from props if IDs missing but names present
  useEffect(() => {
    if (currentLocation?.district && !currentLocation?.districtId) {
      const distMatch = GEO_DISTRICTS.find(
        d => d.name.toLowerCase() === currentLocation.district?.toLowerCase()
      );
      if (distMatch) {
        setSelectedProvinceId(distMatch.provinceId);
        setSelectedDistrictId(distMatch.id);
        const dsList = getGeoDSDivisions(distMatch.id);
        if (dsList[0]) setSelectedDsDivisionId(dsList[0].id);
      }
    }
  }, [currentLocation]);

  // Hierarchy Data Accessors
  const availableProvinces = useMemo(() => getGeoProvinces(), []);

  const availableDistricts = useMemo(() => {
    return getGeoDistricts(selectedProvinceId);
  }, [selectedProvinceId]);

  const availableDsDivisions = useMemo(() => {
    return getGeoDSDivisions(selectedDistrictId);
  }, [selectedDistrictId]);

  const availableGnDivisions = useMemo(() => {
    return getGeoGNDivisions(selectedDsDivisionId);
  }, [selectedDsDivisionId]);

  // Selected Objects
  const currentProvince = useMemo(() => {
    return GEO_PROVINCES.find(p => p.id === selectedProvinceId) || GEO_PROVINCES[0];
  }, [selectedProvinceId]);

  const currentDistrict = useMemo(() => {
    return GEO_DISTRICTS.find(d => d.id === selectedDistrictId) || availableDistricts[0] || GEO_DISTRICTS[0];
  }, [selectedDistrictId, availableDistricts]);

  const currentDsDivision = useMemo(() => {
    return GEO_DS_DIVISIONS.find(d => d.id === selectedDsDivisionId) || availableDsDivisions[0] || GEO_DS_DIVISIONS[0];
  }, [selectedDsDivisionId, availableDsDivisions]);

  const currentGnDivision = useMemo(() => {
    return GEO_GN_DIVISIONS.find(g => g.id === selectedGnDivisionId) || availableGnDivisions[0] || GEO_GN_DIVISIONS[0];
  }, [selectedGnDivisionId, availableGnDivisions]);

  // Cascade Handlers
  const handleSelectProvince = (prov: GeoProvince) => {
    setSelectedProvinceId(prov.id);
    const districts = getGeoDistricts(prov.id);
    const firstDistrict = districts[0] || GEO_DISTRICTS[0];
    setSelectedDistrictId(firstDistrict.id);

    const dsList = getGeoDSDivisions(firstDistrict.id);
    const firstDs = dsList[0] || GEO_DS_DIVISIONS[0];
    setSelectedDsDivisionId(firstDs.id);

    const gnList = getGeoGNDivisions(firstDs.id);
    const firstGn = gnList[0] || GEO_GN_DIVISIONS[0];
    setSelectedGnDivisionId(firstGn.id);

    setOpenDropdown(null);
    setProvinceSearch('');
  };

  const handleSelectDistrict = (dist: GeoDistrict) => {
    setSelectedDistrictId(dist.id);

    const dsList = getGeoDSDivisions(dist.id);
    const firstDs = dsList[0] || GEO_DS_DIVISIONS[0];
    setSelectedDsDivisionId(firstDs.id);

    const gnList = getGeoGNDivisions(firstDs.id);
    const firstGn = gnList[0] || GEO_GN_DIVISIONS[0];
    setSelectedGnDivisionId(firstGn.id);

    setOpenDropdown(null);
    setDistrictSearch('');
  };

  const handleSelectDsDivision = (ds: GeoDSDivision) => {
    setSelectedDsDivisionId(ds.id);

    const gnList = getGeoGNDivisions(ds.id);
    const firstGn = gnList[0] || GEO_GN_DIVISIONS[0];
    setSelectedGnDivisionId(firstGn.id);

    setOpenDropdown(null);
    setDsSearch('');
  };

  const handleSelectGnDivision = (gn: GeoGNDivision) => {
    setSelectedGnDivisionId(gn.id);
    setOpenDropdown(null);
    setGnSearch('');
  };

  // Universal Search Handlers
  const searchResults = useMemo(() => {
    if (!universalSearchQuery.trim() || universalSearchQuery.length < 2) return [];
    return searchAllSriLankaGeo(universalSearchQuery).slice(0, 8);
  }, [universalSearchQuery]);

  const handleApplySearchResult = (item: {
    province: GeoProvince;
    district: GeoDistrict;
    dsDivision: GeoDSDivision;
    gnDivision: GeoGNDivision;
  }) => {
    setSelectedProvinceId(item.province.id);
    setSelectedDistrictId(item.district.id);
    setSelectedDsDivisionId(item.dsDivision.id);
    setSelectedGnDivisionId(item.gnDivision.id);
    setUniversalSearchQuery('');
    setIsSearchActive(false);
    setIsManualEntry(false);
  };

  // Active evaluated postal code & town for display
  const effectivePostalCode = isManualEntry ? manualPostalCode.trim() : (currentGnDivision?.postalCode || currentDistrict.defaultPostalCode);
  const effectiveCity = isManualEntry ? manualGnDivision.trim() : currentGnDivision.name;

  // Real store eligibility preview
  const servingStores = useMemo(() => {
    if (!effectivePostalCode || !isStoreEligibleForAddress) return [];
    return stores.filter(s => s.status === 'approved' && isStoreEligibleForAddress(s, effectivePostalCode));
  }, [stores, effectivePostalCode, isStoreEligibleForAddress]);

  // Form Submit
  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();

    setManualError(null);
    if (isManualEntry) {
      if (!manualGnDivision.trim() || !manualPostalCode.trim()) {
        setManualError('Please specify the town/village name and postal code.');
        return;
      }

      onSelectLocation({
        country: 'Sri Lanka',
        countryCode: 'LK',
        province: manualProvince,
        district: manualDistrict,
        dsDivision: manualDsDivision.trim() || manualDistrict,
        gnDivision: manualGnDivision.trim(),
        city: manualGnDivision.trim(),
        postalCode: manualPostalCode.trim(),
        currency: 'LKR',
        provinceId: 'lk-custom',
        districtId: 'lk-custom-dist',
        dsDivisionId: 'lk-custom-ds',
        gnDivisionId: 'lk-custom-gn',
        locationId: `lk-custom-${Date.now()}`,
        isVerifiedPostal: false,
        isManualEntry: true,
        saveToProfile,
        addressLabel: profileLabel
      });
      return;
    }

    onSelectLocation({
      country: 'Sri Lanka',
      countryCode: 'LK',
      province: currentProvince.name,
      district: currentDistrict.name,
      dsDivision: currentDsDivision.name,
      gnDivision: currentGnDivision.name,
      city: currentGnDivision.name,
      postalCode: currentGnDivision.postalCode || currentDistrict.defaultPostalCode,
      currency: 'LKR',
      provinceId: currentProvince.id,
      districtId: currentDistrict.id,
      dsDivisionId: currentDsDivision.id,
      gnDivisionId: currentGnDivision.id,
      locationId: currentGnDivision.id,
      isVerifiedPostal: true,
      isManualEntry: false,
      saveToProfile,
      addressLabel: profileLabel
    });
  };

  return (
    <div className="space-y-5 text-[#31372B]">
      {/* 1. Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap text-xs text-[#5C6355]">
            <span className="font-semibold text-[#C93B2B]">
              Sri Lanka Geographic Directory
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">9 Provinces · 25 Districts · DS &amp; GN Hierarchy</span>
          </div>
          <h3 className="font-editorial text-base sm:text-lg font-semibold text-[#31372B] mt-1 flex items-center gap-2 flex-wrap">
            <span>{mode === 'store_admin' ? 'Configure Physical Store Location' : 'Select Sri Lankan Location'}</span>
            <span className="text-xs font-sans font-normal text-[#5C6355]">
              ({currentDistrict.name}, {currentProvince.name})
            </span>
          </h3>
        </div>

        {/* Mode Toggle */}
        <div className="flex items-center gap-1 self-start sm:self-center glass-surface p-1 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setIsManualEntry(false)}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              !isManualEntry
                ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                : 'text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            Official Directory
          </button>
          <button
            type="button"
            onClick={() => setIsManualEntry(true)}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isManualEntry
                ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                : 'text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            Enter Manually
          </button>
        </div>
      </div>

      {/* 2. Fast Universal Search */}
      {!isManualEntry && (
        <div className="relative">
          <div className="flex items-center gap-2.5 p-2.5 glass-input rounded-xl focus-within:ring-2 focus-within:ring-[#F95C4B]/20 transition-colors">
            <Search className="w-4 h-4 text-[#5C6355] shrink-0" />
            <input
              type="text"
              value={universalSearchQuery}
              onChange={(e) => {
                setUniversalSearchQuery(e.target.value);
                setIsSearchActive(true);
              }}
              placeholder="Search towns, GN divisions, or postal codes (e.g. 'Trincomalee', 'Nilaveli', 'ත්‍රිකුණාමලය', '00300')..."
              className="grow bg-transparent text-xs text-[#31372B] placeholder-[#5C6355]/70 focus:outline-none"
            />
            {universalSearchQuery && (
              <button
                type="button"
                onClick={() => {
                  setUniversalSearchQuery('');
                  setIsSearchActive(false);
                }}
                className="text-xs text-[#5C6355] hover:text-[#31372B] px-1.5 font-bold cursor-pointer"
                aria-label="Clear location search"
              >
                ✕
              </button>
            )}
          </div>

          {isSearchActive && searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 z-30 mt-1.5 findora-glass-elevated rounded-2xl overflow-hidden max-h-64 overflow-y-auto">
              <div className="px-3.5 py-2 bg-[#FAF7EE]/75 text-[11px] font-semibold text-[#5C6355] tabular-nums">
                Matching Locations ({searchResults.length})
              </div>
              <div className="p-1.5 space-y-1 text-xs">
                {searchResults.map(res => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => handleApplySearchResult(res)}
                    className="w-full text-left p-2.5 rounded-xl hover:bg-[#E8DEC8]/45 flex items-center justify-between group cursor-pointer transition-colors"
                  >
                    <div>
                      <div className="font-bold text-[#31372B] flex items-center gap-1.5 flex-wrap">
                        <span>{res.gnDivision.name}</span>
                        <span className="text-[11px] text-[#5C6355] font-normal">
                          ({res.gnDivision.nameSi} · {res.gnDivision.nameTa})
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5C6355]">
                        {res.dsDivision.name} DS · {res.district.name} District · {res.province.name}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono font-bold text-[#C93B2B] text-xs tabular-nums">
                        {res.gnDivision.postalCode}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. The 4-Tier Official Administrative Hierarchy */}
      {!isManualEntry ? (
        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* TIER 1: PROVINCE (පළාත / மாகாணம்) */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#31372B]">
                  1. Province (පළාත)
                </label>
                <span className="text-[10px] text-[#5C6355]">1st Tier</span>
              </div>
              <button
                type="button"
                onClick={() => setOpenDropdown(openDropdown === 'province' ? null : 'province')}
                className="w-full p-2.5 glass-input rounded-xl text-xs text-left flex items-center justify-between hover:bg-[#FAF7EE]/85 focus:ring-2 focus:ring-[#F95C4B]/20 cursor-pointer"
              >
                <div className="truncate">
                  <span className="font-bold text-[#31372B] block truncate">{currentProvince.name}</span>
                  <span className="text-[10px] text-[#5C6355] block truncate">{currentProvince.nameSi} · {currentProvince.nameTa}</span>
                </div>
                <ChevronDown className={`w-4 h-4 text-[#5C6355] shrink-0 ml-1 transition-transform ${openDropdown === 'province' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'province' && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 findora-glass-elevated rounded-2xl p-2 space-y-2">
                  <input
                    type="text"
                    value={provinceSearch}
                    onChange={(e) => setProvinceSearch(e.target.value)}
                    placeholder="Search 9 provinces..."
                    className="w-full px-2.5 py-1.5 text-xs glass-input rounded-lg focus:outline-none"
                    autoFocus
                  />
                  <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
                    {availableProvinces
                      .filter(p => p.name.toLowerCase().includes(provinceSearch.toLowerCase()) || p.nameSi.includes(provinceSearch) || p.nameTa.includes(provinceSearch))
                      .map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectProvince(p)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between cursor-pointer ${
                            selectedProvinceId === p.id ? 'bg-[#31372B] text-[#FAF7EE] font-bold' : 'hover:bg-[#E8DEC8]/45 text-[#31372B]'
                          }`}
                        >
                          <div>
                            <span className="block">{p.name}</span>
                            <span className={`text-[10px] block ${selectedProvinceId === p.id ? 'text-[#FAF7EE]/75' : 'text-[#5C6355]'}`}>
                              {p.nameSi} · {p.nameTa}
                            </span>
                          </div>
                          {selectedProvinceId === p.id && <Check className="w-3.5 h-3.5 text-[#F95C4B]" />}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* TIER 2: DISTRICT (දිස්ත්‍රික්කය / மாவட்டம்) */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#31372B]">
                  2. District (දිස්ත්‍රික්කය)
                </label>
                <span className="text-[10px] text-[#5C6355]">2nd Tier</span>
              </div>
              <button
                type="button"
                onClick={() => setOpenDropdown(openDropdown === 'district' ? null : 'district')}
                className="w-full p-2.5 glass-input rounded-xl text-xs text-left flex items-center justify-between hover:bg-[#FAF7EE]/85 focus:ring-2 focus:ring-[#F95C4B]/20 cursor-pointer"
              >
                <div className="truncate">
                  <span className="font-bold text-[#31372B] block truncate">{currentDistrict.name}</span>
                  <span className="text-[10px] text-[#5C6355] block truncate">{currentDistrict.nameSi} · {currentDistrict.nameTa}</span>
                </div>
                <ChevronDown className={`w-4 h-4 text-[#5C6355] shrink-0 ml-1 transition-transform ${openDropdown === 'district' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'district' && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 findora-glass-elevated rounded-2xl p-2 space-y-2">
                  <input
                    type="text"
                    value={districtSearch}
                    onChange={(e) => setDistrictSearch(e.target.value)}
                    placeholder="Search districts..."
                    className="w-full px-2.5 py-1.5 text-xs glass-input rounded-lg focus:outline-none"
                    autoFocus
                  />
                  <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
                    {availableDistricts
                      .filter(d => d.name.toLowerCase().includes(districtSearch.toLowerCase()) || d.nameSi.includes(districtSearch) || d.nameTa.includes(districtSearch))
                      .map(d => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => handleSelectDistrict(d)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between cursor-pointer ${
                            selectedDistrictId === d.id ? 'bg-[#31372B] text-[#FAF7EE] font-bold' : 'hover:bg-[#E8DEC8]/45 text-[#31372B]'
                          }`}
                        >
                          <div>
                            <span className="block">{d.name}</span>
                            <span className={`text-[10px] block ${selectedDistrictId === d.id ? 'text-[#FAF7EE]/75' : 'text-[#5C6355]'}`}>
                              {d.nameSi} · {d.nameTa}
                            </span>
                          </div>
                          {selectedDistrictId === d.id && <Check className="w-3.5 h-3.5 text-[#F95C4B]" />}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* TIER 3: DS DIVISION (ප්‍රාදේශීය ලේකම් කොට්ඨාසය / பிரதேச செயலகம்) */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#31372B]">
                  3. DS Division (ප්‍රා.ලේ.)
                </label>
                <span className="text-[10px] text-[#5C6355]">3rd Tier</span>
              </div>
              <button
                type="button"
                onClick={() => setOpenDropdown(openDropdown === 'ds' ? null : 'ds')}
                className="w-full p-2.5 glass-input rounded-xl text-xs text-left flex items-center justify-between hover:bg-[#FAF7EE]/85 focus:ring-2 focus:ring-[#F95C4B]/20 cursor-pointer"
              >
                <div className="truncate">
                  <span className="font-bold text-[#31372B] block truncate">{currentDsDivision.name}</span>
                  <span className="text-[10px] text-[#5C6355] block truncate">{currentDsDivision.nameSi} · {currentDsDivision.nameTa}</span>
                </div>
                <ChevronDown className={`w-4 h-4 text-[#5C6355] shrink-0 ml-1 transition-transform ${openDropdown === 'ds' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'ds' && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 findora-glass-elevated rounded-2xl p-2 space-y-2">
                  <input
                    type="text"
                    value={dsSearch}
                    onChange={(e) => setDsSearch(e.target.value)}
                    placeholder="Search DS divisions in district..."
                    className="w-full px-2.5 py-1.5 text-xs glass-input rounded-lg focus:outline-none"
                    autoFocus
                  />
                  <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
                    {availableDsDivisions
                      .filter(ds => ds.name.toLowerCase().includes(dsSearch.toLowerCase()) || ds.nameSi.includes(dsSearch) || ds.nameTa.includes(dsSearch))
                      .map(ds => (
                        <button
                          key={ds.id}
                          type="button"
                          onClick={() => handleSelectDsDivision(ds)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between cursor-pointer ${
                            selectedDsDivisionId === ds.id ? 'bg-[#31372B] text-[#FAF7EE] font-bold' : 'hover:bg-[#E8DEC8]/45 text-[#31372B]'
                          }`}
                        >
                          <div>
                            <span className="block">{ds.name}</span>
                            <span className={`text-[10px] block ${selectedDsDivisionId === ds.id ? 'text-[#FAF7EE]/75' : 'text-[#5C6355]'}`}>
                              {ds.nameSi} · {ds.nameTa}
                            </span>
                          </div>
                          {selectedDsDivisionId === ds.id && <Check className="w-3.5 h-3.5 text-[#F95C4B]" />}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* TIER 4: GN DIVISION / LOCALITY / VILLAGE (ග්‍රාම නිලධාරී වසම / கிராம அலுவலர் பிரிவு) */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#31372B]">
                  4. GN Division / Locality (ග්‍රා.නි.)
                </label>
                <span className="text-[10px] text-[#5C6355]">Postal &amp; Area</span>
              </div>
              <button
                type="button"
                onClick={() => setOpenDropdown(openDropdown === 'gn' ? null : 'gn')}
                className="w-full p-2.5 glass-input rounded-xl text-xs text-left flex items-center justify-between hover:bg-[#FAF7EE]/85 focus:ring-2 focus:ring-[#F95C4B]/20 cursor-pointer"
              >
                <div className="truncate">
                  <span className="font-bold text-[#31372B] block truncate">{currentGnDivision.name}</span>
                  <span className="text-[10px] text-[#5C6355] block truncate tabular-nums">
                    Code: {currentGnDivision.postalCode} · {currentGnDivision.nameSi}
                  </span>
                </div>
                <ChevronDown className={`w-4 h-4 text-[#5C6355] shrink-0 ml-1 transition-transform ${openDropdown === 'gn' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'gn' && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 findora-glass-elevated rounded-2xl p-2 space-y-2">
                  <input
                    type="text"
                    value={gnSearch}
                    onChange={(e) => setGnSearch(e.target.value)}
                    placeholder="Search GN divisions & towns..."
                    className="w-full px-2.5 py-1.5 text-xs glass-input rounded-lg focus:outline-none"
                    autoFocus
                  />
                  <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
                    {availableGnDivisions
                      .filter(gn => gn.name.toLowerCase().includes(gnSearch.toLowerCase()) || gn.postalCode.includes(gnSearch) || gn.nameSi.includes(gnSearch) || gn.nameTa.includes(gnSearch))
                      .map(gn => (
                        <button
                          key={gn.id}
                          type="button"
                          onClick={() => handleSelectGnDivision(gn)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between cursor-pointer ${
                            selectedGnDivisionId === gn.id ? 'bg-[#31372B] text-[#FAF7EE] font-bold' : 'hover:bg-[#E8DEC8]/45 text-[#31372B]'
                          }`}
                        >
                          <div>
                            <span className="block">{gn.name}</span>
                            <span className={`text-[10px] block tabular-nums ${selectedGnDivisionId === gn.id ? 'text-[#FAF7EE]/75' : 'text-[#5C6355]'}`}>
                              Postal: {gn.postalCode} · {gn.nameSi}
                            </span>
                          </div>
                          {selectedGnDivisionId === gn.id && <Check className="w-3.5 h-3.5 text-[#F95C4B]" />}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Active Hierarchy Summary Banner */}
          <div className="p-3.5 glass-surface rounded-2xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#C93B2B] shrink-0" />
                <span className="font-bold text-[#31372B]">
                  {currentGnDivision.name}, {currentDsDivision.name}
                </span>
                <span className="font-mono text-[#C93B2B] text-[11px] font-semibold tabular-nums">
                  · {effectivePostalCode}
                </span>
              </div>
              <div className="text-[11px] text-[#5C6355]">
                {currentProvince.name} &rarr; {currentDistrict.name} District &rarr; {currentDsDivision.name} DS &rarr; {currentGnDivision.name}
              </div>
            </div>

            {mode === 'customer' && (
              <div className="text-right shrink-0">
                <span className="text-[11px] text-[#5C6355] font-medium block tabular-nums">
                  {servingStores.length} Store{servingStores.length === 1 ? '' : 's'} Serving Area
                </span>
              </div>
            )}
          </div>

          {/* Customer Profile Save Checkbox */}
          {mode === 'customer' && (
            <div className="p-3.5 glass-surface rounded-2xl space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#31372B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveToProfile}
                  onChange={(e) => setSaveToProfile(e.target.checked)}
                  className="rounded accent-[#F95C4B]"
                />
                <span>Save to Account Address Book</span>
              </label>
              {saveToProfile && (
                <div className="flex items-center gap-2 pl-5">
                  <label className="text-[11px] text-[#5C6355] shrink-0">Label:</label>
                  <input
                    type="text"
                    value={profileLabel}
                    onChange={(e) => setProfileLabel(e.target.value)}
                    placeholder="e.g. Home, Office, Beach House"
                    className="px-2.5 py-1 text-xs glass-input rounded-lg grow text-[#31372B] focus:outline-none focus:ring-2 focus:ring-[#F95C4B]/20"
                  />
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 glass-btn-secondary rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="px-5 py-2.5 findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              {mode === 'store_admin' ? 'Save Store Location' : 'Confirm & Apply Location'}
            </button>
          </div>
        </form>
      ) : (
        /* 4. Manual / Unverified Entry Form */
        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="p-3.5 bg-[#E8DEC8]/45 backdrop-blur-xl rounded-2xl text-xs text-[#31372B] flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Custom Location Entry</span>
              <p className="text-[11px] text-[#5C6355] mt-0.5">
                Use this option if your village or postal code is not listed in the directory above.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Province</label>
              <select
                value={manualProvince}
                onChange={(e) => setManualProvince(e.target.value)}
                className="w-full p-2.5 glass-input rounded-xl text-xs text-[#31372B]"
              >
                {GEO_PROVINCES.map(p => (
                  <option key={p.id} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">District</label>
              <input
                type="text"
                value={manualDistrict}
                onChange={(e) => setManualDistrict(e.target.value)}
                placeholder="e.g. Trincomalee, Colombo, Kandy"
                required
                className="w-full p-2.5 glass-input rounded-xl text-xs text-[#31372B]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">DS Division / Town</label>
              <input
                type="text"
                value={manualDsDivision}
                onChange={(e) => setManualDsDivision(e.target.value)}
                placeholder="e.g. Kuchchaveli, Kinniya, Thimbirigasyaya"
                className="w-full p-2.5 glass-input rounded-xl text-xs text-[#31372B]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Village / Locality / GN</label>
              <input
                type="text"
                value={manualGnDivision}
                onChange={(e) => setManualGnDivision(e.target.value)}
                placeholder="e.g. Nilaveli North Village"
                required
                className="w-full p-2.5 glass-input rounded-xl text-xs text-[#31372B]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#31372B] mb-1">Postal Code (5 Digits)</label>
              <input
                type="text"
                value={manualPostalCode}
                onChange={(e) => { setManualPostalCode(e.target.value); setManualError(null); }}
                placeholder="e.g. 31010"
                required
                className="w-full p-2.5 glass-input rounded-xl text-xs text-[#31372B] font-mono tabular-nums"
              />
            </div>
          </div>

          {manualError && (
            <div className="p-3 bg-rose-50/85 backdrop-blur-xl rounded-xl text-xs font-medium text-rose-800">
              {manualError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsManualEntry(false)}
              className="px-4 py-2 glass-btn-secondary rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Back to Directory
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Save Manual Location
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
