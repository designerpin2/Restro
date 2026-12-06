import { useEffect, useState } from 'react';
import { ShieldCheck, Lock, AlertCircle, ArrowLeft } from 'lucide-react';
import type { AuthSession, AuthStatus } from '../types/order';

interface SuperAdminLoginViewProps {
  authStatus: AuthStatus;
  authStatusLoaded: boolean;
  onRefreshAuthStatus: () => Promise<void>;
  onClaim: (input: { role: 'super_admin'; password: string }) => Promise<AuthSession>;
  onLogin: (input: { role: 'super_admin'; password: string }) => Promise<AuthSession>;
  onSuccess: (session: AuthSession) => void;
  onExit: () => void;
}

export function SuperAdminLoginView({
  authStatus,
  authStatusLoaded,
  onRefreshAuthStatus,
  onClaim,
  onLogin,
  onSuccess,
  onExit,
}: SuperAdminLoginViewProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forceLoginMode, setForceLoginMode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void onRefreshAuthStatus();
  }, [onRefreshAuthStatus]);

  const isFirstRun = authStatusLoaded && !authStatus.superAdminConfigured && !forceLoginMode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (isFirstRun && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const session = isFirstRun
        ? await onClaim({ role: 'super_admin', password })
        : await onLogin({ role: 'super_admin', password });
      setPassword('');
      setConfirmPassword('');
      onSuccess(session);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to verify Super Admin access.';
      if (isFirstRun && message.toLowerCase().includes('already')) {
        setForceLoginMode(true);
        setConfirmPassword('');
        setNotice('Super Admin password is already configured. Enter it below to sign in.');
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#121312] text-[#F3F3EF] flex flex-col justify-center px-4 py-12">
      <div className="w-full max-w-md mx-auto space-y-6">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A3A6A1] hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Return to Public Storefront
        </button>

        <div className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#86EFAC] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Restricted Platform Route · /super-admin-login
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-white">
              {!authStatusLoaded
                ? 'Super Admin Sign In'
                : isFirstRun
                  ? 'Initialize Super Admin'
                  : 'Super Admin Sign In'}
            </h1>
            <p className="mt-1.5 text-xs text-[#A3A6A1] leading-relaxed">
              Manage all onboarded restaurants, live multi-kitchen queues, and platform-wide
              Day/Week/Month/Quarter/Year sales reports.
            </p>
          </div>

          {!authStatusLoaded ? (
            <p className="py-6 text-center text-xs text-[#A3A6A1]">Checking portal status...</p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {isFirstRun && (
                <div className="p-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-xs text-[#D4D6D2] leading-relaxed">
                  No Super Admin password is set yet. Create a strong password (minimum 6
                  characters) to claim this platform console.
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-[#14532D]/40 border border-[#166534] text-xs text-[#86EFAC]"
                >
                  {notice}
                </div>
              )}

              <div>
                <label
                  htmlFor="super-admin-password"
                  className="block text-xs font-medium text-[#B6B9B4] mb-1.5"
                >
                  {isFirstRun ? 'Create Super Admin Password' : 'Super Admin Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#838781] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="super-admin-password"
                    type="password"
                    required
                    autoFocus
                    autoComplete={isFirstRun ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      isFirstRun ? 'Minimum 6 characters' : 'Enter Super Admin password'
                    }
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#2D302D] bg-[#121312] text-sm text-white placeholder:text-[#6B6F6A] focus:border-[#86EFAC] focus:outline-none"
                  />
                </div>
              </div>

              {isFirstRun && (
                <div>
                  <label
                    htmlFor="super-admin-confirm"
                    className="block text-xs font-medium text-[#B6B9B4] mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#838781] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="super-admin-confirm"
                      type="password"
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#2D302D] bg-[#121312] text-sm text-white placeholder:text-[#6B6F6A] focus:border-[#86EFAC] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#450A0A] border border-[#7F1D1D] text-xs text-[#FCA5A5] flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-xl bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {busy
                  ? 'Verifying...'
                  : isFirstRun
                    ? 'Claim Super Admin Access'
                    : 'Sign In to Command Center'}
              </button>

              {isFirstRun && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setForceLoginMode(true);
                      setError(null);
                      setConfirmPassword('');
                    }}
                    className="text-xs font-medium text-[#86EFAC] hover:underline cursor-pointer"
                  >
                    Already configured? Sign in instead
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
