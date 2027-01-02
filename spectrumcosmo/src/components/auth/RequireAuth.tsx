'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

interface RequireAuthProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
}

export default function RequireAuth({ children, requireAdmin = false }: RequireAuthProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;

    const checkAuth = async () => {
      try {
        const endpoint = requireAdmin ? '/api/admin/auth/me' : '/api/auth/me';
        const res = await fetch(endpoint, {
          cache: 'no-store',
          credentials: 'include',
        });

        if (!active) return;

        if (!res.ok) {
          setIsAuthenticated(false);
          const loginPath = requireAdmin ? '/admin/login' : '/auth/login';
          router.replace(`${loginPath}?redirect=${encodeURIComponent(pathname)}`);
          return;
        }

        const data = await res.json();
        const user = data?.user;

        if (!user || (requireAdmin && !user.isAdmin && !user.is_admin)) {
          setIsAuthenticated(false);
          const loginPath = requireAdmin ? '/admin/login' : '/auth/login';
          router.replace(`${loginPath}?redirect=${encodeURIComponent(pathname)}`);
          return;
        }

        setIsAuthenticated(true);
      } catch (error) {
        if (!active) return;
        console.error('Auth check failed:', error);
        const loginPath = requireAdmin ? '/admin/login' : '/auth/login';
        router.replace(`${loginPath}?redirect=${encodeURIComponent(pathname)}`);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    checkAuth();
    return () => {
      active = false;
    };
  }, [router, pathname, requireAdmin]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return <>{children}</>;
}
