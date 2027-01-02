'use client';

import { useEffect, useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { useConsent } from './ConsentProvider';

export default function ConsentBanner() {
  const {
    consent,
    isBannerOpen,
    isPreferencesOpen,
    acceptAll,
    rejectOptional,
    savePreferences,
    openPreferences,
    closePreferences,
  } = useConsent();

  const [functional, setFunctional] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    if (isPreferencesOpen) {
      setFunctional(Boolean(consent?.categories.functional));
      setAnalytics(Boolean(consent?.categories.analytics));
      setMarketing(Boolean(consent?.categories.marketing));
    }
  }, [isPreferencesOpen, consent]);

  return (
    <>
      {isBannerOpen && (
        <div
          role="dialog"
          aria-label="Cookie consent"
          className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white/95 p-4 shadow-2xl backdrop-blur-sm dark:border-gray-800 dark:bg-gray-950/95"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="text-sm text-gray-700 dark:text-gray-300">
              <p className="font-semibold text-gray-900 dark:text-white">
                We value your privacy
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                Spectrum Cosmo uses essential cookies for login, security, your cart, and checkout. Optional cookies stay off unless you allow them.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={openPreferences}
                className="min-h-[44px] rounded-xl border border-gray-300 px-4 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                Manage Preferences
              </button>
              <button
                type="button"
                onClick={rejectOptional}
                className="min-h-[44px] rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-900 transition hover:bg-gray-100 dark:border-gray-700 dark:text-white dark:hover:bg-gray-800"
              >
                Reject Optional
              </button>
              <button
                type="button"
                onClick={acceptAll}
                className="min-h-[44px] rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-600"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}

      {isPreferencesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cookie Preferences"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
        >
          <div className="w-full max-w-lg rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-orange-500" />
                <h2 className="text-base font-bold text-gray-900 dark:text-white">
                  Cookie Preferences
                </h2>
              </div>
              <button
                type="button"
                onClick={closePreferences}
                aria-label="Close cookie preferences"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/50">
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white">Strictly Necessary</p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                    Required for sign-in, security checks, shopping cart, and checkout.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-orange-500/10 px-2.5 py-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                  Always On
                </span>
              </div>

              <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white">Functional Preferences</p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                    Remembers non-essential display settings like theme and interface preferences.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={functional}
                  onChange={(e) => setFunctional(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-orange-500"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white">Analytics</p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                    Helps us understand site speed and shopping flow. Not currently active.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-orange-500"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white">Marketing &amp; Advertising</p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                    Used for promotions and ad measurement. Not currently active.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-orange-500"
                />
              </label>
            </div>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={rejectOptional}
                className="min-h-[44px] rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                Reject Optional
              </button>
              <button
                type="button"
                onClick={() => savePreferences({ functional, analytics, marketing })}
                className="min-h-[44px] rounded-xl bg-orange-500 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-600"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
