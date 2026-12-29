import { FormEvent, useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';

export function LoginView() {
  const { signInWithGoogle, signInWithIdPassword, signingIn, authError, clearAuthError } =
    useAuth();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await signInWithIdPassword(loginId, password);
  };

  return (
    <div className="min-h-screen bg-[#0F172A] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[420px]">
        {/* Compact brand header */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-amber-600/20 border border-amber-500/30 text-amber-400 mb-3.5">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">SiteLedger</h1>
          <p className="text-sm text-slate-400 mt-1">
            Daily Labour Report & Contractor Billing
          </p>
        </div>

        {/* Single Centered Login Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-7 sm:p-8 shadow-xl shadow-slate-950/25">
          <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold uppercase tracking-wider mb-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Authorized Access Only</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight mb-1">
            Sign in
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            Enter your User ID and password provided by the admin.
          </p>

          {authError && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 leading-snug">
              {authError}
            </div>
          )}

          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
            <div>
              <label
                htmlFor="login-id"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                User ID or Email
              </label>
              <input
                id="login-id"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoFocus
                spellCheck={false}
                value={loginId}
                onChange={(e) => {
                  setLoginId(e.target.value);
                  if (authError) clearAuthError();
                }}
                placeholder="Enter User ID or email"
                required
                className="w-full h-11 px-3.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 font-mono placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError) clearAuthError();
                  }}
                  placeholder="Enter password"
                  required
                  className="w-full h-11 pl-3.5 pr-11 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full h-11 flex items-center justify-center gap-2 px-5 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>{signingIn ? 'Signing in...' : 'Sign In'}</span>
              {!signingIn && <ArrowRight className="w-4 h-4 ml-auto" />}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 space-y-3">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="w-full h-10 flex items-center justify-center gap-2 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.04 3.06v2.54h3.3c1.93-1.78 3.05-4.4 3.05-7.53 0-.62-.06-1.22-.16-1.8z"
                />
                <path
                  fill="#34A853"
                  d="M12.17 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.54c-.91.61-2.08.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H3.02v2.62A10 10 0 0 0 12.17 22z"
                />
                <path
                  fill="#FBBC05"
                  d="M6.43 13.75a5.98 5.98 0 0 1 0-3.82V7.31H3.02a10 10 0 0 0 0 9.06l3.41-2.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12.17 5.71c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.24 2.66 14.93 1.68 12.17 1.68a10 10 0 0 0-9.15 5.63l3.41 2.62c.81-2.42 3.07-4.22 5.74-4.22z"
                />
              </svg>
              <span>Owner / Admin Google Sign-In</span>
            </button>
            <PWAInstallButton variant="sidebar" />
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 mt-5">
          No public sign-up. Contact the billing admin for your ID & password.
        </p>
      </div>
    </div>
  );
}
