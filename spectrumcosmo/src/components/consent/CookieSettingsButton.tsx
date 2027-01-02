'use client';

import { useConsent } from './ConsentProvider';

export default function CookieSettingsButton() {
  const { openPreferences } = useConsent();
  return (
    <button
      type="button"
      onClick={openPreferences}
      className="text-left text-xs text-gray-500 underline-offset-2 transition hover:text-orange-500 hover:underline dark:text-gray-400"
    >
      Cookie Settings
    </button>
  );
}
