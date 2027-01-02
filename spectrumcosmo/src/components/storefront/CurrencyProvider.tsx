'use client';

import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import type { CurrencyCode } from '@/lib/currency';
import { COUNTRY_CURRENCY_MAP, DEFAULT_CURRENCY, CURRENCY_INFO } from '@/lib/currency';
import { useSettings } from './SettingsProvider';

type CurrencyContextType = {
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  convert: (amountInMwk: number, targetCurrency?: CurrencyCode) => number;
  setCurrency: (currency: CurrencyCode) => void;
  detectedCountry: string | null;
  isAutoDetected: boolean;
};

const CurrencyContext = createContext<CurrencyContextType | null>(null);

const DEFAULT_RATES: Record<CurrencyCode, number> = {
  MWK: 1,
  USD: 0.00022,
  ZAR: 0.0041,
  EUR: 0.0002,
  NGN: 0.00067,
  GBP: 0.00017,
  KES: 0.00067,
  TZS: 0.0004,
  ZMW: 0.00004,
  ZWL: 0.000003,
};

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { update } = useSettings();
  const [currency, setCurrencyState] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [detectedCountry, setDetectedCountry] = useState<string | null>(null);
  const [isAutoDetected, setIsAutoDetected] = useState(false);
  const [rates, setRates] = useState<Record<CurrencyCode, number>>(DEFAULT_RATES);

  useEffect(() => {
    let cancelled = false;

    const detectCountry = async () => {
      try {
        const savedCurrency = localStorage.getItem('preferred_currency') as CurrencyCode | null;
        if (savedCurrency && CURRENCY_INFO[savedCurrency]) {
          if (!cancelled) {
            setCurrencyState(savedCurrency);
            setIsAutoDetected(false);
          }
          return;
        }

        const res = await fetch('/api/geo');
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;

        setDetectedCountry(data.country_code || null);
        const countryInfo = COUNTRY_CURRENCY_MAP[data.country_code];
        if (countryInfo) {
          setCurrencyState(countryInfo.currency);
          setIsAutoDetected(true);
          update({ currency: countryInfo.currency });
        }
      } catch (error) {
        console.error('Geo detection failed:', error);
      }
    };

    detectCountry();
    return () => {
      cancelled = true;
    };
  }, [update]);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/exchange-rates')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data || !Number(data.MWK)) return;
        const mwkBase = Number(data.MWK);
        setRates({
          MWK: 1,
          USD: (Number(data.USD) || 1) / mwkBase,
          ZAR: (Number(data.ZAR) || 0) / mwkBase,
          EUR: (Number(data.EUR) || 0) / mwkBase,
          NGN: (Number(data.NGN) || 0) / mwkBase,
          GBP: (Number(data.GBP) || 0) / mwkBase,
          KES: (Number(data.KES) || 0) / mwkBase,
          TZS: (Number(data.TZS) || 0) / mwkBase,
          ZMW: (Number(data.ZMW) || 0) / mwkBase,
          ZWL: (Number(data.ZWL) || 0) / mwkBase,
        });
      })
      .catch(() => null);

    return () => {
      cancelled = true;
    };
  }, []);

  const convert = useCallback(
    (amountInMwk: number, targetCurrency?: CurrencyCode) => {
      const target = targetCurrency || currency;
      const rate = rates[target] ?? 1;
      return amountInMwk * rate;
    },
    [currency, rates]
  );

  const setCurrency = useCallback(
    (newCurrency: CurrencyCode) => {
      setCurrencyState(newCurrency);
      setIsAutoDetected(false);
      try {
        localStorage.setItem('preferred_currency', newCurrency);
      } catch {
        // Ignore quota errors
      }
      update({ currency: newCurrency });
    },
    [update]
  );

  const value = useMemo(
    () => ({
      currency,
      rates,
      convert,
      setCurrency,
      detectedCountry,
      isAutoDetected,
    }),
    [currency, rates, convert, setCurrency, detectedCountry, isAutoDetected]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used inside CurrencyProvider');
  return ctx;
}
