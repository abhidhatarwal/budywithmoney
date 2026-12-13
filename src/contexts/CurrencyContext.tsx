import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';

export interface CurrencyInfo {
  code: string;
  symbol: string;
  locale: string;
  name: string;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'INR', symbol: '₹', locale: 'en-IN', name: 'Indian Rupee' },
  { code: 'USD', symbol: '$', locale: 'en-US', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', locale: 'de-DE', name: 'Euro' },
  { code: 'GBP', symbol: '£', locale: 'en-GB', name: 'British Pound' },
  { code: 'JPY', symbol: '¥', locale: 'ja-JP', name: 'Japanese Yen' },
  { code: 'AUD', symbol: 'A$', locale: 'en-AU', name: 'Australian Dollar' },
  { code: 'CAD', symbol: 'C$', locale: 'en-CA', name: 'Canadian Dollar' },
  { code: 'AED', symbol: 'د.إ', locale: 'ar-AE', name: 'UAE Dirham' },
  { code: 'SGD', symbol: 'S$', locale: 'en-SG', name: 'Singapore Dollar' },
  { code: 'CHF', symbol: 'CHF', locale: 'de-CH', name: 'Swiss Franc' },
];

// Approximate rates relative to INR (base = 1 INR)
const RATES_TO_INR: Record<string, number> = {
  INR: 1,
  USD: 0.012,
  EUR: 0.011,
  GBP: 0.0094,
  JPY: 1.79,
  AUD: 0.018,
  CAD: 0.016,
  AED: 0.044,
  SGD: 0.016,
  CHF: 0.011,
};

interface CurrencyContextType {
  currency: CurrencyInfo;
  setCurrencyCode: (code: string) => void;
  formatAmount: (amount: number) => string;
  convert: (amountInINR: number) => number;
  symbol: string;
}

const CurrencyContext = createContext<CurrencyContextType | null>(null);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrency] = useState<CurrencyInfo>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('currency') : null;
    return CURRENCIES.find(c => c.code === saved) || CURRENCIES[0];
  });

  useEffect(() => {
    localStorage.setItem('currency', currency.code);
  }, [currency]);

  const setCurrencyCode = useCallback((code: string) => {
    const found = CURRENCIES.find(c => c.code === code);
    if (found) setCurrency(found);
  }, []);

  const convert = useCallback((amountInINR: number) => {
    const rate = RATES_TO_INR[currency.code] || 1;
    return amountInINR * rate;
  }, [currency.code]);

  const formatAmount = useCallback((amount: number) => {
    const converted = convert(amount);
    return new Intl.NumberFormat(currency.locale, {
      style: 'currency',
      currency: currency.code,
      maximumFractionDigits: currency.code === 'JPY' ? 0 : 0,
    }).format(converted);
  }, [currency, convert]);

  return (
    <CurrencyContext.Provider value={{ currency, setCurrencyCode, formatAmount, convert, symbol: currency.symbol }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used within CurrencyProvider');
  return ctx;
}
