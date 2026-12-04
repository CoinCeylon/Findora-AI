import React from 'react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { 
  ShoppingBag, 
  Trash2, 
  Plus, 
  Minus, 
  ArrowRight, 
  Store as StoreIcon, 
  ArrowLeft, 
  Truck, 
  ShieldCheck, 
  MapPin, 
  AlertCircle, 
  Check, 
  HelpCircle
} from 'lucide-react';
import { PriceDisplay } from './PriceDisplay';

export const CartPageView: React.FC = () => {
  const { 
    basket, 
    updateBasketItemQty, 
    removeFromBasket, 
    clearBasket, 
    stores, 
    getConvertedEstimate, 
    customerPreferences, 
    globalCurrency, 
    location, 
    calculateStoreDeliveryFee, 
    isStoreEligibleForAddress, 
    setActiveView, 
    products,
    setIsLocationModalOpen
  } = useApp();
  const { confirmAction } = useFeedback();

  const totalBasketCount = basket.reduce((acc, item) => acc + item.quantity, 0);

  // Group basket items by store
  const storeGroups = stores.reduce((acc, store) => {
    const items = basket.filter(i => i.storeId === store.id);
    if (items.length > 0) {
      const subtotal = items.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0);
      const deliveryFee = calculateStoreDeliveryFee(store, subtotal, location.postalCode);
      const serviceFee = 2.50;
      const total = subtotal + deliveryFee + serviceFee;
      const isEligible = isStoreEligibleForAddress(store, location.postalCode);

      // Check if any item in this store is pickup-only
      const hasPickupOnlyItems = items.some(item => {
        const prod = item.product || products.find(p => p.id === item.productId);
        return prod 
          ? (prod.deliveryAvailable === false || prod.deliveryEligible === false)
          : (item.productSnapshot?.deliveryAvailable === false || item.productSnapshot?.deliveryEligible === false);
      });

      acc.push({
        store,
        items,
        subtotal,
        deliveryFee,
        serviceFee,
        total,
        isEligible,
        hasPickupOnlyItems
      });
    }
    return acc;
  }, [] as any[]);

  const grandItemsSubtotal = storeGroups.reduce((sum, g) => sum + g.subtotal, 0);
  const grandDeliveryFees = storeGroups.reduce((sum, g) => sum + g.deliveryFee, 0);
  const grandServiceFees = storeGroups.reduce((sum, g) => sum + g.serviceFee, 0);
  const grandTotal = grandItemsSubtotal + grandDeliveryFees + grandServiceFees;

  const primaryCurrency = storeGroups[0]?.store?.nativeCurrency || location.currency || 'GBP';
  const anyPickupOnly = storeGroups.some(g => !g.isEligible || g.hasPickupOnlyItems);

  const handleProceedToCheckout = () => {
    setActiveView('checkout');
  };

  const handleContinueShopping = () => {
    setActiveView('catalog');
  };

  const handleConfirmClear = () => {
    void confirmAction({
      title: 'Clear shopping cart?',
      itemName: `${totalBasketCount} ${totalBasketCount === 1 ? 'item' : 'items'} across ${storeGroups.length || 1} store${storeGroups.length === 1 ? '' : 's'}`,
      description: 'This removes all items currently saved in your shopping cart.',
      confirmLabel: 'Clear Cart',
      cancelLabel: 'Keep Items',
      tone: 'danger',
      successTitle: 'Cart Cleared',
      successMessage: 'All items were removed from your shopping cart.',
      onConfirm: async () => {
        clearBasket();
      }
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 text-[#31372B]">
      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 findora-glass rounded-2xl">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleContinueShopping}
            className="text-xs font-semibold text-[#31372B] hover:text-[#C93B2B] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Continue Shopping</span>
          </button>
          <span className="text-[#31372B]/25 hidden sm:inline" aria-hidden="true">·</span>
          <h1 className="font-editorial text-base sm:text-lg font-bold text-[#31372B] tracking-tight flex items-center gap-2">
            <span>Shopping Cart</span>
            <span className="text-xs font-mono font-medium text-[#5C6355] tabular-nums">
              · {totalBasketCount} {totalBasketCount === 1 ? 'item' : 'items'}
            </span>
          </h1>
        </div>

        {basket.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmClear}
              className="text-xs text-[#5C6355] hover:text-red-700 font-medium cursor-pointer transition-colors flex items-center gap-1.5"
              title="Clear all items from your cart"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Cart</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Cart Content */}
      {basket.length === 0 ? (
        <div className="findora-glass-elevated rounded-3xl p-8 sm:p-16 text-center">
          <div className="w-16 h-16 glass-surface text-[#5C6355] flex items-center justify-center mx-auto rounded-2xl mb-5">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#31372B] tracking-tight">Your Cart is Empty</h2>
          <p className="text-xs sm:text-sm text-[#5C6355] max-w-md mx-auto leading-relaxed mt-2 mb-8">
            Explore local groceries, fresh products, and verified stores nearby.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-md mx-auto">
            <button
              type="button"
              onClick={handleContinueShopping}
              className="findora-btn-coral w-full sm:w-auto min-h-[44px] px-6 py-3 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Explore Marketplace</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('store_comparison')}
              className="glass-btn-secondary w-full sm:w-auto min-h-[44px] px-6 py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <StoreIcon className="w-4 h-4 text-[#F95C4B]" />
              <span>Compare Local Stores</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Stores & Items */}
          <div className="lg:col-span-8 space-y-5">
            {storeGroups.map(({ store, items, subtotal, deliveryFee, serviceFee, total, isEligible, hasPickupOnlyItems }: any) => (
              <div
                key={store.id}
                className="findora-glass rounded-3xl p-4 sm:p-6 space-y-4"
              >
                {/* Store Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 glass-surface rounded-xl flex items-center justify-center text-[#F95C4B]">
                      <StoreIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-editorial text-base font-bold text-[#31372B] tracking-tight">{store.name}</h2>
                      <p className="text-[11px] text-[#5C6355] font-mono">
                        {store.location.city} · Settles in {store.nativeCurrency}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs font-medium flex items-center gap-1.5">
                    {isEligible && !hasPickupOnlyItems ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C93B2B]">
                        <Truck className="w-3.5 h-3.5" />
                        <span>Delivers to {location.postalCode}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                        <StoreIcon className="w-3.5 h-3.5" />
                        <span>In-Store Pickup Only</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Pickup notice if outside delivery zone or pickup product */}
                {(!isEligible || hasPickupOnlyItems) && (
                  <div className="p-3.5 bg-amber-500/12 backdrop-blur-md shadow-[0_8px_24px_-10px_rgba(245,158,11,0.22)] rounded-2xl text-xs text-amber-950 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Pickup Required: </span>
                      {!isEligible
                        ? `This merchant does not deliver to postal code ${location.postalCode}. Items can be picked up in store.`
                        : 'One or more items from this merchant are available for in-store pickup only.'}
                    </div>
                  </div>
                )}

                {/* Products in this store */}
                <div className="space-y-2.5">
                  {items.map((item: any) => {
                    const prod = item.product || products.find((p: any) => p.id === item.productId);
                    const isPickupOnly = prod
                      ? (prod.deliveryAvailable === false || prod.deliveryEligible === false)
                      : (item.productSnapshot?.deliveryAvailable === false || item.productSnapshot?.deliveryEligible === false);

                    const unitSpec = item.productSnapshot?.unitSpec || prod?.unitSpec;
                    const brand = item.productSnapshot?.brand || prod?.brand;
                    const title = item.productSnapshot?.title || prod?.title || 'Product Item';
                    const image = item.productSnapshot?.image || prod?.image;

                    return (
                      <div
                        key={item.productId}
                        className="p-3 rounded-2xl bg-[#FAF7EE]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-16 h-16 glass-surface rounded-xl shrink-0 overflow-hidden flex items-center justify-center">
                            {image ? (
                              <img
                                src={image}
                                alt={title}
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <ShoppingBag className="w-6 h-6 text-[#5C6355]/50" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            {brand && (
                              <span className="text-[11px] font-semibold text-[#5C6355] block truncate">
                                {brand}
                              </span>
                            )}
                            <h3 className="text-xs sm:text-sm font-bold text-[#31372B] truncate" title={title}>
                              {title}
                            </h3>

                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-xs text-[#5C6355]">
                              {unitSpec && <span>{unitSpec}</span>}
                              {unitSpec && <span aria-hidden="true">·</span>}
                              {isPickupOnly && (
                                <>
                                  <span className="text-amber-800 font-medium inline-flex items-center gap-1">
                                    <StoreIcon className="w-3 h-3" />
                                    <span>Pickup only</span>
                                  </span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <PriceDisplay
                                amount={item.unitPrice}
                                currency={item.currency}
                                size="xs"
                                layout="inline"
                              />
                              <span>each</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0 pl-19 sm:pl-0">
                          <div className="flex items-center glass-surface rounded-xl overflow-hidden">
                            <button
                              type="button"
                              onClick={() => updateBasketItemQty(item.productId, item.quantity - 1)}
                              className="w-8 h-8 flex items-center justify-center text-[#31372B] hover:bg-[#31372B]/5 transition-colors cursor-pointer"
                              aria-label={`Decrease quantity of ${title}`}
                              title="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-9 text-center text-xs font-mono font-bold tabular-nums text-[#31372B] bg-[#FAF7EE]/85 h-8 flex items-center justify-center">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateBasketItemQty(item.productId, item.quantity + 1)}
                              className="w-8 h-8 flex items-center justify-center text-[#31372B] hover:bg-[#31372B]/5 transition-colors cursor-pointer"
                              aria-label={`Increase quantity of ${title}`}
                              title="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="text-right min-w-[80px] tabular-nums">
                            <PriceDisplay
                              amount={item.unitPrice * item.quantity}
                              currency={item.currency}
                              size="sm"
                              layout="stacked"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFromBasket(item.productId)}
                            className="p-2 text-[#5C6355] hover:text-red-600 hover:bg-red-50/80 rounded-xl transition-colors cursor-pointer"
                            aria-label={`Remove ${title} from cart`}
                            title="Remove from cart"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Store Subtotal Breakdown */}
                <div className="glass-surface p-4 rounded-2xl text-xs space-y-1.5 text-[#5C6355] mt-2 tabular-nums">
                  <div className="flex justify-between items-center">
                    <span>Store Items Subtotal ({items.reduce((s: number, i: any) => s + i.quantity, 0)} items)</span>
                    <PriceDisplay amount={subtotal} currency={store.nativeCurrency} size="xs" layout="inline" />
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Packaging &amp; Handling</span>
                    <PriceDisplay amount={serviceFee} currency={store.nativeCurrency} size="xs" layout="inline" />
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Store Delivery ({location.postalCode})</span>
                    {deliveryFee === 0 ? (
                      <span className="font-mono text-emerald-700 font-semibold">Free</span>
                    ) : (
                      <PriceDisplay amount={deliveryFee} currency={store.nativeCurrency} size="xs" layout="inline" />
                    )}
                  </div>
                  <div className="flex justify-between items-center pt-2 font-bold text-[#31372B]">
                    <span>Store Total</span>
                    <PriceDisplay amount={total} currency={store.nativeCurrency} size="sm" layout="stacked" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Right Column: Order Summary */}
          <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <div className="findora-glass-elevated rounded-3xl p-5 space-y-4">
              <h2 className="font-editorial text-base font-bold text-[#31372B] tracking-tight pb-1">
                Order Summary
              </h2>

              <div className="p-3 glass-surface rounded-2xl text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-[#F95C4B] shrink-0" />
                  <div className="truncate">
                    <div className="font-semibold text-[#31372B] truncate">
                      {location.formattedAddress || `${location.city}, ${location.postalCode}` || 'Selected Location'}
                    </div>
                    <div className="text-[11px] text-[#5C6355] font-mono">
                      {location.postalCode} · {location.city}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(true)}
                  className="glass-btn-secondary px-2.5 py-1 text-[11px] font-semibold cursor-pointer shrink-0"
                >
                  Change
                </button>
              </div>

              <div className="space-y-2 text-xs text-[#5C6355] tabular-nums">
                <div className="flex justify-between items-center">
                  <span>Items Subtotal ({totalBasketCount} items)</span>
                  <PriceDisplay amount={grandItemsSubtotal} currency={primaryCurrency} size="xs" layout="inline" />
                </div>
                <div className="flex justify-between items-center">
                  <span>Estimated Delivery</span>
                  {grandDeliveryFees === 0 ? (
                    <span className="font-mono text-emerald-700 font-semibold">Free</span>
                  ) : (
                    <PriceDisplay amount={grandDeliveryFees} currency={primaryCurrency} size="xs" layout="inline" />
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span>Packaging &amp; Service</span>
                  <PriceDisplay amount={grandServiceFees} currency={primaryCurrency} size="xs" layout="inline" />
                </div>

                <div className="mt-2 p-3.5 rounded-2xl bg-[#FAF7EE]/55 flex justify-between items-baseline">
                  <div>
                    <div className="text-sm font-bold text-[#31372B]">Estimated Total</div>
                    <div className="text-[10px] text-[#5C6355] font-mono">
                      Settles in {primaryCurrency}
                    </div>
                  </div>
                  <div className="text-right">
                    <PriceDisplay
                      amount={grandTotal}
                      currency={primaryCurrency}
                      size="lg"
                      layout="detailed"
                    />
                  </div>
                </div>
              </div>

              {anyPickupOnly && (
                <div className="p-3 bg-amber-500/12 backdrop-blur-md shadow-[0_8px_24px_-10px_rgba(245,158,11,0.2)] rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Pickup-only items will be marked for store collection at checkout.
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={handleProceedToCheckout}
                className="findora-btn-coral w-full min-h-[46px] py-3.5 px-4 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="pt-2 space-y-2 text-[11px] text-[#5C6355]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F95C4B] shrink-0" />
                  <span>Verified merchant checkout</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#F95C4B] shrink-0" />
                  <span>Currency display in {globalCurrency.displayCurrency}</span>
                </div>
              </div>
            </div>

            <div className="p-4 glass-surface rounded-2xl text-xs text-[#5C6355] flex items-start gap-2.5">
              <HelpCircle className="w-4 h-4 text-[#5C6355] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[#31372B]">Need changes? </span>
                <span>Adjust quantities or update your delivery address before payment.</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
