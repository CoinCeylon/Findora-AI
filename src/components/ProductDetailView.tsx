import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ShoppingBag,
  Truck,
  Store as StoreIcon,
  Flag,
  AlertTriangle,
  Bookmark,
  Coins,
  MapPin,
  CheckCircle2,
  PackageCheck,
  Loader2,
  X,
  Star,
  ArrowRight
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductService } from '../services/productService';
import { DataIssueReport, Product, ReviewSummary } from '../types';
import { ProductImage } from './ProductImage';
import { PriceDisplay } from './PriceDisplay';
import { ListingReviewsSection, StarRatingRow } from './ListingReviewsSection';
import { formatDistance } from '../utils/geoUtils';

export const ProductDetailView: React.FC = () => {
  const {
    selectedDetailProductId,
    detailReturnView,
    goBackFromDetail,
    products,
    isProductsLoading,
    stores,
    globalCurrency,
    setIsCurrencyModalOpen,
    location,
    addToBasket,
    submitDataIssue,
    toggleSaveProduct,
    isProductSaved,
    setActiveView,
    currentUser,
    getStoreDistance,
    isStoreServingCustomer,
    isStoreEligibleForAddress
  } = useApp();

  const contextProduct = products.find((p) => p.id === selectedDetailProductId) || null;
  const [fetchedProduct, setFetchedProduct] = useState<Product | null>(null);
  const [isFetchingSingle, setIsFetchingSingle] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'description' | 'specs' | 'provenance' | 'allergens'>('description');
  const [addedToCartNotice, setAddedToCartNotice] = useState(false);
  const [authAlert, setAuthAlert] = useState<string | null>(null);

  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportType, setReportType] = useState<DataIssueReport['issueType']>('incorrect_price');
  const [reportNotes, setReportNotes] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const product = contextProduct || fetchedProduct;

  const [liveSummary, setLiveSummary] = useState<ReviewSummary | null>(null);

  // Reset UI state when navigating between products
  useEffect(() => {
    setActiveImageIdx(0);
    setQuantity(1);
    setAddedToCartNotice(false);
    setAuthAlert(null);
    setFetchedProduct(null);
    setFetchError(null);
    setLiveSummary(null);
  }, [selectedDetailProductId]);

  // Direct fetch fallback for deep links (#product/<id>) or when catalog hasn't loaded yet
  useEffect(() => {
    if (!selectedDetailProductId) return;
    if (contextProduct) return;

    let cancelled = false;
    setIsFetchingSingle(true);
    setFetchError(null);

    ProductService.fetchProductById(selectedDetailProductId)
      .then((item) => {
        if (!cancelled) {
          setFetchedProduct(item);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setFetchError(err?.message || 'Unable to load product details.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsFetchingSingle(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDetailProductId, contextProduct]);

  const backLabel = detailReturnView === 'profile'
    ? 'Back to Profile'
    : detailReturnView === 'crop_health'
    ? 'Back to Crop Health'
    : detailReturnView === 'orders'
    ? 'Back to Orders'
    : 'Back to Results';

  if (!selectedDetailProductId) {
    return (
      <div className="max-w-5xl mx-auto py-12 px-4 text-center space-y-4">
        <p className="text-sm text-[#5C6355]">No product selected.</p>
        <button
          type="button"
          onClick={goBackFromDetail}
          className="min-h-[40px] px-4 py-2 findora-btn-coral text-xs font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>
      </div>
    );
  }

  if (!product && (isFetchingSingle || isProductsLoading)) {
    return (
      <div className="max-w-6xl mx-auto py-16 px-4 text-center space-y-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#F95C4B] mx-auto" />
        <p className="text-xs font-medium text-[#5C6355]">Loading product details...</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto my-8 findora-glass rounded-2xl p-8 text-center space-y-4">
        <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
        <h1 className="font-editorial text-xl font-bold text-[#31372B]">Product Not Available</h1>
        <p className="text-xs text-[#5C6355] max-w-md mx-auto">
          {fetchError || 'This product could not be found or is no longer published in the catalog.'}
        </p>
        <button
          type="button"
          onClick={goBackFromDetail}
          className="min-h-[40px] px-5 py-2 findora-btn-coral text-xs font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>
      </div>
    );
  }

  const parentStore = stores.find((s) => s.id === product.storeId);
  const storeName = parentStore?.name || product.brand || 'Findora Merchant';
  const deliveryFee = parentStore?.location?.deliveryFeeRules?.baseFee ?? 0;

  const isOutOfStock = product.stockState === 'out_of_stock' || product.quantityAvailable <= 0;
  const isLowStock = !isOutOfStock && (product.stockState === 'low_stock' || product.quantityAvailable <= 3);
  const maxOrderQty = Math.max(1, product.quantityAvailable || 1);

  const productAllowsDelivery = product.deliveryAvailable !== false && product.deliveryEligible !== false;
  const storeServesCustomer = parentStore ? isStoreEligibleForAddress(parentStore, location.postalCode) : true;
  const isDeliveryAvailable = productAllowsDelivery && storeServesCustomer;

  const storeDistance = parentStore ? getStoreDistance(parentStore) : null;
  const categoryLabel = (product.categoryId || product.category || 'general').replace(/_/g, ' ');
  const images = Array.isArray(product.images) ? product.images : [];
  const mainImageSrc = images[activeImageIdx]?.url || images[0]?.url || product.image || null;

  const displayAverageRating = liveSummary ? liveSummary.averageRating : (product.averageRating ?? null);
  const displayReviewCount = liveSummary ? liveSummary.reviewCount : (product.reviewCount ?? 0);

  const attributeEntries = Object.entries(product.attributes || {}).filter(
    ([, val]) => val !== undefined && val !== null && String(val).trim() !== ''
  );

  const handleAddToBasket = () => {
    if (isOutOfStock) return;
    addToBasket(product, quantity);
    setAddedToCartNotice(true);
    setTimeout(() => setAddedToCartNotice(false), 5000);
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitDataIssue({
      productId: product.id,
      productTitle: product.title,
      storeId: product.storeId,
      storeName,
      reporterEmail: currentUser?.email || '',
      issueType: reportType,
      notes: reportNotes
    });
    setReportSubmitted(true);
    setTimeout(() => {
      setReportSubmitted(false);
      setIsReportModalOpen(false);
      setReportNotes('');
    }, 1400);
  };

  const scrollToReviews = () => {
    const el = document.getElementById('reviews-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 text-[#31372B]">
      {/* Top Navigation & Breadcrumb Bar */}
      <div className="findora-glass rounded-2xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={goBackFromDetail}
            className="min-h-[40px] px-3.5 py-2 glass-btn-secondary text-xs font-bold text-[#31372B] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C93B2B]" />
            <span>{backLabel}</span>
          </button>

          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs text-[#5C6355] min-w-0 truncate">
            <span>Marketplace</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#31372B] truncate">{product.title}</span>
          </nav>
        </div>

        <button
          type="button"
          onClick={() => setActiveView('basket')}
          className="min-h-[40px] px-3 text-xs font-semibold text-[#C93B2B] hover:text-[#31372B] hover:underline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>View Cart</span>
        </button>
      </div>

      {/* Main Full-Page 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Gallery, Description & Details */}
        <div className="lg:col-span-7 space-y-6">
          {/* Image Stage */}
          <div className="findora-glass rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="relative aspect-4/3 bg-[#F6F4F1]/65 rounded-2xl overflow-hidden shadow-[0_8px_24px_-12px_rgba(49,55,43,0.12)]">
              <ProductImage
                src={mainImageSrc}
                alt={images[activeImageIdx]?.altText || product.title}
                hasCustomImages={Boolean(product.hasCustomImages || product.provenance === 'store_entered')}
                className="w-full h-full object-cover"
              />

              {images.length > 1 && (
                <div className="absolute bottom-3 right-3 z-10 text-xs font-mono bg-[#22261E]/85 backdrop-blur-sm text-[#FAF7EE] px-2.5 py-1 rounded-lg font-medium tabular-nums">
                  {activeImageIdx + 1} / {images.length}
                </div>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-16 h-16 rounded-xl overflow-hidden shrink-0 transition-all cursor-pointer ${
                      activeImageIdx === idx
                        ? 'shadow-[0_10px_24px_-8px_rgba(249,92,75,0.5),0_0_0_2px_rgba(249,92,75,0.75)] opacity-100'
                        : 'opacity-70 hover:opacity-100 shadow-sm'
                    }`}
                  >
                    <ProductImage
                      src={img.url}
                      alt={img.altText || `Thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="pt-2 text-xs flex flex-wrap items-center justify-between gap-2 text-[#5C6355]">
              <span>Stock reflects live merchant records</span>
              {product.lastUpdatedAt && (
                <span className="font-mono text-xs text-[#31372B] tabular-nums">
                  Updated {new Date(product.lastUpdatedAt).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>

          {/* Product Overview, Specs & Store Policies Tabs */}
          <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#F6F4F1]/45 backdrop-blur-xl text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('description')}
                className={`min-h-[38px] px-3.5 py-2 rounded-xl font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'description'
                    ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                    : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
                }`}
              >
                Description
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('specs')}
                className={`min-h-[38px] px-3.5 py-2 rounded-xl font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'specs'
                    ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                    : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
                }`}
              >
                Specifications
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('provenance')}
                className={`min-h-[38px] px-3.5 py-2 rounded-xl font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'provenance'
                    ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                    : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
                }`}
              >
                Store &amp; Pickup
              </button>
              {(product.categoryId === 'groceries' || Boolean(product.attributes?.allergenDeclaration)) && (
                <button
                  type="button"
                  onClick={() => setActiveTab('allergens')}
                  className={`min-h-[38px] px-3.5 py-2 rounded-xl font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'allergens'
                      ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                      : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
                  }`}
                >
                  Allergens &amp; Safety
                </button>
              )}
            </div>

            {activeTab === 'description' && (
              <div className="space-y-3 text-sm text-[#31372B]/90 leading-relaxed">
                <p className="whitespace-pre-line">
                  {product.description?.trim()
                    ? product.description
                    : `${product.title}${product.unitSpec ? ` (${product.unitSpec})` : ''} supplied by ${storeName}. Listed in ${categoryLabel}.`}
                </p>
                {product.unitSpec && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF7EE]/45 text-xs text-[#5C6355]">
                    Pack / Unit Specification: <strong className="text-[#31372B]">{product.unitSpec}</strong>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'specs' && (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between px-3 py-2.5 rounded-xl bg-[#FAF7EE]/40">
                  <span className="text-[#5C6355]">Category</span>
                  <span className="font-medium text-[#31372B] capitalize">{categoryLabel}</span>
                </div>
                {product.brand && (
                  <div className="flex justify-between px-3 py-2.5 rounded-xl">
                    <span className="text-[#5C6355]">Brand</span>
                    <span className="font-medium text-[#31372B]">{product.brand}</span>
                  </div>
                )}
                {product.sku && (
                  <div className="flex justify-between px-3 py-2.5 rounded-xl bg-[#FAF7EE]/40">
                    <span className="text-[#5C6355]">SKU</span>
                    <span className="font-mono font-medium text-[#31372B]">{product.sku}</span>
                  </div>
                )}
                {product.unitSpec && (
                  <div className="flex justify-between px-3 py-2.5 rounded-xl">
                    <span className="text-[#5C6355]">Unit / Pack Size</span>
                    <span className="font-medium text-[#31372B]">{product.unitSpec}</span>
                  </div>
                )}
                {attributeEntries.length > 0 ? (
                  attributeEntries.map(([k, v]) => (
                    <div key={k} className="flex justify-between px-3 py-2.5 rounded-xl odd:bg-[#FAF7EE]/40">
                      <span className="text-[#5C6355] capitalize">{k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}</span>
                      <span className="font-medium text-[#31372B] text-right">{String(v)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[#5C6355] pt-2">
                    No additional merchant attributes specified.
                  </p>
                )}
              </div>
            )}

            {activeTab === 'provenance' && (
              <div className="text-xs text-[#5C6355] space-y-3">
                <p>
                  Retailer: <strong className="text-[#31372B]">{storeName}</strong>
                </p>
                <p>
                  Opening Hours:{' '}
                  <strong className="text-[#31372B]">
                    {parentStore?.location?.openingHours || 'Standard Business Hours (09:00 - 18:00)'}
                  </strong>
                </p>
                <p>
                  Physical Address:{' '}
                  <strong className="text-[#31372B]">
                    {parentStore?.location?.physicalAddress
                      ? `${parentStore.location.physicalAddress}${parentStore.location.city ? `, ${parentStore.location.city}` : ''}`
                      : (parentStore?.formattedAddress || location.city || 'Verified Findora Merchant')}
                  </strong>
                </p>
                <p>
                  In-Store Pickup:{' '}
                  <strong className="text-[#31372B]">
                    {parentStore?.location?.pickupEnabled !== false ? 'Available' : 'Delivery only'}
                  </strong>
                </p>

                {parentStore && (
                  <div className="p-3.5 rounded-xl bg-[#FAF7EE]/45 space-y-1.5 mt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#31372B] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                        <span>Delivery Coverage &amp; Distance</span>
                      </span>
                      {storeDistance !== null ? (
                        <span className="font-mono font-semibold text-xs text-[#31372B] tabular-nums">
                          {formatDistance(storeDistance)}
                        </span>
                      ) : (
                        <span className="text-[#5C6355] text-xs">Pin location to calculate</span>
                      )}
                    </div>
                    <p className="text-xs text-[#5C6355]">
                      {isStoreServingCustomer(parentStore).explanation}
                    </p>
                    {parentStore.serviceRadiusKm && (
                      <p className="text-xs text-[#5C6355] font-mono tabular-nums">
                        Coverage radius: {parentStore.serviceRadiusKm} km
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'allergens' && (
              <div className="p-4 bg-amber-500/12 backdrop-blur-md rounded-xl text-xs space-y-2 text-[#31372B] shadow-[0_8px_22px_-10px_rgba(245,158,11,0.2)]">
                <div className="flex items-center gap-1.5 font-bold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  <span>Allergen Notice &amp; Disclaimer</span>
                </div>
                <p className="text-amber-950">
                  {product.attributes?.allergenDeclaration || 'No explicit allergen certification declared by store merchant.'}
                </p>
                <p className="text-xs text-amber-900/80 pt-1">
                  Safety Notice: Dietary and allergy labels rely strictly on store-supplied merchant data.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Sticky Purchase Box */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 findora-glass-elevated rounded-2xl p-5 sm:p-6 space-y-5">
          {/* Header & Title */}
          <div>
            <div className="flex items-center justify-between text-xs text-[#5C6355] mb-1.5 gap-2">
              <span className="font-medium capitalize truncate">
                {product.brand || categoryLabel}
              </span>
              {product.sku && (
                <span className="font-mono shrink-0">{product.sku}</span>
              )}
            </div>
            <h1 className="font-editorial text-2xl sm:text-[28px] font-bold text-[#31372B] leading-tight text-balance">
              {product.title}
            </h1>
            {product.unitSpec && (
              <p className="text-xs text-[#5C6355] mt-1">{product.unitSpec}</p>
            )}

            {/* Interactive Rating Summary Link */}
            <button
              type="button"
              onClick={scrollToReviews}
              className="mt-3 inline-flex items-center gap-2 text-xs text-[#31372B] hover:text-[#C93B2B] transition-colors cursor-pointer"
            >
              {displayReviewCount > 0 && displayAverageRating != null ? (
                <>
                  <StarRatingRow rating={displayAverageRating} size="sm" />
                  <span className="font-bold font-mono tabular-nums">
                    {displayAverageRating.toFixed(1)}
                  </span>
                  <span className="text-[#5C6355]/50" aria-hidden="true">·</span>
                  <span className="text-[#5C6355] underline decoration-[#31372B]/20 underline-offset-2 tabular-nums">
                    {displayReviewCount} {displayReviewCount === 1 ? 'review' : 'reviews'}
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#5C6355] hover:text-[#C93B2B]">
                  <Star className="w-3.5 h-3.5 text-[#5C6355]/60" />
                  <span>No reviews yet · Be the first to review</span>
                </span>
              )}
            </button>
          </div>

          {/* Price & Inventory Summary */}
          <div className="p-4 rounded-2xl bg-[#FAF7EE]/45 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <PriceDisplay
                  amount={product.basePrice}
                  currency={product.currency}
                  size="2xl"
                  layout="detailed"
                  storeName={parentStore?.name}
                />
              </div>

              <div className="text-right shrink-0">
                <span className="text-xs text-[#5C6355] block mb-0.5">
                  Inventory
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums inline-block ${
                    isOutOfStock
                      ? 'text-red-700'
                      : isLowStock
                      ? 'text-amber-800'
                      : 'text-emerald-800'
                  }`}
                >
                  {isOutOfStock
                    ? 'Out of Stock'
                    : isLowStock
                    ? `Low Stock · ${product.quantityAvailable} left`
                    : `In Stock · ${product.quantityAvailable} available`}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between text-xs text-[#5C6355]">
              <span className="font-mono">
                Settlement: <strong className="text-[#31372B]">{product.currency}</strong>
              </span>
              <button
                type="button"
                onClick={() => setIsCurrencyModalOpen(true)}
                className="text-xs text-[#C93B2B] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Display: {globalCurrency.displayCurrency}</span>
              </button>
            </div>
          </div>

          {/* Store & Delivery / Pickup Details */}
          <div className="space-y-3 text-xs p-4 rounded-2xl bg-[#FAF7EE]/35">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#5C6355] flex items-center gap-1.5 font-medium min-w-0">
                <StoreIcon className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                <span className="truncate">
                  Retailer: <strong className="text-[#31372B]">{storeName}</strong>
                </span>
              </span>
              {storeDistance !== null ? (
                <span className="text-[#5C6355] font-mono tabular-nums shrink-0 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#C93B2B]" />
                  {formatDistance(storeDistance)}
                </span>
              ) : parentStore?.location?.postalCode ? (
                <span className="text-[#5C6355] font-mono shrink-0">{parentStore.location.postalCode}</span>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                {isDeliveryAvailable ? (
                  <span className="inline-flex items-center gap-1.5 text-[#31372B] font-semibold text-xs">
                    <Truck className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>Delivery available</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[#31372B] font-semibold text-xs">
                    <PackageCheck className="w-3.5 h-3.5 text-[#5C6355]" />
                    <span>Pickup only</span>
                  </span>
                )}
                <span className="text-[#5C6355]/50" aria-hidden="true">·</span>
                <span className="text-xs text-[#5C6355] truncate">
                  {isDeliveryAvailable
                    ? `Serving ${location.postalCode || location.city || 'your area'}`
                    : !productAllowsDelivery
                    ? 'Pickup-only item'
                    : `Outside delivery range (${location.postalCode || location.city})`}
                </span>
              </div>

              {isDeliveryAvailable && (
                <span className="font-bold text-[#31372B] text-xs shrink-0 tabular-nums">
                  {deliveryFee === 0 ? (
                    <span className="text-emerald-800">Free Delivery</span>
                  ) : (
                    <PriceDisplay
                      amount={deliveryFee}
                      currency={product.currency}
                      size="xs"
                      layout="inline"
                      showOriginalAlways={false}
                    />
                  )}
                </span>
              )}
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="space-y-3">
            <div className="flex items-stretch gap-2.5">
              <div className="flex items-center rounded-xl glass-surface shrink-0 min-h-[44px]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={isOutOfStock}
                  className="px-3.5 py-2 text-[#31372B] hover:bg-[#E8DEC8]/45 rounded-l-xl font-bold cursor-pointer min-h-[42px] disabled:opacity-50 transition-colors"
                  aria-label="Decrease quantity"
                >
                  -
                </button>
                <span className="px-3 py-2 text-xs font-mono font-semibold tabular-nums text-[#31372B]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxOrderQty, q + 1))}
                  disabled={isOutOfStock}
                  className="px-3.5 py-2 text-[#31372B] hover:bg-[#E8DEC8]/45 rounded-r-xl font-bold cursor-pointer min-h-[42px] disabled:opacity-50 transition-colors"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAddToBasket}
                className={`grow min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
                  isOutOfStock
                    ? 'bg-[#E8DEC8]/60 text-[#5C6355] cursor-not-allowed'
                    : 'findora-btn-coral cursor-pointer'
                }`}
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>{isOutOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const res = toggleSaveProduct(product.id);
                  if (res.requiresAuth) {
                    setAuthAlert('Sign in or create an account to save favorite items to your profile.');
                    setTimeout(() => setAuthAlert(null), 5000);
                  }
                }}
                className={`min-w-[44px] min-h-[44px] p-2.5 rounded-xl transition-all flex items-center justify-center cursor-pointer shrink-0 ${
                  isProductSaved(product.id)
                    ? 'findora-btn-obsidian'
                    : 'glass-btn-secondary text-[#31372B]'
                }`}
                aria-label={isProductSaved(product.id) ? 'Saved to favorites' : 'Save to favorites'}
                title={isProductSaved(product.id) ? 'Saved to favorites' : 'Save to favorites'}
              >
                <Bookmark className="w-4 h-4" />
              </button>
            </div>

            {addedToCartNotice && (
              <div className="p-3 bg-emerald-500/12 backdrop-blur-md rounded-xl text-xs text-emerald-900 flex items-center justify-between gap-2 shadow-[0_8px_20px_-10px_rgba(16,185,129,0.22)]">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Added {quantity} to your cart</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('basket')}
                  className="font-bold text-[#C93B2B] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Go to Cart</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {authAlert && (
              <div className="p-3 glass-surface text-[#31372B] rounded-xl text-xs flex items-center justify-between gap-2">
                <span>{authAlert}</span>
                <button
                  type="button"
                  onClick={() => setActiveView('auth')}
                  className="font-bold text-[#C93B2B] hover:underline ml-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  Sign In &rarr;
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveView('comparison')}
                className="min-h-[40px] py-2 px-3 glass-btn-secondary text-[#31372B] font-semibold text-center flex items-center justify-center cursor-pointer whitespace-nowrap"
              >
                Compare Across Stores
              </button>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(true)}
                className="min-h-[40px] py-2 px-3 glass-btn-secondary text-[#5C6355] hover:text-[#31372B] font-medium text-center flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report Issue</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width User Ratings & Comments Section */}
      <ListingReviewsSection
        listingType="product"
        listingId={product.id}
        listingTitle={product.title}
        initialAverageRating={product.averageRating}
        initialReviewCount={product.reviewCount}
        onSummaryChange={setLiveSummary}
      />

      {/* Report Data Issue Modal */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="findora-glass-elevated text-[#31372B] rounded-3xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-1">
              <h3 className="font-editorial text-lg font-bold text-[#31372B]">Report Incorrect Product Data</h3>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45 cursor-pointer transition-colors"
                aria-label="Close report dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportSubmitted ? (
              <div className="p-4 glass-surface text-[#31372B] rounded-2xl text-xs text-center font-medium">
                Report logged for moderation review.
              </div>
            ) : (
              <form onSubmit={handleReportSubmit} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1.5">Issue Type</label>
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as DataIssueReport['issueType'])}
                    className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                  >
                    <option value="incorrect_price">Incorrect or Deceptive Price</option>
                    <option value="stale_stock">Stale Stock / Out of Stock in Physical Shop</option>
                    <option value="wrong_specs">Wrong Dimensions or Specifications</option>
                    <option value="misleading_photo">Misleading Photo</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1.5">Notes / Details</label>
                  <textarea
                    rows={3}
                    value={reportNotes}
                    onChange={(e) => setReportNotes(e.target.value)}
                    placeholder="Describe the discrepancy observed..."
                    required
                    className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsReportModalOpen(false)}
                    className="min-h-[40px] px-4 py-2 glass-btn-secondary text-xs text-[#31372B] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] px-5 py-2 findora-btn-coral rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductDetailView;
