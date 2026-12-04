import React from 'react';
import { useApp } from '../context/AppContext';
import { convertCurrency, formatCurrencyAmount } from '../utils/currencyService';
import { Info } from 'lucide-react';

interface PriceDisplayProps {
  amount: number;
  currency: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  layout?: 'inline' | 'stacked' | 'detailed';
  showOriginalAlways?: boolean;
  showRateDetails?: boolean;
  className?: string;
  originalPriceClassName?: string;
  storeName?: string;
}

export const PriceDisplay: React.FC<PriceDisplayProps> = ({
  amount,
  currency,
  size = 'md',
  layout = 'stacked',
  showOriginalAlways = true,
  showRateDetails = false,
  className = '',
  originalPriceClassName = '',
  storeName,
}) => {
  const { globalCurrency, exchangeData } = useApp();
  const displayCurrency = globalCurrency.displayCurrency;

  const conversion = convertCurrency(amount, currency, displayCurrency, exchangeData);

  const sizeClasses = {
    xs: 'text-xs',
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
    xl: 'text-xl font-bold',
    '2xl': 'text-2xl font-extrabold',
  }[size];

  // When display currency is the same as store currency
  if (conversion.isSameCurrency) {
    return (
      <div className={`inline-flex flex-col min-w-0 max-w-full ${className}`}>
        <span className={`font-mono font-bold text-[#31372B] tabular-nums truncate ${sizeClasses}`}>
          {conversion.formatted}
        </span>
        {showOriginalAlways && (
          <span className="text-[10px] text-[#5C6355] font-mono truncate">
            Native {currency} Settlement
          </span>
        )}
      </div>
    );
  }

  // When currency is converted
  const tooltipText = `Converted for display from ${formatCurrencyAmount(amount, currency)} at 1 ${conversion.fromCurrency} = ${conversion.rate} ${conversion.toCurrency}. Rates updated: ${conversion.updatedAt} via ${conversion.source}. Store settles in ${currency}.`;

  if (layout === 'inline') {
    return (
      <span className={`inline-flex items-baseline gap-1.5 flex-wrap ${className}`} title={tooltipText}>
        <span className={`font-mono font-bold text-[#31372B] tabular-nums ${sizeClasses}`}>
          {conversion.formatted}
        </span>
        <span className={`text-[11px] text-[#5C6355] font-mono ${originalPriceClassName}`}>
          (Orig. {formatCurrencyAmount(amount, currency)})
        </span>
      </span>
    );
  }

  if (layout === 'detailed') {
    return (
      <div className={`space-y-1.5 ${className}`}>
        <div className="flex items-baseline justify-between gap-2">
          <span className={`font-mono font-bold text-[#31372B] tabular-nums ${sizeClasses}`}>
            {conversion.formatted}
          </span>
          <span className="text-[10px] font-mono font-semibold tracking-wider px-2 py-0.5 bg-[#FAF7EE]/75 text-[#31372B] rounded-lg">
            Display: {displayCurrency}
          </span>
        </div>

        <div className="text-xs text-[#5C6355] flex items-center justify-between pt-1 font-mono">
          <span>Store Base Price:</span>
          <span className="font-semibold text-[#31372B]">{formatCurrencyAmount(amount, currency)}</span>
        </div>

        <div className="text-[11px] text-[#5C6355] bg-[#F6F4F1]/65 p-2.5 rounded-xl flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-[#F95C4B] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-[#31372B] font-medium">
              Rate: 1 {conversion.fromCurrency} = {conversion.rate} {conversion.toCurrency}
            </p>
            <p className="text-[10px] text-[#5C6355]">
              Updated: {conversion.updatedAt} ({exchangeData.isLive ? 'Live Feed' : 'Market Feed'})
            </p>
            {storeName && (
              <p className="text-[10px] text-[#5C6355]">
                Settlement processes in {storeName}&apos;s native {currency}.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Default 'stacked' layout
  return (
    <div className={`inline-flex flex-col min-w-0 max-w-full ${className}`} title={tooltipText}>
      {/* Converted Display Price */}
      <span className={`font-mono font-bold text-[#31372B] tabular-nums truncate ${sizeClasses}`}>
        {conversion.formatted}
      </span>

      {/* Clear Label of Original Store Price & Currency */}
      <div className="flex items-center gap-1 text-[10px] text-[#5C6355] font-mono truncate">
        <span className="truncate">Orig. {formatCurrencyAmount(amount, currency)}</span>
        {showRateDetails && (
          <span className="text-[10px] text-[#5C6355] truncate">
            · 1 {conversion.fromCurrency} = {conversion.rate} {conversion.toCurrency}
          </span>
        )}
      </div>
    </div>
  );
};
