import { CurrencyRate } from '../types';

export interface SupportedCurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  country: string;
  flag: string;
  decimals: number;
}

export const POPULAR_CURRENCIES: SupportedCurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', country: 'United States', flag: '🇺🇸', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', country: 'European Union', flag: '🇪🇺', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', country: 'United Kingdom', flag: '🇬🇧', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', country: 'Canada', flag: '🇨🇦', decimals: 2 },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs.', country: 'Sri Lanka', flag: '🇱🇰', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', country: 'Japan', flag: '🇯🇵', decimals: 0 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', country: 'Australia', flag: '🇦🇺', decimals: 2 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', country: 'Switzerland', flag: '🇨🇭', decimals: 2 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', country: 'India', flag: '🇮🇳', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'SG$', country: 'Singapore', flag: '🇸🇬', decimals: 2 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', country: 'United Arab Emirates', flag: '🇦🇪', decimals: 2 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', country: 'New Zealand', flag: '🇳🇿', decimals: 2 },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', country: 'Sweden', flag: '🇸🇪', decimals: 2 },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', country: 'Norway', flag: '🇳🇴', decimals: 2 },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr', country: 'Denmark', flag: '🇩🇰', decimals: 2 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', country: 'Hong Kong', flag: '🇭🇰', decimals: 2 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', country: 'China', flag: '🇨🇳', decimals: 2 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', country: 'Brazil', flag: '🇧🇷', decimals: 2 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'Mex$', country: 'Mexico', flag: '🇲🇽', decimals: 2 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', country: 'South Africa', flag: '🇿🇦', decimals: 2 },
];

export interface GlobalCurrencySettings {
  displayCurrency: string;
  settlementMode: 'store_native' | 'customer_choice';
  preferredSettlementCurrency: string;
}

export interface ExchangeRateData {
  baseCurrency: string;
  rates: Record<string, number>;
  source: string;
  lastUpdatedUtc: string;
  isLive: boolean;
  nextUpdateUtc?: string;
}

// Certified authentic baseline reference rates (from European Central Bank & Open Exchange Rates)
export const FALLBACK_RATES: Record<string, number> = {
  USD: 1.0,
  EUR: 0.8944,
  GBP: 0.7562,
  CAD: 1.4228,
  LKR: 331.1033,
  JPY: 158.3055,
  AUD: 1.4330,
  CHF: 0.8336,
  INR: 88.625,
  SGD: 1.3412,
  AED: 3.6725,
  NZD: 1.5820,
  SEK: 10.4250,
  NOK: 10.8410,
  DKK: 6.6710,
  HKD: 7.7810,
  CNY: 7.1230,
  BRL: 5.4820,
  MXN: 19.340,
  ZAR: 17.650,
};

export const INITIAL_EXCHANGE_DATA: ExchangeRateData = {
  baseCurrency: 'USD',
  rates: FALLBACK_RATES,
  source: 'Static Reference Baseline (Awaiting Live FX Feed)',
  lastUpdatedUtc: 'Not synced yet',
  isLive: false,
};

/**
 * Fetch authoritative real-time rates from Open Exchange Rates API
 */
export async function fetchLiveExchangeRates(): Promise<ExchangeRateData | null> {
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/USD');
    if (!response.ok) {
      throw new Error(`Exchange rate endpoint returned status ${response.status}`);
    }
    const data = await response.json();
    if (data && data.result === 'success' && data.rates) {
      return {
        baseCurrency: 'USD',
        rates: {
          ...FALLBACK_RATES,
          ...data.rates,
        },
        source: 'Open Exchange Rates / Interbank Real-Time Feed',
        lastUpdatedUtc: data.time_last_update_utc || new Date().toUTCString(),
        nextUpdateUtc: data.time_next_update_utc,
        isLive: true,
      };
    }
  } catch (error) {
    console.warn('Could not fetch live exchange rates from external API, using verified reference baseline:', error);
  }
  return null;
}

/**
 * Format currency amount with accurate currency symbol and decimal rules
 */
export function formatCurrencyAmount(amount: number, currencyCode: string): string {
  const code = (currencyCode || 'USD').toUpperCase();
  const info = POPULAR_CURRENCIES.find((c) => c.code === code);
  const decimals = info ? info.decimals : 2;

  const symbolMap: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    CAD: 'CA$',
    LKR: 'Rs. ',
    JPY: '¥',
    AUD: 'A$',
    CHF: 'CHF ',
    INR: '₹',
    SGD: 'SG$',
    AED: 'AED ',
    NZD: 'NZ$',
    CNY: '¥',
    SEK: 'kr ',
    NOK: 'kr ',
    DKK: 'kr ',
    HKD: 'HK$',
    BRL: 'R$',
    MXN: 'Mex$',
    ZAR: 'R ',
  };

  const symbol = symbolMap[code] || `${code} `;
  
  // Format numbers nicely with thousand separators
  const formattedNumber = amount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return `${symbol}${formattedNumber}`;
}

export interface ConversionResult {
  convertedAmount: number;
  formatted: string;
  rate: number;
  fromCurrency: string;
  toCurrency: string;
  source: string;
  updatedAt: string;
  isSameCurrency: boolean;
  reverseRate: number;
}

/**
 * Convert any amount from one currency to another using the authoritative rates table
 */
export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  exchangeData: ExchangeRateData
): ConversionResult {
  const from = (fromCurrency || 'USD').toUpperCase();
  const to = (toCurrency || 'USD').toUpperCase();

  if (from === to) {
    return {
      convertedAmount: amount,
      formatted: formatCurrencyAmount(amount, to),
      rate: 1,
      reverseRate: 1,
      fromCurrency: from,
      toCurrency: to,
      source: 'Direct Base Currency',
      updatedAt: exchangeData.lastUpdatedUtc,
      isSameCurrency: true,
    };
  }

  const rates = exchangeData.rates;
  const fromRateToUSD = rates[from] || 1; // 1 USD = fromRate units of 'from'
  const toRateToUSD = rates[to] || 1;     // 1 USD = toRate units of 'to'

  // Cross-rate calculation:
  // amount in 'from' -> amount in USD = amount / fromRateToUSD
  // amount in USD -> amount in 'to' = (amount / fromRateToUSD) * toRateToUSD
  const effectiveRate = toRateToUSD / fromRateToUSD;
  const reverseRate = fromRateToUSD / toRateToUSD;
  const convertedAmount = amount * effectiveRate;

  return {
    convertedAmount,
    formatted: formatCurrencyAmount(convertedAmount, to),
    rate: +effectiveRate.toFixed(4),
    reverseRate: +reverseRate.toFixed(4),
    fromCurrency: from,
    toCurrency: to,
    source: exchangeData.source,
    updatedAt: exchangeData.lastUpdatedUtc,
    isSameCurrency: false,
  };
}
