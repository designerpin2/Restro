import { useEffect, useState } from 'react';
import { X, Lock, Store, AlertCircle, ShieldCheck } from 'lucide-react';
import type { AuthSession, AuthStatus, Restaurant } from '../types/order';

interface AuthLoginModalProps {
  isOpen: boolean;
  restaurants: Restaurant[];
  defaultRestaurantId: string;
  authStatus: AuthStatus;
  authStatusLoaded: boolean;
  onRefreshAuthStatus: () => Promise<void>;
  onClaim: (input: {
    role: 'restro_admin';
    password: string;
    restaurantId?: string;
  }) => Promise<AuthSession>;
  onLogin: (input: {
    role: 'restro_admin';
    password: string;
    restaurantId?: string;
  }) => Promise<AuthSession>;
  onSuccess: (session: AuthSession) => void;
  onClose: () => void;
}

export function AuthLoginModal({
  isOpen,
  restaurants,
  defaultRestaurantId,
  authStatus,
  authStatusLoaded,
  onRefreshAuthStatus,
  onClaim,
  onLogin,
  onSuccess,
  onClose,
}: AuthLoginModalProps) {
  const [selectedRestroId, setSelectedRestroId] = useState(
    defaultRestaurantId || restaurants[0]?.id || 'swad-41'
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forceLoginMode, setForceLoginMode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (defaultRestaurantId) {
      setSelectedRestroId(defaultRestaurantId);
    }
  }, [defaultRestaurantId]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setNotice(null);
      setForceLoginMode(false);
      void onRefreshAuthStatus();
    }
  }, [isOpen, onRefreshAuthStatus]);

  if (!isOpen) return null;

  const isFirstRun = authStatusLoaded && !authStatus.restroAdminConfigured && !forceLoginMode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (isFirstRun && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const session = isFirstRun
        ? await onClaim({
            role: 'restro_admin',
            password,
            restaurantId: selectedRestroId,
          })
        : await onLogin({
            role: 'restro_admin',
            password,
            restaurantId: selectedRestroId,
          });
      setPassword('');
      setConfirmPassword('');
      onSuccess(session);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sign in.';
      // If server reports password is already configured (409), switch cleanly into Sign In mode
      if (isFirstRun && message.toLowerCase().includes('already')) {
        setForceLoginMode(true);
        setConfirmPassword('');
        setNotice('An admin password is already configured for this portal. Enter your password below to sign in.');
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restro-login-heading"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E5E0] shadow-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-[#ECECE7] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#166534] flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5" />
              Restaurant Partner Portal
            </p>
            <h2
              id="restro-login-heading"
              className="mt-1 font-display text-2xl font-semibold text-[#141413]"
            >
              {!authStatusLoaded
                ? 'Restaurant Admin Login'
                : isFirstRun
                  ? 'Set Up Restaurant Admin'
                  : 'Restaurant Admin Login'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#575752] hover:text-[#141413] hover:bg-[#F2F2EE] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!authStatusLoaded ? (
          <div className="p-8 text-center text-sm text-[#575752]">
            Checking restaurant portal status...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {isFirstRun && (
              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0] text-xs text-[#575752] leading-relaxed flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
                <span>
                  First-time setup: create a secure Restaurant Admin password (at least 6
                  characters) to unlock Kitchen management, live menu editing, and P&amp;L reports.
                </span>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed"
              >
                {notice}
              </div>
            )}

            <div>
              <label
                htmlFor="login-outlet"
                className="block text-xs font-medium text-[#575752] mb-1.5"
              >
                Select Restaurant Outlet
              </label>
              <select
                id="login-outlet"
                value={selectedRestroId}
                onChange={(e) => setSelectedRestroId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm font-semibold text-[#141413] focus:border-[#166534] focus:outline-none"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="restro-password"
                className="block text-xs font-medium text-[#575752] mb-1.5"
              >
                {isFirstRun ? 'Create Admin Password' : 'Admin Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8E8E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="restro-password"
                  type="password"
                  required
                  autoFocus
                  autoComplete={isFirstRun ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isFirstRun ? 'Minimum 6 characters' : 'Enter admin password'}
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                />
              </div>
            </div>

            {isFirstRun && (
              <div>
                <label
                  htmlFor="restro-password-confirm"
                  className="block text-xs font-medium text-[#575752] mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8E8E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="restro-password-confirm"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {busy
                ? isFirstRun
                  ? 'Saving & Signing In...'
                  : 'Signing In...'
                : isFirstRun
                  ? 'Set Password & Enter Kitchen Admin'
                  : 'Sign In to Restaurant Admin'}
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
                  className="text-xs font-medium text-[#166534] hover:underline cursor-pointer"
                >
                  Already have a password? Sign in instead
                </button>
              </div>
            )}

            <p className="text-[11px] text-[#6B6B65] text-center leading-relaxed">
              Manage kitchen tickets, customize menu dishes, and review Day/Week/Month/Quarter/Year
              P&amp;L reports.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
