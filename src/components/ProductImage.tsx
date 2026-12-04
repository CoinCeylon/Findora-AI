import React, { useState, useEffect } from 'react';
import { Tag, Sparkles, ImageOff, Loader2 } from 'lucide-react';

interface ProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  containerClassName?: string;
  hasCustomImages?: boolean;
  fallbackSrc?: string;
  onClick?: () => void;
  loading?: 'lazy' | 'eager';
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  containerClassName = 'relative w-full h-full overflow-hidden bg-[#F6F4F1]',
  hasCustomImages = false,
  fallbackSrc = '/images/fallback-product.svg',
  onClick,
  loading = 'lazy'
}) => {
  const [currentSrc, setCurrentSrc] = useState<string>(src || fallbackSrc);
  const [hasError, setHasError] = useState<boolean>(!src);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  // Sync if prop changes
  useEffect(() => {
    if (src && src.trim() !== '') {
      setCurrentSrc(src);
      setHasError(false);
      setIsLoaded(false);
    } else {
      setCurrentSrc(fallbackSrc);
      setHasError(true);
      setIsLoaded(true);
    }
  }, [src, fallbackSrc]);

  const handleError = () => {
    if (!hasError) {
      setHasError(true);
      setCurrentSrc(fallbackSrc);
    }
  };

  const handleLoad = () => {
    setIsLoaded(true);
  };

  return (
    <div className={containerClassName} onClick={onClick}>
      {/* Loading placeholder skeleton */}
      {!isLoaded && !hasError && (
        <div className="absolute inset-0 bg-[#F6F4F1]/65 backdrop-blur-sm flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-[#F95C4B] animate-spin" />
        </div>
      )}

      <img
        src={currentSrc}
        alt={alt}
        loading={loading}
        onError={handleError}
        onLoad={handleLoad}
        className={`${className} ${!isLoaded && !hasError ? 'opacity-0' : 'opacity-100'} transition-opacity duration-200`}
      />

      {/* Store Verified / Admin Uploaded Badge if custom image uploaded */}
      {hasCustomImages && (
        <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 pointer-events-none">
          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold tracking-wider uppercase px-2 py-0.5 rounded-lg glass-surface text-[#C93B2B]">
            <Tag className="w-2.5 h-2.5 shrink-0" />
            <span>Store Photo</span>
          </span>
        </div>
      )}

      {/* Fallback Notice Overlay when image is missing */}
      {hasError && (
        <div className="absolute bottom-2.5 left-2.5 z-10 pointer-events-none">
          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-lg findora-glass-dark text-[#FAF7EE]">
            <ImageOff className="w-2.5 h-2.5 opacity-80" />
            <span>No Image</span>
          </span>
        </div>
      )}
    </div>
  );
};
