import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  ArrowLeft, 
  ShieldCheck, 
  Lock, 
  MapPin, 
  Truck, 
  Store,
  AlertCircle,
  Coins,
  RefreshCw,
  Info,
  CreditCard,
  Smartphone,
  Building2
} from 'lucide-react';
import { PaymentMethod } from '../types';
import { PriceDisplay } from './PriceDisplay';
import { GoogleMapPinPicker } from './RealGoogleMapPinPicker';

export const CheckoutView: React.FC = () => {
  const { 
    basket, 
    stores, 
    location, 
    formatPrice, 
    getConvertedEstimate, 
    formatDisplayPrice,
    customerPreferences, 
    globalCurrency,
    exchangeData,
    setIsCurrencyModalOpen,
    calculateStoreDeliveryFee, 
    isStoreEligibleForAddress,
    createOrder,
    setActiveView,
    currentUser,
    products,
    setLocation
  } = useApp();

  // Pick first store in basket as active checkout context (Section 6: Single or split retailer flow)
  const firstItem = basket[0];
  const activeStore = stores.find(s => s.id === firstItem?.storeId);

  const [fulfilmentType, setFulfilmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [customerName, setCustomerName] = useState(currentUser?.name || '');
  const [customerEmail, setCustomerEmail] = useState(currentUser?.email || '');
  const [customerPhone, setCustomerPhone] = useState(currentUser?.phone || '');
  const [streetAddress, setStreetAddress] = useState(customerPreferences?.savedAddresses?.[0]?.street || '');
  const [city, setCity] = useState(customerPreferences?.savedAddresses?.[0]?.city || location.city);
  const [postalCode, setPostalCode] = useState(customerPreferences?.savedAddresses?.[0]?.postalCode || location.postalCode);
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [deliveryWindow, setDeliveryWindow] = useState('Earliest Available Window');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCheckoutMapOpen, setIsCheckoutMapOpen] = useState(false);
  const [deliveryLat, setDeliveryLat] = useState<number | undefined>(location.latitude);
  const [deliveryLng, setDeliveryLng] = useState<number | undefined>(location.longitude);
  const [deliveryPlaceId, setDeliveryPlaceId] = useState<string | undefined>(location.placeId);

  if (!activeStore || basket.length === 0) {
    return (
      <div className="findora-glass-elevated rounded-3xl p-12 text-center max-w-xl mx-auto space-y-4 text-[#31372B]">
        <h2 className="font-editorial text-xl font-bold text-[#31372B]">No active merchant checkout session</h2>
        <p className="text-xs text-[#5C6355]">Please add items from a local merchant to start checkout.</p>
        <button
          onClick={() => setActiveView('catalog')}
          className="findora-btn-coral px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
        >
          Return to Catalog
        </button>
      </div>
    );
  }

  const storeItems = basket.filter(i => i.storeId === activeStore.id);
  const itemSubtotal = storeItems.reduce((acc, i) => acc + (i.unitPrice * i.quantity), 0);
  const isEligible = isStoreEligibleForAddress(activeStore, postalCode);

  // Check product-level delivery settings for each item in the cart
  const ineligibleDeliveryItems = storeItems.filter(item => {
    const prod = item.product || products.find(p => p.id === item.productId);
    const allows = prod 
      ? (prod.deliveryAvailable !== false && prod.deliveryEligible !== false) 
      : (item.productSnapshot?.deliveryAvailable !== false && item.productSnapshot?.deliveryEligible !== false);
    return !allows;
  });
  const hasPickupOnlyItems = ineligibleDeliveryItems.length > 0;

  const deliveryFee = fulfilmentType === 'delivery' 
    ? calculateStoreDeliveryFee(activeStore, itemSubtotal, postalCode) 
    : 0;
  const serviceFee = 2.50;
  const totalAmount = itemSubtotal + deliveryFee + serviceFee;
  const convertedTotal = getConvertedEstimate(totalAmount, activeStore.nativeCurrency, customerPreferences.displayCurrency);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fulfilmentType === 'delivery') {
      if (hasPickupOnlyItems) {
        const names = ineligibleDeliveryItems.map(i => `"${i.productSnapshot?.title || 'Product'}"`).join(', ');
        setErrorMessage(`Delivery cannot be completed: The following item(s) are pickup only: ${names}. Please switch your fulfilment method to In-Store Pickup or remove these items to proceed.`);
        return;
      }
      if (!isEligible) {
        setErrorMessage(`Delivery address postal code '${postalCode}' is outside ${activeStore.name}'s verified delivery zone.`);
        return;
      }
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      // Create local store order
      await createOrder({
        storeId: activeStore.id,
        items: storeItems,
        fulfilmentType,
        deliveryWindow,
        paymentMethod,
        recipient: {
          name: customerName,
          email: customerEmail,
          phone: customerPhone,
          addressLine: streetAddress,
          city,
          postalCode,
          country: location.country,
          instructions: deliveryInstructions,
          latitude: deliveryLat,
          longitude: deliveryLng,
          formattedAddress: streetAddress,
          placeId: deliveryPlaceId
        }
      });

      setIsProcessing(false);
      setActiveView('order_tracking');
    } catch (err: any) {
      setIsProcessing(false);
      setErrorMessage(err.message || 'Payment provider callback rejected transaction.');
    }
  };

  return (
    <div className="max-w-5xl xl:max-w-6xl mx-auto space-y-4 sm:space-y-5 text-[#31372B]">
      {/* Back button & Title */}
      <div className="flex items-center justify-between p-3.5 sm:px-5 findora-glass rounded-2xl">
        <button
          onClick={() => setActiveView('basket')}
          className="text-xs font-semibold text-[#31372B] hover:text-[#C93B2B] flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Cart</span>
        </button>

        <div className="flex items-center gap-1.5 text-xs text-[#5C6355] font-medium">
          <Lock className="w-3.5 h-3.5 text-[#F95C4B]" />
          <span>Secure Checkout</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Form Column */}
        <form onSubmit={handleSubmitOrder} className="lg:col-span-7 space-y-4 sm:space-y-6">
          {/* Step 1: Fulfilment Method & Address */}
          <div className="findora-glass rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-[#31372B] text-[#FAF7EE] text-xs font-bold flex items-center justify-center font-mono tabular-nums">
                  1
                </span>
                <h2 className="font-editorial text-base font-bold text-[#31372B]">Fulfilment Method &amp; Address</h2>
              </div>
              <span className="text-xs font-medium text-[#5C6355]">{activeStore.name}</span>
            </div>

            {/* Toggle Delivery vs Pickup */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 glass-surface rounded-2xl text-xs">
              <button
                type="button"
                onClick={() => setFulfilmentType('delivery')}
                className={`py-2.5 px-3 rounded-xl font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-center min-h-[44px] ${
                  fulfilmentType === 'delivery'
                    ? 'findora-btn-obsidian text-[#FAF7EE]'
                    : 'text-[#5C6355] hover:text-[#31372B]'
                }`}
              >
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span className="break-words leading-tight">
                  Local Delivery ({formatPrice(deliveryFee, activeStore.nativeCurrency)}
                  {globalCurrency.displayCurrency !== activeStore.nativeCurrency
                    ? ` · ~${formatDisplayPrice(deliveryFee, activeStore.nativeCurrency).formatted}`
                    : ''})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setFulfilmentType('pickup')}
                className={`py-2.5 px-3 rounded-xl font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-center min-h-[44px] ${
                  fulfilmentType === 'pickup'
                    ? 'findora-btn-obsidian text-[#FAF7EE]'
                    : 'text-[#5C6355] hover:text-[#31372B]'
                }`}
              >
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span>In-Store Pickup (Free)</span>
              </button>
            </div>

            {/* Pickup-Only Item Guardrail */}
            {fulfilmentType === 'delivery' && hasPickupOnlyItems && (
              <div className="p-3.5 bg-amber-500/12 backdrop-blur-md shadow-[0_8px_24px_-10px_rgba(245,158,11,0.22)] rounded-2xl text-xs text-amber-950 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-bold">Pickup-Only Item in Cart</strong>
                    <span>
                      The following item(s) are designated as <strong>Pickup only</strong> by {activeStore.name}:
                    </span>
                    <ul className="list-disc pl-5 mt-1 font-semibold space-y-0.5">
                      {ineligibleDeliveryItems.map(item => (
                        <li key={item.productId}>{item.productSnapshot?.title || 'Product Item'}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="pt-2.5 bg-amber-500/8 -mx-1 px-2.5 py-2 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-[11px] text-amber-900">Switch to in-store collection to proceed:</span>
                  <button
                    type="button"
                    onClick={() => setFulfilmentType('pickup')}
                    className="findora-btn-coral px-3 py-1.5 rounded-xl font-semibold text-xs cursor-pointer shrink-0"
                  >
                    Switch to In-Store Pickup
                  </button>
                </div>
              </div>
            )}

            {/* Service Boundary Guardrail Notice */}
            {fulfilmentType === 'delivery' && !isEligible && (
              <div className="p-3.5 bg-amber-500/12 backdrop-blur-md shadow-[0_8px_24px_-10px_rgba(245,158,11,0.22)] rounded-2xl text-xs text-amber-950 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold">Address Outside Delivery Boundary</strong>
                  <span>{activeStore.name} does not serve postal prefix &ldquo;{postalCode}&rdquo;. Enter an address in their zone ({activeStore.location.serviceArea.postalPrefixes?.join(', ')}) or choose In-Store Pickup.</span>
                </div>
              </div>
            )}

            {/* Contact details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Customer Full Name</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                  className="glass-input w-full px-3.5 py-2.5 text-[#31372B]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Contact Email</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                  className="glass-input w-full px-3.5 py-2.5 text-[#31372B]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Contact Phone</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  required
                  className="glass-input w-full px-3.5 py-2.5 text-[#31372B]"
                />
              </div>
            </div>

            {fulfilmentType === 'delivery' ? (
              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-[#31372B]">Street Address</label>
                    <button
                      type="button"
                      onClick={() => setIsCheckoutMapOpen(true)}
                      className="text-xs text-[#C93B2B] hover:text-[#F95C4B] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Pin on Map</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    required
                    placeholder="Street, building, or landmark"
                    className="glass-input w-full px-3.5 py-2.5 text-[#31372B]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">City</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      required
                      className="glass-input w-full px-3.5 py-2.5 text-[#31372B]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Postal Code</label>
                    <input
                      type="text"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      required
                      className="glass-input w-full px-3.5 py-2.5 text-[#31372B] font-mono uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Delivery Instructions (Optional)</label>
                  <textarea
                    rows={2}
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    className="glass-input w-full px-3.5 py-2.5 text-[#31372B]"
                  />
                </div>
              </div>
            ) : (
              <div className="p-3.5 glass-surface rounded-2xl text-xs text-[#5C6355] space-y-1">
                <span className="font-bold text-[#31372B] block">Pickup Location</span>
                <p>{activeStore.location.physicalAddress}, {activeStore.location.city} ({activeStore.location.postalCode})</p>
                <p className="text-[#31372B] font-medium">Hours: {activeStore.location.openingHours}</p>
              </div>
            )}
          </div>

          {/* Step 2: Delivery / Pickup Window */}
          <div className="findora-glass rounded-3xl p-4 sm:p-6 space-y-3">
            <div className="flex items-center gap-2.5 pb-1">
              <span className="w-6 h-6 rounded-lg bg-[#31372B] text-[#FAF7EE] text-xs font-bold flex items-center justify-center font-mono tabular-nums">
                2
              </span>
              <h2 className="font-editorial text-base font-bold text-[#31372B]">Fulfilment Window</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {['Tomorrow, 14:00 - 18:00', 'Tomorrow, 09:00 - 13:00', 'Friday, 10:00 - 14:00', 'Saturday Scheduled Delivery'].map((slot) => (
                <button
                  type="button"
                  key={slot}
                  onClick={() => setDeliveryWindow(slot)}
                  className={`p-3.5 rounded-2xl text-left transition-all cursor-pointer min-h-[50px] ${
                    deliveryWindow === slot
                      ? 'findora-btn-obsidian text-[#FAF7EE] font-semibold'
                      : 'glass-card glass-card-hover text-[#31372B]'
                  }`}
                >
                  <div className={`font-semibold ${deliveryWindow === slot ? 'text-[#FAF7EE]' : 'text-[#31372B]'}`}>{slot}</div>
                  <div className={`text-[11px] ${deliveryWindow === slot ? 'text-[#FAF7EE]/75' : 'text-[#5C6355]'}`}>Standard routing</div>
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Payment Method */}
          <div className="findora-glass rounded-3xl p-4 sm:p-6 space-y-3">
            <div className="flex items-center gap-2.5 pb-1">
              <span className="w-6 h-6 rounded-lg bg-[#31372B] text-[#FAF7EE] text-xs font-bold flex items-center justify-center font-mono tabular-nums">
                3
              </span>
              <h2 className="font-editorial text-base font-bold text-[#31372B]">Payment Method</h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {[
                { id: 'card', label: 'Credit / Debit', icon: CreditCard },
                { id: 'apple_pay', label: 'Apple Pay', icon: Smartphone },
                { id: 'cash_on_delivery', label: 'Cash on Delivery', icon: Coins },
                { id: 'bank_transfer', label: 'Direct Bank', icon: Building2 }
              ].map((m) => {
                const MethodIcon = m.icon;
                const isSelected = paymentMethod === m.id;
                return (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => setPaymentMethod(m.id as any)}
                    className={`p-3 rounded-2xl text-center transition-all cursor-pointer min-h-[56px] flex flex-col items-center justify-center gap-1.5 ${
                      isSelected
                        ? 'findora-btn-obsidian text-[#FAF7EE] font-semibold'
                        : 'glass-card glass-card-hover text-[#31372B]'
                    }`}
                  >
                    <MethodIcon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#F95C4B]' : 'text-[#5C6355]'}`} />
                    <span className={`font-semibold block text-xs leading-tight ${isSelected ? 'text-[#FAF7EE]' : 'text-[#31372B]'}`}>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMessage && (
            <div className="p-3.5 bg-red-500/10 backdrop-blur-md shadow-[0_8px_24px_-10px_rgba(239,68,68,0.22)] rounded-2xl text-xs text-red-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Authorize & Pay Submit Button */}
          <button
            type="submit"
            disabled={isProcessing || (fulfilmentType === 'delivery' && (hasPickupOnlyItems || !isEligible))}
            className="findora-btn-coral w-full py-3.5 sm:py-4 rounded-2xl text-sm font-bold flex flex-col items-center justify-center gap-0.5 disabled:opacity-50 cursor-pointer min-h-[52px]"
          >
            {isProcessing ? (
              <span>Confirming Payment...</span>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#FAF7EE]" />
                  <span>Authorize &amp; Pay {formatPrice(totalAmount, activeStore.nativeCurrency)}</span>
                </div>
                {globalCurrency.displayCurrency !== activeStore.nativeCurrency && (
                  <span className="text-[11px] font-normal text-[#FAF7EE]/90 font-mono">
                    (Approx. {formatDisplayPrice(totalAmount, activeStore.nativeCurrency).formatted} in {globalCurrency.displayCurrency})
                  </span>
                )}
              </>
            )}
          </button>
        </form>

        {/* Right Sticky Order Summary */}
        <div className="lg:col-span-5 findora-glass-elevated rounded-3xl p-4 sm:p-6 space-y-5 sticky top-24">
          <div className="flex items-center justify-between pb-1">
            <div>
              <h3 className="text-xs font-bold text-[#31372B] uppercase tracking-wider font-mono">
                Order Summary ({storeItems.length})
              </h3>
              <p className="text-[11px] text-[#5C6355]">{activeStore.name}</p>
            </div>
            <button
              type="button"
              onClick={() => setIsCurrencyModalOpen(true)}
              className="glass-btn-secondary px-2.5 py-1 text-[11px] font-mono font-semibold flex items-center gap-1 cursor-pointer"
              title="Change Currency Settings"
            >
              <Coins className="w-3 h-3 text-[#F95C4B]" />
              <span>{globalCurrency.displayCurrency}</span>
            </button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
            {storeItems.map(item => {
              const isItemPickupOnly = ineligibleDeliveryItems.some(i => i.productId === item.productId);
              return (
                <div key={item.productId} className="p-2.5 rounded-xl bg-[#FAF7EE]/45 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-[#31372B] truncate">{item.productSnapshot?.title || 'Product Item'}</span>
                      {isItemPickupOnly && (
                        <span className="text-[10px] font-medium text-amber-800">· Pickup only</span>
                      )}
                    </div>
                    <span className="text-[#5C6355] text-[11px] font-mono tabular-nums">Qty: {item.quantity}</span>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <PriceDisplay
                      amount={item.unitPrice * item.quantity}
                      currency={item.currency}
                      size="xs"
                      layout="stacked"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 space-y-2 text-xs text-[#5C6355] tabular-nums">
            <div className="flex justify-between items-center">
              <span>Item Subtotal</span>
              <PriceDisplay amount={itemSubtotal} currency={activeStore.nativeCurrency} size="xs" layout="inline" />
            </div>
            <div className="flex justify-between items-center">
              <span>Packaging &amp; Service Fee</span>
              <PriceDisplay amount={serviceFee} currency={activeStore.nativeCurrency} size="xs" layout="inline" />
            </div>
            <div className="flex justify-between items-center">
              <span>Delivery Fee</span>
              {deliveryFee === 0 ? (
                <span className="font-mono text-emerald-700 font-semibold">Free</span>
              ) : (
                <PriceDisplay amount={deliveryFee} currency={activeStore.nativeCurrency} size="xs" layout="inline" />
              )}
            </div>

            <div className="mt-2 p-3.5 rounded-2xl bg-[#FAF7EE]/55">
              <div className="text-xs font-semibold text-[#5C6355] mb-1">Total Payable</div>
              <PriceDisplay
                amount={totalAmount}
                currency={activeStore.nativeCurrency}
                size="xl"
                layout="detailed"
                storeName={activeStore.name}
              />
            </div>
          </div>

          <div className="p-3.5 glass-surface rounded-2xl text-[11px] text-[#5C6355] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#31372B]">
              <ShieldCheck className="w-4 h-4 text-[#F95C4B]" />
              <span>Currency Settlement</span>
            </div>
            <p className="leading-relaxed">
              Payment settles in <strong>{activeStore.nativeCurrency}</strong> ({activeStore.name}).
              {globalCurrency.displayCurrency !== activeStore.nativeCurrency && (
                <> Estimates in <strong>{globalCurrency.displayCurrency}</strong> use live rates.</>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Doorstep Delivery Map Picker Modal */}
      {isCheckoutMapOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in">
          <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full p-4 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto">
            <GoogleMapPinPicker
              initialLat={location.latitude}
              initialLng={location.longitude}
              initialAddress={streetAddress || location.formattedAddress || `${city}, Sri Lanka`}
              title="Pin Doorstep Delivery Address"
              subtitle="Search for an address or landmark, drop a pin, and drag to refine."
              confirmButtonText="Confirm Delivery Address"
              onConfirm={(coords) => {
                const lat = coords.latitude ?? coords.lat;
                const lng = coords.longitude ?? coords.lng;
                setDeliveryLat(lat);
                setDeliveryLng(lng);
                if (coords.placeId) setDeliveryPlaceId(coords.placeId);
                if (coords.formattedAddress) setStreetAddress(coords.formattedAddress);
                if (coords.city) setCity(coords.city);
                if (coords.postalCode) setPostalCode(coords.postalCode);
                setLocation({
                  ...location,
                  latitude: lat,
                  longitude: lng,
                  formattedAddress: coords.formattedAddress || streetAddress,
                  placeId: coords.placeId || deliveryPlaceId,
                  city: coords.city || city,
                  postalCode: coords.postalCode || postalCode,
                  hasPinLocation: true
                });
                setIsCheckoutMapOpen(false);
              }}
              onCancel={() => setIsCheckoutMapOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
