import { useEffect, useState } from 'react';
import {
  Store,
  AlertCircle,
  ArrowLeft,
  Mail,
  Lock,
  KeyRound,
  CheckCircle2,
  Send,
  RefreshCw,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';
import { KasaQrLogo } from './KasaQrLogo';
import type { EmailPasswordAuthResult, PendingEmailLinkInfo } from '../hooks/useLiveOrders';
import type { AuthSession } from '../types/order';

type LoginMethod = 'password' | 'otp';

interface RestroAdminLoginViewProps {
  restaurantName: string;
  restaurantSlug: string;
  defaultRestaurantId: string;
  notFoundSlug?: string | null;
  pendingEmailLinkInfo?: PendingEmailLinkInfo | null;
  onEmailPasswordSignIn: (input: {
    email: string;
    password: string;
    role: 'restro_admin';
    restaurantId?: string;
    isRegister?: boolean;
  }) => Promise<EmailPasswordAuthResult>;
  onVerifyEmailContinue: (input: {
    role: 'restro_admin';
    restaurantId?: string;
  }) => Promise<AuthSession>;
  onResendVerification: (role: 'restro_admin', restaurantId?: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onSendEmailOtp: (input: {
    email: string;
    role: 'restro_admin';
    restaurantId?: string;
  }) => Promise<{ usedFallbackDomain?: boolean } | void>;
  onCompleteEmailOtp: (input: {
    email: string;
    codeOrLink: string;
    role: 'restro_admin';
    restaurantId?: string;
  }) => Promise<AuthSession>;
  onClearPendingEmailLink?: () => void;
  onGoogleSignIn: (input: {
    role: 'restro_admin';
    restaurantId?: string;
  }) => Promise<AuthSession>;
  onSuccess: (session: AuthSession) => void;
  onExit: () => void;
}

function mapAuthError(err: unknown): {
  message: string;
  setupLink?: { href: string; label: string };
} {
  const raw = err instanceof Error ? err.message : 'Unable to sign in.';
  if (raw.includes('auth/operation-not-allowed')) {
    return {
      message:
        'Email/Password or Email Link sign-in is not enabled yet in Firebase Console. Enable both toggles under Authentication → Sign-in method → Email/Password.',
      setupLink: {
        href: `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`,
        label: 'Open Firebase Sign-in Method Settings →',
      },
    };
  }
  if (
    raw.includes('auth/unauthorized-domain') ||
    raw.includes('auth/unauthorized-continue-uri')
  ) {
    return {
      message: `Add "${window.location.hostname}" to Firebase Authorized Domains so email links and login work directly on this URL.`,
      setupLink: {
        href: `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`,
        label: 'Open Firebase Authorized Domains Settings →',
      },
    };
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return {
      message:
        'Incorrect email or password. If this is your first login with this email, switch to "First time? Set Password" or use the Email OTP tab.',
    };
  }
  if (raw.includes('auth/user-not-found')) {
    return {
      message:
        'No password has been set for this email yet. Click "First time? Set Password" or sign in with Email OTP.',
    };
  }
  if (raw.includes('auth/email-already-in-use')) {
    return {
      message:
        'This email already has a password set. Switch to "Sign In" or click "Forgot Password".',
    };
  }
  if (raw.includes('auth/invalid-action-code') || raw.includes('auth/expired-action-code')) {
    return {
      message: 'This one-time email link/code has expired or was already used. Request a fresh OTP.',
    };
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return { message: 'Sign-in popup was closed. Try again when ready.' };
  }
  return { message: raw };
}

export function RestroAdminLoginView({
  restaurantName,
  restaurantSlug,
  defaultRestaurantId,
  notFoundSlug,
  pendingEmailLinkInfo,
  onEmailPasswordSignIn,
  onVerifyEmailContinue,
  onResendVerification,
  onSendPasswordReset,
  onSendEmailOtp,
  onCompleteEmailOtp,
  onClearPendingEmailLink,
  onGoogleSignIn,
  onSuccess,
  onExit,
}: RestroAdminLoginViewProps) {
  const [method, setMethod] = useState<LoginMethod>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [awaitingEmailVerification, setAwaitingEmailVerification] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [setupLink, setSetupLink] = useState<{ href: string; label: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setError(null);
    setSetupLink(null);
    setNotice(null);
    if (pendingEmailLinkInfo && pendingEmailLinkInfo.role === 'restro_admin') {
      setMethod('otp');
      setOtpSent(true);
      setOtpInput(pendingEmailLinkInfo.href);
      if (pendingEmailLinkInfo.suggestedEmail) {
        setEmail(pendingEmailLinkInfo.suggestedEmail);
      }
      setNotice('Confirm your registered email address below to complete sign-in.');
    }
  }, [pendingEmailLinkInfo, defaultRestaurantId]);

  const resetFeedback = () => {
    setError(null);
    setSetupLink(null);
    setNotice(null);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setBusy(true);
    try {
      const result = await onEmailPasswordSignIn({
        email,
        password,
        role: 'restro_admin',
        restaurantId: defaultRestaurantId,
        isRegister: isRegisterMode,
      });
      if (result.status === 'authenticated') {
        onSuccess(result.session);
      } else {
        setAwaitingEmailVerification(true);
        setNotice(
          `Verification link sent to ${result.email}. Open your email, verify your address, then tap "I've Verified — Continue".`
        );
      }
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyContinue = async () => {
    resetFeedback();
    setBusy(true);
    try {
      const session = await onVerifyEmailContinue({
        role: 'restro_admin',
        restaurantId: defaultRestaurantId,
      });
      setAwaitingEmailVerification(false);
      onSuccess(session);
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerify = async () => {
    resetFeedback();
    setBusy(true);
    try {
      await onResendVerification('restro_admin', defaultRestaurantId);
      setNotice('Fresh verification email sent. Check your inbox or spam folder.');
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    resetFeedback();
    if (!email.trim()) {
      setError('Enter your registered email ID above first, then click Forgot Password.');
      return;
    }
    setBusy(true);
    try {
      await onSendPasswordReset(email);
      setNotice(`Password reset link sent to ${email.trim().toLowerCase()}.`);
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setBusy(true);
    try {
      const result = await onSendEmailOtp({
        email,
        role: 'restro_admin',
        restaurantId: defaultRestaurantId,
      });
      setOtpSent(true);
      if (result && result.usedFallbackDomain) {
        setNotice(
          `One-time sign-in link sent to ${email.trim().toLowerCase()}. Copy the sign-in link from your email and paste it into the box below to sign in immediately.`
        );
      } else {
        setNotice(
          `One-time sign-in link sent to ${email.trim().toLowerCase()}. Click the link in your email to log in automatically, or paste the link/code below.`
        );
      }
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setBusy(true);
    try {
      const session = await onCompleteEmailOtp({
        email,
        codeOrLink: otpInput,
        role: 'restro_admin',
        restaurantId: defaultRestaurantId,
      });
      onClearPendingEmailLink?.();
      onSuccess(session);
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    resetFeedback();
    setBusy(true);
    try {
      const session = await onGoogleSignIn({
        role: 'restro_admin',
        restaurantId: defaultRestaurantId,
      });
      onSuccess(session);
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F7F7F5] text-[#141413] flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md mx-auto space-y-5">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-[#575752] hover:text-[#141413] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {notFoundSlug ? 'Storefront' : `${restaurantName} Menu`}
        </button>

        <div className="rounded-2xl bg-white border border-[#E5E5E0] p-5 sm:p-8 shadow-xs space-y-5">
          <div className="space-y-3">
            <KasaQrLogo tone="light" size="md" />
            <div>
              <p className="text-xs font-medium text-[#166534] flex items-center gap-1.5 break-all">
                <Store className="w-4 h-4 shrink-0" />
                <span>
                  {notFoundSlug
                    ? 'Partner Portal'
                    : `${restaurantName} · /${restaurantSlug}/login`}
                </span>
              </p>
              <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
                Restaurant Admin &amp; Chef Login
              </h1>
              <p className="mt-1.5 text-xs text-[#575752] leading-relaxed">
                Dedicated partner login for authorized owners, managers, and kitchen chefs. Customers
                do not need to log in to browse or order.
              </p>
            </div>
          </div>

          {notFoundSlug ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  No restaurant matches the username <strong>{notFoundSlug}</strong>. Check the
                  outlet username with your Super Admin and open{' '}
                  <span className="font-mono">/&lt;username&gt;/login</span>.
                </span>
              </div>
              <button
                type="button"
                onClick={onExit}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] text-white text-sm font-semibold cursor-pointer"
              >
                Return to Public Menu
              </button>
            </div>
          ) : (
            <>
              {/* Method Switcher: Password vs Email OTP */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F2F2EE]">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('password');
                    setAwaitingEmailVerification(false);
                    resetFeedback();
                  }}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    method === 'password'
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('otp');
                    setAwaitingEmailVerification(false);
                    resetFeedback();
                  }}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    method === 'otp'
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  Email OTP
                </button>
              </div>

              {notice && (
                <div
                  role="status"
                  className="p-3.5 rounded-xl bg-[#166534]/10 border border-[#166534]/25 text-xs text-[#14532D] flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#166534]" />
                  <span>{notice}</span>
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
                  {setupLink && (
                    <a
                      href={setupLink.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block font-semibold underline text-[#991B1B]"
                    >
                      {setupLink.label}
                    </a>
                  )}
                </div>
              )}

              {/* TAB 1: EMAIL & PASSWORD */}
              {method === 'password' && !awaitingEmailVerification && (
                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="restro-login-email"
                      className="block text-xs font-medium text-[#575752] mb-1.5"
                    >
                      Registered Admin / Chef Email ID
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#8E8E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="restro-login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@restaurant.com"
                        className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-base sm:text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="restro-login-password"
                        className="block text-xs font-medium text-[#575752]"
                      >
                        {isRegisterMode ? 'Create Password (min 6 chars)' : 'Password'}
                      </label>
                      {!isRegisterMode && (
                        <button
                          type="button"
                          onClick={handleForgotPassword}
                          className="text-xs font-semibold text-[#166534] hover:underline cursor-pointer py-1"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#8E8E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="restro-login-password"
                        type="password"
                        required
                        minLength={6}
                        autoComplete={isRegisterMode ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-base sm:text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {busy
                      ? 'Please wait...'
                      : isRegisterMode
                        ? 'Set Password & Verify Email'
                        : 'Sign In to Kitchen & Admin'}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRegisterMode((v) => !v);
                        resetFeedback();
                      }}
                      className="min-h-[40px] px-2 text-xs font-medium text-[#575752] hover:text-[#141413] underline cursor-pointer"
                    >
                      {isRegisterMode
                        ? 'Already have a password? Sign in'
                        : 'First time logging in? Set a password for your registered email'}
                    </button>
                  </div>
                </form>
              )}

              {/* EMAIL VERIFICATION STEP */}
              {method === 'password' && awaitingEmailVerification && (
                <div className="space-y-4">
                  <p className="text-xs text-[#575752] leading-relaxed">
                    Click the verification link sent to{' '}
                    <strong className="text-[#141413]">{email}</strong>, then tap the button below
                    to enter your Restaurant Admin panel.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleVerifyContinue}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    {busy ? 'Checking Verification...' : "I've Verified — Continue"}
                  </button>
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendVerify}
                      className="min-h-[40px] font-semibold text-[#166534] hover:underline cursor-pointer"
                    >
                      Resend verification email
                    </button>
                    <button
                      type="button"
                      onClick={() => setAwaitingEmailVerification(false)}
                      className="min-h-[40px] text-[#575752] hover:text-[#141413] cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: EMAIL OTP / ONE-TIME VERIFICATION LINK */}
              {method === 'otp' && (
                <div className="space-y-4">
                  <form onSubmit={handleSendOtp} className="space-y-3">
                    <div>
                      <label
                        htmlFor="restro-otp-email"
                        className="block text-xs font-medium text-[#575752] mb-1.5"
                      >
                        Registered Admin / Chef Email ID
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#8E8E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="restro-otp-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="admin@restaurant.com"
                          className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-base sm:text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      {busy
                        ? 'Sending Email OTP...'
                        : otpSent
                          ? 'Resend Email OTP / Sign-In Link'
                          : 'Send OTP / Sign-In Link to Email'}
                    </button>
                  </form>

                  {otpSent && (
                    <form
                      onSubmit={handleVerifyOtp}
                      className="pt-4 border-t border-[#ECECE7] space-y-3"
                    >
                      <div>
                        <label
                          htmlFor="restro-otp-code"
                          className="block text-xs font-medium text-[#575752] mb-1.5"
                        >
                          Paste Verification Link or One-Time Code from Email
                        </label>
                        <input
                          id="restro-otp-code"
                          type="text"
                          required
                          value={otpInput}
                          onChange={(e) => setOtpInput(e.target.value)}
                          placeholder="Paste link or oobCode from your email..."
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-base sm:text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-[#6B6B65]">
                          Opening the email link on this phone signs you in automatically — or paste
                          it above if you opened the email on another device.
                        </p>
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[46px] px-4 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                      >
                        {busy ? 'Verifying...' : 'Verify OTP & Sign In'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Secondary Google Option */}
              <div className="pt-2 space-y-3">
                <div className="relative flex items-center">
                  <div className="flex-1 border-t border-[#ECECE7]" />
                  <span className="px-3 text-[11px] text-[#8E8E87]">or</span>
                  <div className="flex-1 border-t border-[#ECECE7]" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleLogin}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] disabled:opacity-60 text-[#141413] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.66 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.01.77 3.7 1.43l2.52-2.43C16.78 4.18 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.26s4.01 8.96 8.97 8.96c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.35z"
                    />
                  </svg>
                  Continue with Google Account
                </button>
              </div>
            </>
          )}
        </div>

        <p className="text-center text-xs text-[#6B6B65]">
          Design and maintained by{' '}
          <a
            href="https://mahishika.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#141413] hover:text-[#166534] underline-offset-4 hover:underline transition-colors"
          >
            @mahishika.digital
          </a>
        </p>
      </div>
    </div>
  );
}
