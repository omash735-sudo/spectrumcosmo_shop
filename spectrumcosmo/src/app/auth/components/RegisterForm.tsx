'use client';

import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Eye, EyeOff, Loader2, ArrowLeft, Lock, User } from 'lucide-react';
import CaptchaModal from '@/components/ui/CaptchaModal';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';

interface RegisterFormProps {
  email: string;
  onSuccess: (email: string) => void;
  onError: (error: string) => void;
  onBack: () => void;
  isDark: boolean;
}

export default function RegisterForm({
  email,
  onSuccess,
  onError,
  onBack,
  isDark,
}: RegisterFormProps) {
  const [form, setForm] = useState({ name: '', password: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showCaptcha, setShowCaptcha] = useState(false);
  const [pendingForm, setPendingForm] = useState({ name: '', password: '', confirm: '' });
  const [focusedField, setFocusedField] = useState<'name' | 'password' | 'confirm' | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  const submitRegister = async (
    payload: { name: string; password: string },
    captcha?: { captchaToken: string; captchaAnswer: string }
  ) => {
    const res = await fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: payload.name.trim(),
        email: email.trim(),
        password: payload.password,
        acceptedTerms,
        ...captcha,
      }),
    });

    let data: { error?: string; requiresCaptcha?: boolean } = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }

    return { res, data };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) return onError('Passwords do not match');
    if (form.password.length < 8) return onError('Password must be at least 8 characters');
    if (!acceptedTerms) return onError('Please accept the Terms & Conditions');

    setLoading(true);
    try {
      const { res, data } = await submitRegister(form);
      if (res.status === 428 && data.requiresCaptcha) {
        setPendingForm(form);
        setShowCaptcha(true);
        return;
      }
      if (!res.ok) {
        onError(
          res.status === 409
            ? 'An account with this email already exists. Please sign in instead.'
            : data.error || 'Registration failed'
        );
        return;
      }
      onSuccess(email.trim());
    } catch {
      onError('Something went wrong. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCaptchaVerify = async (captchaToken: string, captchaAnswer: string) => {
    try {
      const { res, data } = await submitRegister(pendingForm, { captchaToken, captchaAnswer });
      if (!res.ok) {
        onError(
          res.status === 409
            ? 'An account with this email already exists. Please sign in instead.'
            : data.error || 'Verification failed'
        );
        setShowCaptcha(false);
        throw new Error('CAPTCHA verification failed');
      }
      setShowCaptcha(false);
      onSuccess(email.trim());
    } catch {
      onError('CAPTCHA verification failed. Please try again.');
      throw new Error('CAPTCHA verification failed');
    }
  };

  const inputClass = (field: 'name' | 'password' | 'confirm') =>
    `w-full pl-10 pr-12 py-3 min-h-[48px] text-base rounded-xl border transition-colors focus:outline-none ${
      isDark
        ? 'bg-gray-800 text-white placeholder-gray-500'
        : 'bg-gray-50 text-gray-900 placeholder-gray-400'
    } ${
      focusedField === field
        ? 'border-orange-500 ring-2 ring-orange-500/20'
        : isDark
        ? 'border-gray-700'
        : 'border-gray-200'
    }`;

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ duration: 0.3 }}
      >
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-orange-500/10 flex items-center justify-center mx-auto mb-4">
            <User size={22} className="text-orange-500" />
          </div>
          <h2 className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>
            Create Account
          </h2>
          <div className={`flex flex-wrap items-center justify-center gap-2 mt-1 text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            <span>Creating account for</span>
            <span className="font-medium text-orange-500 break-all">{email}</span>
            <button
              type="button"
              onClick={onBack}
              className="text-orange-500 hover:text-orange-600 text-xs underline"
            >
              Change
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
              Full Name
            </label>
            <div className="relative">
              <User size={18} className={`absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`} />
              <input
                ref={nameInputRef}
                type="text"
                placeholder="Enter your name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                onFocus={() => setFocusedField('name')}
                onBlur={() => setFocusedField(null)}
                className={inputClass('name')}
                required
              />
            </div>
          </div>

          <div>
            <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
              Password
            </label>
            <div className="relative">
              <Lock size={18} className={`absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`} />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Min. 8 characters"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                className={inputClass('password')}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div>
            <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
              Confirm Password
            </label>
            <div className="relative">
              <Lock size={18} className={`absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`} />
              <input
                type={showConfirm ? 'text' : 'password'}
                placeholder="Repeat your password"
                value={form.confirm}
                onChange={(e) => setForm({ ...form, confirm: e.target.value })}
                onFocus={() => setFocusedField('confirm')}
                onBlur={() => setFocusedField(null)}
                className={inputClass('confirm')}
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
              >
                {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="flex items-start gap-3 pt-1">
            <input
              type="checkbox"
              id="terms"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-gray-300 text-orange-500 flex-shrink-0"
            />
            <label htmlFor="terms" className={`text-sm leading-relaxed ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              I agree to the{' '}
              <Link href="/terms" className="text-orange-500 hover:underline">
                Terms &amp; Conditions
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="text-orange-500 hover:underline">
                Privacy Policy
              </Link>
            </label>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onBack}
              className="flex-1 min-h-[48px] rounded-xl border border-gray-300 dark:border-gray-700 text-sm flex items-center justify-center gap-1"
            >
              <ArrowLeft size={16} />
              <span>Back</span>
            </button>
            <motion.button
              type="submit"
              disabled={loading}
              whileTap={{ scale: 0.98 }}
              className="flex-[2] min-h-[48px] rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="animate-spin" size={18} />}
              <span>{loading ? 'Creating...' : 'Create Account'}</span>
            </motion.button>
          </div>
        </form>
      </motion.div>

      <CaptchaModal
        isOpen={showCaptcha}
        onVerify={handleCaptchaVerify}
        onClose={() => {
          setShowCaptcha(false);
          setLoading(false);
        }}
      />
    </>
  );
}
