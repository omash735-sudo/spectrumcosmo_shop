// components/TrackVisits.tsx
'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useConsent } from '@/components/consent/ConsentProvider';

export default function TrackVisits() {
  const pathname = usePathname();
  const { consent, ready } = useConsent();
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !pathname || pathname.startsWith('/api')) return;
    if (!consent?.categories.analytics) return;

    const dedupeKey = `${consent.version}:${pathname}`;
    if (lastTrackedRef.current === dedupeKey) return;
    lastTrackedRef.current = dedupeKey;

    const controller = new AbortController();

    fetch('/api/track-visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal: controller.signal,
      body: JSON.stringify({ page_url: pathname }),
    }).catch(() => {});

    return () => {
      controller.abort();
    };
  }, [pathname, consent, ready]);

  useEffect(() => {
    const handleConsentUpdated = () => {
      lastTrackedRef.current = null;
    };
    window.addEventListener('sc:consent-updated', handleConsentUpdated);
    return () => {
      window.removeEventListener('sc:consent-updated', handleConsentUpdated);
    };
  }, []);

  return null;
}
