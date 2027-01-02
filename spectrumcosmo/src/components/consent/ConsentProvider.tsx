'use client';

import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import {
  ConsentCategories,
  ConsentState,
  createConsentState,
  readClientConsent,
  writeClientConsent,
} from '@/lib/consent';

interface ConsentContextValue {
  consent: ConsentState | null;
  isBannerOpen: boolean;
  isPreferencesOpen: boolean;
  ready: boolean;
  acceptAll: () => void;
  rejectOptional: () => void;
  savePreferences: (categories: Partial<Omit<ConsentCategories, 'necessary'>>) => void;
  openPreferences: () => void;
  closePreferences: () => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<ConsentState | null>(null);
  const [ready, setReady] = useState(false);
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);

  useEffect(() => {
    const existing = readClientConsent();
    setConsent(existing);
    setReady(true);
  }, []);

  const persist = useCallback((next: ConsentState) => {
    writeClientConsent(next);
    setConsent(next);
    setIsPreferencesOpen(false);
    window.dispatchEvent(new CustomEvent('sc:consent-updated', { detail: next }));
  }, []);

  const acceptAll = useCallback(() => {
    persist(createConsentState('accepted_all'));
  }, [persist]);

  const rejectOptional = useCallback(() => {
    persist(createConsentState('rejected_optional'));
  }, [persist]);

  const savePreferences = useCallback(
    (categories: Partial<Omit<ConsentCategories, 'necessary'>>) => {
      persist(createConsentState('customized', categories));
    },
    [persist]
  );

  const openPreferences = useCallback(() => setIsPreferencesOpen(true), []);
  const closePreferences = useCallback(() => setIsPreferencesOpen(false), []);

  const isBannerOpen = ready && consent === null && !isPreferencesOpen;

  return (
    <ConsentContext.Provider
      value={{
        consent,
        isBannerOpen,
        isPreferencesOpen,
        ready,
        acceptAll,
        rejectOptional,
        savePreferences,
        openPreferences,
        closePreferences,
      }}
    >
      {children}
    </ConsentContext.Provider>
  );
}

export function useConsent() {
  const ctx = useContext(ConsentContext);
  if (!ctx) {
    throw new Error('useConsent must be used inside <ConsentProvider>');
  }
  return ctx;
}
