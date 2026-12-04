import React from 'react';
import { ShoppingBag, Eye, Bookmark, MapPin, Truck, Store as StoreIcon, Star } from 'lucide-react';
import { Product, Store } from '../types';
import { ProductImage } from './ProductImage';
import { PriceDisplay } from './PriceDisplay';
import { useApp } from '../context/AppContext';
import { formatDistance } from '../utils/geoUtils';

export interface ProductCardProps {
  product: Product;
  store?: Store;
  isSaved?: boolean;
  onToggleBookmark: (productId: string, e: React.MouseEvent) => void;
  onQuickView: (productId: string) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
  className?: string;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  store,
  isSaved = false,
  onToggleBookmark,
  onQuickView,
  onAddToCart,
  className = ''
}) => {
  const { getStoreDistance, isStoreEligibleForAddress, location } = useApp();
  const isOutOfStock = product.stockState === 'out_of_stock' || product.quantityAvailable <= 0;
  const isLowStock = !isOutOfStock && product.quantityAvailable <= 3;
  const primaryImage = product.images[product.isPrimaryImageIndex || 0]?.url || product.images[0]?.url;
  const storeDistance = store ? getStoreDistance(store) : null;

  // Delivery status calculation
  const productAllowsDelivery = product.deliveryAvailable !== false && product.deliveryEligible !== false;
  const storeServesCustomer = store ? isStoreEligibleForAddress(store, location.postalCode) : true;
  const isDeliveryAvailable = productAllowsDelivery && storeServesCustomer;

  return (
    <div
      className={`findora-glass rounded-3xl overflow-hidden hover:bg-[#FAF7EE]/65 hover:-translate-y-0.5 hover:shadow-[0_26px_54px_-16px_rgba(49,55,43,0.14)] transition-all duration-300 flex flex-col h-full min-w-0 w-full group text-[#31372B] ${className}`}
    >
      {/* 1. Frameless Product Media Area */}
      <div 
        onClick={() => onQuickView(product.id)}
        className="relative w-full aspect-[4/3] bg-[#F6F4F1]/65 overflow-hidden cursor-pointer shrink-0"
      >
        <ProductImage
          src={primaryImage}
          alt={product.title}
          hasCustomImages={Boolean(product.hasCustomImages || product.provenance === 'store_entered')}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />

        {/* Floating Frosted Glass Stock Status */}
        <div className="absolute bottom-2.5 right-2.5 z-10 pointer-events-none">
          {isOutOfStock ? (
            <span className="text-[10px] font-semibold text-[#FAF7EE] bg-[#22261E]/75 backdrop-blur-xl px-2.5 py-1 rounded-xl shadow-sm">
              Out of Stock
            </span>
          ) : isLowStock ? (
            <span className="text-[10px] font-semibold text-[#FAF7EE] bg-[#F95C4B]/88 backdrop-blur-xl px-2.5 py-1 rounded-xl shadow-sm tabular-nums">
              Only {product.quantityAvailable} left
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-[#31372B] bg-[#FAF7EE]/72 backdrop-blur-xl px-2.5 py-1 rounded-xl shadow-sm tabular-nums">
              {product.quantityAvailable} in stock
            </span>
          )}
        </div>
      </div>

      {/* 2. Card Body Area */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5 min-w-0">
        <div className="min-w-0">
          {/* Brand & SKU Header Row */}
          <div className="flex items-center justify-between gap-2 min-w-0 text-[11px] text-[#5C6355] font-mono leading-tight mb-1.5">
            <span className="font-semibold uppercase tracking-wider truncate min-w-0 flex-1" title={product.brand}>
              {product.brand}
            </span>
            <span className="text-[#5C6355]/75 text-[10px] shrink-0 max-w-[42%] truncate" title={product.sku}>
              {product.sku}
            </span>
          </div>

          {/* Title */}
          <button
            type="button"
            onClick={() => onQuickView(product.id)}
            className="text-sm font-bold text-[#31372B] hover:text-[#F95C4B] text-left line-clamp-2 min-h-[2.5rem] leading-snug transition-colors cursor-pointer w-full block break-words"
            title={product.title}
          >
            {product.title}
          </button>

          {/* Unit Specification */}
          <div className="text-xs text-[#5C6355] truncate min-h-[1rem] leading-snug mt-1" title={product.unitSpec}>
            {product.unitSpec || '\u00A0'}
          </div>

          {/* Real Customer Rating Summary */}
          <div className="flex items-center gap-1.5 text-[11px] text-[#5C6355] mt-1.5 tabular-nums">
            {(product.reviewCount ?? 0) > 0 && product.averageRating != null ? (
              <>
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                <span className="font-bold text-[#31372B] font-mono">
                  {Number(product.averageRating).toFixed(1)}
                </span>
                <span className="text-[#31372B]/25">·</span>
                <span className="truncate">
                  {product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'}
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

        {/* Store & Delivery Eligibility Row (Zero-pill clean inline metadata) */}
        <div className="pt-2.5 flex items-center justify-between gap-2 text-xs text-[#5C6355] mt-auto min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {store?.name && (
              <span className="truncate font-medium text-[#31372B]" title={store.name}>
                {store.name}
              </span>
            )}
            {storeDistance !== null && (
              <>
                {store?.name && <span className="text-[#31372B]/25 shrink-0">·</span>}
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-[#5C6355] shrink-0">
                  <MapPin className="w-3 h-3 text-[#F95C4B]" />
                  <span>{formatDistance(storeDistance)}</span>
                </span>
              </>
            )}
          </div>
          <div className="shrink-0">
            {isDeliveryAvailable ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F95C4B]">
                <Truck className="w-3.5 h-3.5" />
                <span>Delivery</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C6355]">
                <StoreIcon className="w-3.5 h-3.5" />
                <span>Pickup</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. Card Footer */}
      <div className="p-4 pt-3 mt-auto bg-[#FAF7EE]/28 space-y-2.5 min-w-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0 flex-1">
            <PriceDisplay
              amount={product.basePrice}
              currency={product.currency}
              size="md"
              layout="stacked"
              storeName={store?.name}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => onToggleBookmark(product.id, e)}
              className={`min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] p-2 rounded-xl transition-all flex items-center justify-center cursor-pointer active:scale-[0.96] ${
                isSaved
                  ? 'findora-btn-obsidian'
                  : 'glass-btn-secondary text-[#31372B]'
              }`}
              aria-label={isSaved ? `Saved` : `Save`}
              title={isSaved ? 'Saved' : 'Save'}
            >
              <Bookmark className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onQuickView(product.id)}
              className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] p-2 glass-btn-secondary rounded-xl text-[#31372B] transition-all flex items-center justify-center cursor-pointer active:scale-[0.96]"
              aria-label={`View details`}
              title="View details"
            >
              <Eye className="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAddToCart(product, 1)}
          disabled={isOutOfStock}
          className={`w-full min-h-[44px] sm:min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            isOutOfStock
              ? 'bg-[#F6F4F1]/60 text-[#5C6355] cursor-not-allowed'
              : 'findora-btn-coral'
          }`}
          aria-label={`Add to cart`}
        >
          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
          </span>
        </button>
      </div>
    </div>
  );
};

export default ProductCard;
