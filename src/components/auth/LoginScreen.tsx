import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Printer,
  ShieldCheck,
  Smartphone,
  Store,
  User,
} from 'lucide-react';
import type { AuthUser, PrintJob, ShopConfig } from '../../types/print';

interface LoginScreenProps {
  hasAccounts: boolean;
  onSuccess: (payload: {
    token: string;
    user: AuthUser;
    shop: ShopConfig;
    jobs: PrintJob[];
  }) => void;
  onOpenKiosk: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  hasAccounts,
  onSuccess,
  onOpenKiosk,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(hasAccounts ? 'login' : 'register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ownerName, setOwnerName] = useState('Devaraj Jadhav');
  const [shopName, setShopName] = useState('Samarth Print Shop');
  const [upiId, setUpiId] = useState('samarthprint@okaxis');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { email: email.trim(), password }
          : {
              email: email.trim(),
              password,
              ownerName: ownerName.trim(),
              shopName: shopName.trim(),
              upiId: upiId.trim(),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not sign in. Please check your details.');
        return;
      }
      onSuccess(data);
    } catch {
      setError('Network error. Please verify the server is running and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col">
      {/* Main Split Card */}
      <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
          {/* Left Brand Panel */}
          <div className="flex flex-col justify-between bg-[#111827] p-8 text-white lg:col-span-5">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e11d5a] text-white">
                  <Printer className="h-5 w-5" />
                </div>
                <span className="text-2xl font-extrabold tracking-tight">
                  Scan<span className="text-[#e11d5a]">&amp;</span>Prints
                </span>
              </div>

              <h1 className="mt-8 text-2xl font-extrabold leading-tight tracking-tight text-balance">
                Self-Service QR Printing for Your Xerox Center
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Sign in to manage live print queues, ₹2 B&amp;W / ₹10 Color rates, printer routing,
                and your printable A4 counter QR standee.
              </p>

              <div className="mt-7 space-y-3 text-xs text-slate-300">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Customers never need to log in — just scan &amp; print</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Lock className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>Admin routes, rates &amp; PC keys protected by sign-in</span>
                </div>
              </div>
            </div>

            <div className="mt-10 border-t border-white/10 pt-5">
              <p className="text-[11px] font-medium text-slate-400">Testing the customer side?</p>
              <button
                type="button"
                onClick={onOpenKiosk}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15 transition-colors"
              >
                <Smartphone className="h-4 w-4" />
                <span>Open Public Customer QR Kiosk</span>
              </button>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="p-6 sm:p-10 lg:col-span-7">
            {/* Mode Switcher */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-slate-600 hover:text-[#111827]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-slate-600 hover:text-[#111827]'
                }`}
              >
                {hasAccounts ? 'Create Shop Account' : 'First-Time Admin Setup'}
              </button>
            </div>

            <h2 className="mt-5 text-xl font-extrabold text-[#111827]">
              {mode === 'login'
                ? 'Welcome back'
                : hasAccounts
                ? 'Register a new Xerox shop'
                : 'Set up your Shop Owner Login'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {mode === 'login'
                ? 'Enter your shopkeeper email and password to access the dashboard.'
                : hasAccounts
                ? 'Create a separate login with its own shop ID, QR standee, and queue.'
                : 'Claim this dashboard with your own email and password. Existing rates (₹2 B&W / ₹10 Color) are preserved.'}
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">Owner Name</span>
                    <div className="relative mt-1">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#e11d5a] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">Shop Name</span>
                    <div className="relative mt-1">
                      <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder="e.g. Samarth Print Shop"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#e11d5a] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </label>
                </div>
              )}

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Email Address</span>
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#e11d5a] focus:bg-white focus:outline-none"
                  />
                </div>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Password</span>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-10 text-sm text-slate-900 focus:border-[#e11d5a] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              {mode === 'register' && (
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    Shop UPI ID <span className="font-normal text-slate-400">(optional)</span>
                  </span>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourshop@okaxis"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#e11d5a] focus:bg-white focus:outline-none"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e11d5a] px-5 py-3 text-sm font-bold text-white hover:bg-[#c8154e] transition-colors disabled:opacity-60"
              >
                <span>
                  {submitting
                    ? mode === 'login'
                      ? 'Signing In...'
                      : 'Creating Account...'
                    : mode === 'login'
                    ? 'Sign In to Dashboard'
                    : hasAccounts
                    ? 'Create Shop Account'
                    : 'Claim Shop & Open Dashboard'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
