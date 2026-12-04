import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  GitCompare, 
  CheckCircle2, 
  ShoppingBag,
  Package,
  Check,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { PriceDisplay } from './PriceDisplay';

export const StoreComparisonView: React.FC = () => {
  const { 
    stores, 
    isStoresLoading,
    storesError,
    loadStores,
    products, 
    location, 
    formatPrice, 
    getConvertedEstimate, 
    customerPreferences, 
    basket, 
    addToBasket,
    calculateStoreDeliveryFee,
    isStoreEligibleForAddress,
    setActiveView
  } = useApp();

  const [comparisonMode, setComparisonMode] = useState<'single_item' | 'basket'>('single_item');
  const [acceptedSubstituteStoreId, setAcceptedSubstituteStoreId] = useState<string | null>(null);

  const localStores = stores.filter(s => s.status === 'approved');
  const benchmarkProduct = products[0] || null;

  return (
    <div className="space-y-5 sm:space-y-6 text-[#31372B]">
      {/* Header */}
      <div className="findora-glass rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#31372B]">
            Store &amp; Delivery Fee Comparison
          </h1>
          <p className="text-sm text-[#5C6355] mt-1 max-w-3xl leading-relaxed">
            Compare prices, stock, and delivery charges across verified stores serving {location.postalCode || location.city}.
          </p>
        </div>

        {/* Comparison Mode Switcher */}
        <div className="grid grid-cols-2 sm:flex rounded-xl bg-[#FAF7EE]/45 backdrop-blur-xl p-1 w-full sm:w-auto gap-1 shrink-0 shadow-[0_6px_18px_-8px_rgba(49,55,43,0.12)]">
          <button
            onClick={() => setComparisonMode('single_item')}
            className={`min-h-[40px] sm:min-h-[36px] px-4 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
              comparisonMode === 'single_item'
                ? 'findora-btn-obsidian shadow-sm'
                : 'text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Compare Product</span>
          </button>
          <button
            onClick={() => setComparisonMode('basket')}
            className={`min-h-[40px] sm:min-h-[36px] px-4 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
              comparisonMode === 'basket'
                ? 'findora-btn-obsidian shadow-sm'
                : 'text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Compare Basket ({basket.length})</span>
          </button>
        </div>
      </div>

      {/* Comparison Matrix Table */}
      {isStoresLoading ? (
        <div className="findora-glass rounded-2xl p-10 sm:p-14 text-center text-[#31372B]">
          <RefreshCw className="w-9 h-9 text-[#F95C4B] mx-auto mb-3 animate-spin" />
          <h2 className="font-editorial text-lg font-bold mb-1 text-[#31372B]">Loading Verified Stores...</h2>
          <p className="text-xs text-[#5C6355]">Fetching approved partner stores from database.</p>
        </div>
      ) : storesError && localStores.length === 0 ? (
        <div className="findora-glass bg-[#F95C4B]/[0.06] rounded-2xl p-8 sm:p-12 text-center text-[#31372B] space-y-3.5 shadow-[0_12px_32px_-12px_rgba(249,92,75,0.22)]">
          <AlertCircle className="w-10 h-10 text-[#F95C4B] mx-auto" />
          <h2 className="font-editorial text-xl font-bold text-[#31372B]">Store Database Lookup Failed</h2>
          <p className="text-xs text-[#5C6355] max-w-lg mx-auto leading-relaxed">{storesError}</p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadStores()}
              className="min-h-[40px] px-5 py-2.5 findora-btn-coral text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Store Lookup</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('catalog')}
              className="min-h-[40px] px-5 py-2.5 glass-btn-secondary text-[#31372B] text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
            >
              Back to Catalog
            </button>
          </div>
        </div>
      ) : localStores.length === 0 ? (
        <div className="findora-glass rounded-2xl p-8 sm:p-12 text-center text-[#31372B]">
          <GitCompare className="w-12 h-12 text-[#F95C4B] mx-auto mb-3 opacity-85" />
          <h2 className="font-editorial text-xl font-bold mb-2 text-[#31372B]">No Verified Stores Found</h2>
          <p className="text-sm text-[#5C6355] max-w-md mx-auto mb-6">
            No stores are currently registered for {location.city} ({location.postalCode}).
          </p>
          <button
            onClick={() => setActiveView('catalog')}
            className="min-h-[40px] px-6 py-2.5 findora-btn-coral text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
          >
            Explore Catalog
          </button>
        </div>
      ) : (
        <div className="findora-glass rounded-2xl overflow-hidden text-[#31372B]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF7EE]/55">
                  <th className="p-3.5 sm:p-4 font-bold text-[#31372B] w-36 sm:w-56 md:w-64 min-w-[130px] sm:min-w-[200px] uppercase tracking-wider text-[11px] font-mono sticky left-0 bg-[#FAF7EE]/85 backdrop-blur-md z-10">
                    Store &amp; Inventory
                  </th>
                  {localStores.map(store => {
                    const deliversHere = isStoreEligibleForAddress(store, location.postalCode);
                    return (
                      <th key={store.id} className="p-3.5 sm:p-4 font-semibold text-[#31372B] min-w-[210px] sm:min-w-[240px] align-top">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#31372B]">{store.name}</span>
                          <span className="font-mono text-[#5C6355] text-[11px] uppercase bg-[#31372B]/[0.06] px-2 py-0.5 rounded-lg shrink-0">{store.nativeCurrency}</span>
                        </div>
                        <div className="text-[11px] text-[#5C6355] font-normal mt-1">
                          {store.location.city} · {store.location.postalCode}
                        </div>
                        <div className="mt-2">
                          {deliversHere ? (
                            <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-500/12 px-2 py-0.5 rounded-lg inline-block">
                              Delivers to {location.postalCode}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-amber-900 bg-amber-500/12 px-2 py-0.5 rounded-lg inline-block">
                              Pickup Only
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {/* Row: Product or Basket Title */}
                <tr className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/55 transition-colors">
                  <td className="p-4 font-bold text-[#31372B] sticky left-0 bg-[#FAF7EE]/85 backdrop-blur-md z-10">
                    {comparisonMode === 'single_item' ? 'Item' : 'Basket Match'}
                  </td>
                  {localStores.map(store => {
                    if (comparisonMode === 'single_item') {
                      const storeProd = benchmarkProduct ? products.find(p => p.storeId === store.id && p.categoryId === benchmarkProduct.categoryId) : undefined;
                      return (
                        <td key={store.id} className="p-4">
                          {storeProd ? (
                            <div>
                              <span className="font-bold text-[#31372B] block">{storeProd.title}</span>
                              <span className="text-[#5C6355] text-[11px] block mt-0.5">{storeProd.unitSpec}</span>
                            </div>
                          ) : (
                            <span className="text-[#5C6355] italic">Unavailable</span>
                          )}
                        </td>
                      );
                    } else {
                      const matchingItemsCount = basket.filter(item => {
                        const prod = products.find(p => p.id === item.productId);
                        return prod?.storeId === store.id;
                      }).length;
                      const totalBasketUniqueItems = basket.length;
                      const isFullMatch = matchingItemsCount === totalBasketUniqueItems && totalBasketUniqueItems > 0;

                      return (
                        <td key={store.id} className="p-4">
                          {totalBasketUniqueItems === 0 ? (
                            <span className="text-[#5C6355]">Basket empty</span>
                          ) : isFullMatch ? (
                            <span className="font-bold text-emerald-800 bg-emerald-500/12 px-2.5 py-1 rounded-lg inline-block">
                              Full Match ({matchingItemsCount}/{totalBasketUniqueItems})
                            </span>
                          ) : (
                            <span className="font-semibold text-amber-900 bg-amber-500/12 px-2.5 py-1 rounded-lg inline-block">
                              Partial Match ({matchingItemsCount}/{totalBasketUniqueItems})
                            </span>
                          )}
                        </td>
                      );
                    }
                  })}
                </tr>

                {/* Row: Item Price & Currency Conversion */}
                <tr className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/55 transition-colors">
                  <td className="p-4 font-bold text-[#31372B] sticky left-0 bg-[#FAF7EE]/85 backdrop-blur-md z-10">
                    Unit Price
                  </td>
                  {localStores.map(store => {
                    const storeProd = benchmarkProduct ? products.find(p => p.storeId === store.id && p.categoryId === benchmarkProduct.categoryId) : undefined;
                    if (!storeProd) {
                      return <td key={store.id} className="p-4 text-[#5C6355]">—</td>;
                    }
                    return (
                      <td key={store.id} className="p-4">
                        <PriceDisplay
                          amount={storeProd.basePrice}
                          currency={storeProd.currency}
                          size="sm"
                          layout="stacked"
                          storeName={store.name}
                        />
                      </td>
                    );
                  })}
                </tr>

                {/* Row: Stock State */}
                <tr className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/55 transition-colors">
                  <td className="p-4 font-bold text-[#31372B] sticky left-0 bg-[#FAF7EE]/85 backdrop-blur-md z-10">
                    Stock
                  </td>
                  {localStores.map(store => {
                    const storeProd = benchmarkProduct ? products.find(p => p.storeId === store.id && p.categoryId === benchmarkProduct.categoryId) : undefined;
                    if (!storeProd) {
                      return <td key={store.id} className="p-4 text-[#5C6355]">—</td>;
                    }
                    return (
                      <td key={store.id} className="p-4">
                        <span className={`font-semibold px-2.5 py-0.5 rounded-lg text-[11px] tabular-nums ${
                          storeProd.stockState === 'in_stock'
                            ? 'bg-[#31372B]/[0.06] text-[#31372B]'
                            : 'bg-amber-500/12 text-amber-900'
                        }`}>
                          {storeProd.stockState === 'in_stock' ? `In Stock (${storeProd.quantityAvailable})` : 'Low Stock'}
                        </span>
                      </td>
                    );
                  })}
                </tr>

                {/* Row: Delivery Fee */}
                <tr className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/55 transition-colors">
                  <td className="p-4 font-bold text-[#31372B] sticky left-0 bg-[#FAF7EE]/85 backdrop-blur-md z-10">
                    Delivery Fee
                  </td>
                  {localStores.map(store => {
                    const deliversHere = isStoreEligibleForAddress(store, location.postalCode);
                    const fee = calculateStoreDeliveryFee(store, 100, location.postalCode);
                    return (
                      <td key={store.id} className="p-4">
                        {deliversHere ? (
                          <div className="space-y-1">
                            {fee === 0 ? (
                              <span className="font-mono font-bold text-emerald-800 text-xs">Free Delivery</span>
                            ) : (
                              <PriceDisplay
                                amount={fee}
                                currency={store.nativeCurrency}
                                size="xs"
                                layout="stacked"
                              />
                            )}
                            <div className="text-[10px] text-[#5C6355] flex items-center gap-1">
                              <span>Min:</span>
                              <PriceDisplay
                                amount={store.location.deliveryFeeRules.minOrder}
                                currency={store.nativeCurrency}
                                size="xs"
                                layout="inline"
                                showOriginalAlways={false}
                              />
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span className="text-[#5C6355] font-semibold">Pickup only</span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Row: Optional Substitutes Guardrail */}
                <tr className="odd:bg-[#FAF7EE]/25 bg-[#FAF7EE]/40">
                  <td className="p-4 font-bold text-[#31372B] sticky left-0 bg-[#FAF7EE]/85 backdrop-blur-md z-10">
                    Alternative
                  </td>
                  {localStores.map(store => {
                    const alternative = benchmarkProduct ? products.find(p => p.storeId === store.id && p.id !== benchmarkProduct.id && p.categoryId === benchmarkProduct.categoryId) : undefined;
                    if (!alternative) {
                      return (
                        <td key={store.id} className="p-4 text-[#5C6355] text-[11px]">
                          None needed
                        </td>
                      );
                    }
                    const isAccepted = acceptedSubstituteStoreId === store.id;

                    return (
                      <td key={store.id} className="p-4 space-y-2">
                        <div className="p-3 glass-surface rounded-xl text-[11px]">
                          <span className="font-bold text-[#31372B] block">{alternative.title}</span>
                          <div className="mt-1">
                            <PriceDisplay
                              amount={alternative.basePrice}
                              currency={alternative.currency}
                              size="xs"
                              layout="stacked"
                            />
                          </div>
                          <div className="pt-2.5">
                            <button
                              onClick={() => {
                                addToBasket(alternative, 1);
                                setAcceptedSubstituteStoreId(store.id);
                              }}
                              className={`w-full min-h-[36px] py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                                isAccepted
                                  ? 'findora-btn-obsidian'
                                  : 'glass-btn-secondary text-[#31372B]'
                              }`}
                            >
                              {isAccepted ? <Check className="w-3 h-3" /> : null}
                              <span>{isAccepted ? 'Added' : 'Add Alternative'}</span>
                            </button>
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Action Row */}
                <tr className="odd:bg-[#FAF7EE]/25">
                  <td className="p-4 font-bold text-[#31372B] sticky left-0 bg-[#FAF7EE]/85 backdrop-blur-md z-10">
                    Action
                  </td>
                  {localStores.map(store => {
                    const storeProd = benchmarkProduct ? products.find(p => p.storeId === store.id && p.categoryId === benchmarkProduct.categoryId) : undefined;
                    return (
                      <td key={store.id} className="p-4">
                        {storeProd ? (
                          <button
                            onClick={() => {
                              addToBasket(storeProd, 1);
                              setActiveView('basket');
                            }}
                            className="w-full min-h-[40px] py-2 px-3 findora-btn-coral rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Select Store</span>
                          </button>
                        ) : (
                          <button
                            disabled
                            className="w-full min-h-[40px] py-2 bg-[#31372B]/[0.05] text-[#5C6355] rounded-xl text-xs font-medium cursor-not-allowed whitespace-nowrap"
                          >
                            Unavailable
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
