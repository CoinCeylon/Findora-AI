import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  POPULAR_CURRENCIES, 
  SupportedCurrencyInfo, 
  convertCurrency, 
  formatCurrencyAmount 
} from '../utils/currencyService';
import { 
  X, 
  Coins, 
  RefreshCw, 
  Check, 
  ShieldCheck, 
  ArrowRight, 
  Search, 
  Building2, 
  CreditCard,
  Clock,
  Sparkles
} from 'lucide-react';

export const CurrencySettingsModal: React.FC = () => {
  const {
    isCurrencyModalOpen,
    setIsCurrencyModalOpen,
    globalCurrency,
    setGlobalCurrency,
    exchangeData,
    refreshExchangeRates,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'display' | 'settlement' | 'rates'>('display');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useState(globalCurrency.displayCurrency);
  const [settlementMode, setSettlementMode] = useState(globalCurrency.settlementMode);
  const [preferredSettlement, setPreferredSettlement] = useState(globalCurrency.preferredSettlementCurrency);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  if (!isCurrencyModalOpen) return null;

  const filteredCurrencies = POPULAR_CURRENCIES.filter(
    (c) =>
      c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.country.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleRefreshRates = async () => {
    setIsRefreshing(true);
    setFeedbackMessage(null);
    try {
      await refreshExchangeRates();
      setFeedbackMessage('Exchange rates updated successfully from Open Exchange Rates feed.');
    } catch {
      setFeedbackMessage('Using verified central bank baseline rates.');
    } finally {
      setIsRefreshing(false);
      setTimeout(() => setFeedbackMessage(null), 4000);
    }
  };

  const handleSaveAndApply = () => {
    setGlobalCurrency({
      displayCurrency: selectedCurrency,
      settlementMode,
      preferredSettlementCurrency: preferredSettlement,
    });
    setIsCurrencyModalOpen(false);
  };

  // Preview conversion with sample product (£50.00 GBP)
  const sampleOriginalAmount = 50.0;
  const sampleOriginalCurrency = 'GBP';
  const sampleConversion = convertCurrency(
    sampleOriginalAmount,
    sampleOriginalCurrency,
    selectedCurrency,
    exchangeData
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-2xl findora-glass-elevated rounded-3xl flex flex-col max-h-[90dvh] overflow-hidden text-[#31372B]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="currency-modal-title"
      >
        <div className="p-4 sm:p-5 flex items-center justify-between bg-[#FAF7EE]/55 backdrop-blur-2xl shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl glass-surface text-[#C93B2B] flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h2 id="currency-modal-title" className="font-editorial text-lg sm:text-xl font-bold text-[#31372B] tracking-tight">
                Currency Settings
              </h2>
              <p className="text-xs text-[#5C6355]">
                Manage display currency and settlement preferences
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsCurrencyModalOpen(false)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/8 transition-colors cursor-pointer"
            aria-label="Close currency settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex overflow-x-auto bg-[#F6F4F1]/45 backdrop-blur-xl px-4 sm:px-6 py-2.5 gap-2 text-xs font-semibold shrink-0">
          <button
            onClick={() => setActiveTab('display')}
            className={`px-3.5 py-2 rounded-xl whitespace-nowrap shrink-0 min-h-[40px] transition-all cursor-pointer ${
              activeTab === 'display'
                ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                : 'glass-surface text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            Display Currency ({selectedCurrency})
          </button>
          <button
            onClick={() => setActiveTab('settlement')}
            className={`px-3.5 py-2 rounded-xl whitespace-nowrap shrink-0 min-h-[40px] transition-all cursor-pointer ${
              activeTab === 'settlement'
                ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                : 'glass-surface text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            Settlement Rules
          </button>
          <button
            onClick={() => setActiveTab('rates')}
            className={`px-3.5 py-2 rounded-xl whitespace-nowrap shrink-0 min-h-[40px] transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'rates'
                ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                : 'glass-surface text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            <span>Exchange Rates</span>
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {feedbackMessage && (
            <div className="p-3 bg-[#F95C4B]/10 backdrop-blur-xl text-[#31372B] text-xs rounded-2xl flex items-center gap-2">
              <Check className="w-4 h-4 text-[#C93B2B] shrink-0" />
              <span>{feedbackMessage}</span>
            </div>
          )}

          {activeTab === 'display' && (
            <div className="space-y-4">
              <div className="p-4 glass-surface rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#31372B]">
                  <span>Conversion Preview</span>
                  <span className="font-mono text-[11px] text-[#5C6355] tabular-nums">
                    1 {sampleOriginalCurrency} = {sampleConversion.rate} {selectedCurrency}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 bg-[#FAF7EE]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] rounded-xl">
                  <div>
                    <span className="text-[11px] text-[#5C6355] block">Store Amount</span>
                    <span className="text-sm font-bold font-mono text-[#31372B] tabular-nums">
                      {formatCurrencyAmount(sampleOriginalAmount, sampleOriginalCurrency)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ArrowRight className="w-4 h-4 text-[#5C6355] hidden sm:block" />
                    <div className="text-left sm:text-right">
                      <span className="text-[11px] text-[#5C6355] block">Estimated Display</span>
                      <span className="text-base font-bold font-mono text-[#C93B2B] tabular-nums">
                        {sampleConversion.formatted}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-[#5C6355] leading-relaxed">
                  Prices convert to <strong>{selectedCurrency}</strong> for preview while keeping each merchant&apos;s native price visible.
                </p>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C6355]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search currency by code, name, or country..."
                  className="w-full pl-10 pr-4 py-2.5 glass-input text-xs placeholder-[#5C6355]/70"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {filteredCurrencies.map((c) => {
                  const isSelected = selectedCurrency === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setSelectedCurrency(c.code)}
                      className={`p-3 rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'findora-btn-obsidian text-[#FAF7EE] shadow-md'
                          : 'glass-surface hover:bg-[#FAF7EE]/75 text-[#31372B]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base">{c.flag}</span>
                        <span className={`text-[11px] font-mono font-bold tabular-nums ${
                          isSelected ? 'text-[#FAF7EE]/90' : 'text-[#5C6355]'
                        }`}>
                          {c.code}
                        </span>
                      </div>
                      <div className="mt-2">
                        <div className="font-semibold text-xs truncate">{c.name}</div>
                        <div className={`text-[11px] truncate ${isSelected ? 'text-[#FAF7EE]/75' : 'text-[#5C6355]'}`}>
                          {c.symbol} · {c.country}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'settlement' && (
            <div className="space-y-4">
              <div className="p-4 glass-surface rounded-2xl space-y-2">
                <div className="flex items-center gap-2 font-semibold text-xs text-[#31372B]">
                  <ShieldCheck className="w-4 h-4 text-[#C93B2B]" />
                  <span>Settlement Transparency</span>
                </div>
                <p className="text-xs text-[#5C6355] leading-relaxed">
                  Converted amounts use live open-market feeds for estimation. Final charges settle through merchant bank processors.
                </p>
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-[#31372B] block">
                  Select Settlement Method
                </label>

                <button
                  type="button"
                  onClick={() => setSettlementMode('store_native')}
                  className={`w-full text-left p-4 rounded-2xl cursor-pointer transition-all ${
                    settlementMode === 'store_native'
                      ? 'bg-[#FAF7EE]/85 shadow-[0_12px_28px_-10px_rgba(249,92,75,0.32),inset_0_1px_0_rgba(255,255,255,0.85)]'
                      : 'glass-surface hover:bg-[#FAF7EE]/75'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-5 h-5 rounded-md flex items-center justify-center mt-0.5 shrink-0 ${
                      settlementMode === 'store_native'
                        ? 'bg-[#F95C4B] text-[#FAF7EE]'
                        : 'bg-[#31372B]/10 shadow-[inset_0_1px_2px_rgba(49,55,43,0.18)]'
                    }`}>
                      {settlementMode === 'store_native' && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#31372B] flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#C93B2B]" />
                        <span>Store Native Settlement (Recommended)</span>
                      </div>
                      <p className="text-[11px] text-[#5C6355] mt-1 leading-relaxed">
                        Your card is charged in the merchant&apos;s local currency (e.g. LKR, GBP, EUR, USD).
                      </p>
                    </div>
                  </div>
                </button>

                <div
                  onClick={() => setSettlementMode('customer_choice')}
                  className={`p-4 rounded-2xl cursor-pointer transition-all ${
                    settlementMode === 'customer_choice'
                      ? 'bg-[#FAF7EE]/85 shadow-[0_12px_28px_-10px_rgba(249,92,75,0.32),inset_0_1px_0_rgba(255,255,255,0.85)]'
                      : 'glass-surface hover:bg-[#FAF7EE]/75'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-5 h-5 rounded-md flex items-center justify-center mt-0.5 shrink-0 ${
                      settlementMode === 'customer_choice'
                        ? 'bg-[#F95C4B] text-[#FAF7EE]'
                        : 'bg-[#31372B]/10 shadow-[inset_0_1px_2px_rgba(49,55,43,0.18)]'
                    }`}>
                      {settlementMode === 'customer_choice' && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div className="flex-1">
                      <div className="text-xs font-semibold text-[#31372B] flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-[#C93B2B]" />
                        <span>Multi-Currency Direct Settlement</span>
                      </div>
                      <p className="text-[11px] text-[#5C6355] mt-1 leading-relaxed">
                        Attempt direct settlement in {preferredSettlement} where supported by payment gateways.
                      </p>

                      {settlementMode === 'customer_choice' && (
                        <div className="mt-3 pt-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                          <span className="text-[11px] text-[#5C6355] font-medium">Preferred Currency:</span>
                          <select
                            value={preferredSettlement}
                            onChange={(e) => setPreferredSettlement(e.target.value)}
                            className="px-2.5 py-1.5 glass-input text-xs font-mono font-semibold"
                          >
                            {POPULAR_CURRENCIES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.code} ({c.symbol}) - {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'rates' && (
            <div className="space-y-4">
              <div className="p-4 glass-surface rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#C93B2B]" />
                    <span className="text-xs font-bold text-[#31372B]">Rate Feed Status</span>
                  </div>
                  <button
                    onClick={handleRefreshRates}
                    disabled={isRefreshing}
                    className="px-3.5 py-2 min-h-[40px] findora-btn-obsidian rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                    <span>{isRefreshing ? 'Refreshing...' : 'Refresh Rates'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono text-[#5C6355]">
                  <div>
                    <span className="text-[11px] block">Source</span>
                    <strong className="text-[#31372B] text-xs">{exchangeData.source}</strong>
                  </div>
                  <div>
                    <span className="text-[11px] block">Last Updated</span>
                    <strong className="text-[#31372B] text-xs tabular-nums">{exchangeData.lastUpdatedUtc}</strong>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#5C6355] mb-2 font-mono">
                  Rates (Base: 1 USD)
                </h4>
                <div className="glass-surface rounded-2xl p-1.5 space-y-1 max-h-56 overflow-y-auto font-mono text-xs tabular-nums">
                  {POPULAR_CURRENCIES.map((c) => {
                    const rate = exchangeData.rates[c.code] || 1;
                    return (
                      <div key={c.code} className="p-2.5 rounded-xl odd:bg-[#FAF7EE]/30 flex items-center justify-between hover:bg-[#E8DEC8]/35 transition-colors">
                        <div className="flex items-center gap-2">
                          <span>{c.flag}</span>
                          <span className="font-bold text-[#31372B]">{c.code}</span>
                          <span className="text-[#5C6355] text-[11px]">({c.name})</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-[#31372B]">{rate.toFixed(4)}</span>
                          <span className="text-[11px] text-[#5C6355] ml-1">{c.symbol}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div
          className="p-4 sm:px-6 bg-[#F6F4F1]/55 backdrop-blur-2xl flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0"
          style={{ paddingBottom: 'max(1rem, calc(0.75rem + env(safe-area-inset-bottom, 0px)))' }}
        >
          <div className="text-xs text-[#5C6355] flex items-center gap-1.5 font-mono">
            <Sparkles className="w-3.5 h-3.5 text-[#C93B2B]" />
            <span>
              Active: <strong className="text-[#31372B]">{selectedCurrency}</strong> ({settlementMode === 'store_native' ? 'Store Native' : preferredSettlement})
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsCurrencyModalOpen(false)}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[40px] glass-btn-secondary text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAndApply}
              className="w-full sm:w-auto px-5 py-2.5 min-h-[40px] findora-btn-coral rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Currency</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
