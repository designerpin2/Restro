import { useState } from 'react';
import { ShieldCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';
import type { AuthSession } from '../types/order';

interface SuperAdminLoginViewProps {
  onGoogleSignIn: (input: { role: 'super_admin' }) => Promise<AuthSession>;
  onSuccess: (session: AuthSession) => void;
  onExit: () => void;
}

export function SuperAdminLoginView({
  onGoogleSignIn,
  onSuccess,
  onExit,
}: SuperAdminLoginViewProps) {
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setUnauthorizedHost(null);
    setBusy(true);
    try {
      const session = await onGoogleSignIn({ role: 'super_admin' });
      onSuccess(session);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to verify Super Admin access.';
      if (raw.includes('auth/unauthorized-domain')) {
        setUnauthorizedHost(window.location.hostname);
        setError(
          `Add "${window.location.hostname}" to Firebase Authorized Domains so Google Sign-In works on this URL.`
        );
      } else if (raw.includes('auth/popup-closed-by-user')) {
        setError('Sign-in popup was closed. Click below to try again.');
      } else {
        setError(raw);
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
              Super Admin Sign In
            </h1>
            <p className="mt-1.5 text-xs text-[#A3A6A1] leading-relaxed">
              Sign in with your verified platform owner Google account to switch across all
              onboarded restaurants, oversee every live kitchen queue, and inspect platform-wide
              Day/Week/Month/Quarter/Year sales reports.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#450A0A] border border-[#7F1D1D] text-xs text-[#FCA5A5] space-y-2"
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
                  className="inline-block font-semibold underline text-white"
                >
                  Open Firebase Authorized Domains Settings →
                </a>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.66 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.01.77 3.7 1.43l2.52-2.43C16.78 4.18 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.26s4.01 8.96 8.97 8.96c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.35z"
              />
            </svg>
            {busy ? 'Verifying Super Admin...' : 'Sign In with Google'}
          </button>
        </div>
      </div>
    </div>
  );
}
