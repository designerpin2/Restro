import { useEffect, useState } from 'react';
import { X, Store, AlertCircle, ShieldCheck } from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';
import type { AuthSession, Restaurant } from '../types/order';

interface AuthLoginModalProps {
  isOpen: boolean;
  restaurants: Restaurant[];
  defaultRestaurantId: string;
  onGoogleSignIn: (input: {
    role: 'restro_admin';
    restaurantId?: string;
  }) => Promise<AuthSession>;
  onSuccess: (session: AuthSession) => void;
  onClose: () => void;
}

export function AuthLoginModal({
  isOpen,
  restaurants,
  defaultRestaurantId,
  onGoogleSignIn,
  onSuccess,
  onClose,
}: AuthLoginModalProps) {
  const [selectedRestroId, setSelectedRestroId] = useState(
    defaultRestaurantId || restaurants[0]?.id || 'swad-41'
  );
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (defaultRestaurantId) {
      setSelectedRestroId(defaultRestaurantId);
    }
  }, [defaultRestaurantId]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setUnauthorizedHost(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setError(null);
    setUnauthorizedHost(null);
    setBusy(true);
    try {
      const session = await onGoogleSignIn({
        role: 'restro_admin',
        restaurantId: selectedRestroId,
      });
      onSuccess(session);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (raw.includes('auth/unauthorized-domain')) {
        setUnauthorizedHost(window.location.hostname);
        setError(
          `Add "${window.location.hostname}" to Firebase Authorized Domains so Google Sign-In works on this URL.`
        );
      } else if (raw.includes('auth/popup-closed-by-user')) {
        setError('Sign-in popup was closed. Tap the button again to continue.');
      } else {
        setError(raw);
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
              Restaurant Admin Login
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

        <div className="p-6 space-y-5">
          <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0] text-xs text-[#575752] leading-relaxed flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
            <span>
              Sign in with your verified Google account to receive live cross-device mobile QR
              orders, manage the 4-stage kitchen board, edit menu items, and view daily P&amp;L.
            </span>
          </div>

          {restaurants.length > 0 && (
            <div>
              <label
                htmlFor="login-outlet"
                className="block text-xs font-medium text-[#575752] mb-1.5"
              >
                Restaurant Outlet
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
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {unauthorizedHost && (
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block font-semibold underline text-[#991B1B]"
                >
                  Open Firebase Authorized Domains Settings →
                </a>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleLogin}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.66 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.01.77 3.7 1.43l2.52-2.43C16.78 4.18 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.26s4.01 8.96 8.97 8.96c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.35z"
              />
            </svg>
            {busy ? 'Signing in with Google...' : 'Continue with Google'}
          </button>

          <p className="text-[11px] text-[#6B6B65] text-center leading-relaxed">
            Real-time Cloud Firestore sync active across mobile QR scans and kitchen screens.
          </p>
        </div>
      </div>
    </div>
  );
}
