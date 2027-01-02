'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { AnimatePresence } from 'framer-motion';
import AuthLayout from './components/AuthLayout';
import AuthLanding from './components/AuthLanding';
import EmailStep from './components/EmailStep';
import LoginForm from './components/LoginForm';
import RegisterForm from './components/RegisterForm';
import AuthMessages from './components/AuthMessages';

type AuthStep = 'landing' | 'email' | 'login' | 'register';

function getSafeRedirectPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/account';
  }
  return raw;
}

export default function AuthPage() {
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, systemTheme } = useTheme();

  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<AuthStep>('landing');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const verified = searchParams.get('verified');
  const registered = searchParams.get('registered');
  const authSuccess = searchParams.get('auth');
  const errorParam = searchParams.get('error');
  const nextPath = getSafeRedirectPath(searchParams.get('next') || searchParams.get('redirect'));

  const scheduleClear = useCallback((ms = 5000) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setError('');
      setSuccess('');
    }, ms);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    setMounted(true);
    const currentTheme = theme === 'system' ? systemTheme : theme;
    setIsDark(currentTheme === 'dark');
  }, [theme, systemTheme]);

  useEffect(() => {
    if (authSuccess === 'google') {
      setSuccess('Signed in with Google. Redirecting...');
      router.replace(nextPath);
      router.refresh();
      return;
    }

    if (verified === 'true') {
      setError('');
      setSuccess('Email verified successfully! You can now log in.');
      setStep('email');
      scheduleClear();
    } else if (registered === 'true') {
      setError('');
      setSuccess('Registration successful! Please check your email to verify your account.');
      scheduleClear();
    } else if (errorParam === 'invalid_token') {
      setSuccess('');
      setError('Invalid or expired verification link.');
      scheduleClear();
    } else if (errorParam === 'expired_token') {
      setSuccess('');
      setError('Verification link expired. Enter your email to continue or resend.');
      setStep('email');
      scheduleClear(8000);
    } else if (['google_auth_failed', 'no_code', 'callback_failed'].includes(errorParam || '')) {
      setSuccess('');
      setError('Something went wrong signing in with Google. Please try again.');
      scheduleClear();
    }
  }, [authSuccess, verified, registered, errorParam, nextPath, router, scheduleClear]);

  const handleEmailSubmit = async (emailValue: string) => {
    const cleanedEmail = emailValue.trim().toLowerCase();
    if (!cleanedEmail) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch(
        `${API_BASE}/api/auth/check-email?email=${encodeURIComponent(cleanedEmail)}`,
        { cache: 'no-store' }
      );

      let data: { exists?: boolean; error?: string } = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      if (!res.ok) {
        setError(data.error || 'Could not verify email right now. Please try again.');
        return;
      }

      setEmail(cleanedEmail);
      setStep(data.exists ? 'login' : 'register');
    } catch {
      setError('Network error while checking email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSuccess = () => {
    setError('');
    setSuccess('Welcome back! Redirecting...');
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      router.push(nextPath);
      router.refresh();
    }, 800);
  };

  const handleRegisterSuccess = (registeredEmail: string) => {
    setError('');
    setSuccess('Registration successful. Please check your email to verify.');
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      router.push(`/verify-email?email=${encodeURIComponent(registeredEmail)}`);
    }, 1000);
  };

  const handleError = (errorMsg: string) => {
    setSuccess('');
    setError(errorMsg);
  };

  const handleClearMessages = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setError('');
    setSuccess('');
  };

  const renderContent = () => {
    switch (step) {
      case 'landing':
        return (
          <AuthLanding
            onGoogleSuccess={handleLoginSuccess}
            onGoogleError={handleError}
            onEmailClick={() => setStep('email')}
            isDark={isDark}
          />
        );
      case 'email':
        return (
          <EmailStep
            email={email}
            onEmailChange={setEmail}
            onSubmit={handleEmailSubmit}
            onBack={() => setStep('landing')}
            loading={loading}
            isDark={isDark}
          />
        );
      case 'login':
        return (
          <LoginForm
            email={email}
            onSuccess={handleLoginSuccess}
            onError={handleError}
            onBack={() => setStep('landing')}
            isDark={isDark}
          />
        );
      case 'register':
        return (
          <RegisterForm
            email={email}
            onSuccess={handleRegisterSuccess}
            onError={handleError}
            onBack={() => setStep('landing')}
            isDark={isDark}
          />
        );
    }
  };

  if (!mounted) {
    return <div className="min-h-dvh bg-[var(--background)]" />;
  }

  return (
    <AuthLayout isDark={isDark}>
      <div className="relative z-10 w-full max-w-sm">
        <AuthMessages
          error={error}
          success={success}
          onClear={handleClearMessages}
          isDark={isDark}
        />
        <AnimatePresence mode="wait">{renderContent()}</AnimatePresence>
      </div>
    </AuthLayout>
  );
}
