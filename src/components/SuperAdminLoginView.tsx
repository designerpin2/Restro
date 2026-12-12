import { useEffect, useState } from 'react';
import {
  ShieldCheck,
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

interface SuperAdminLoginViewProps {
  pendingEmailLinkInfo?: PendingEmailLinkInfo | null;
  onEmailPasswordSignIn: (input: {
    email: string;
    password: string;
    role: 'super_admin';
    isRegister?: boolean;
  }) => Promise<EmailPasswordAuthResult>;
  onVerifyEmailContinue: (input: { role: 'super_admin' }) => Promise<AuthSession>;
  onResendVerification: (role: 'super_admin') => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onSendEmailOtp: (input: {
    email: string;
    role: 'super_admin';
  }) => Promise<{ usedFallbackDomain?: boolean } | void>;
  onCompleteEmailOtp: (input: {
    email: string;
    codeOrLink: string;
    role: 'super_admin';
  }) => Promise<AuthSession>;
  onClearPendingEmailLink?: () => void;
  onGoogleSignIn: (input: { role: 'super_admin' }) => Promise<AuthSession>;
  onSuccess: (session: AuthSession) => void;
  onExit: () => void;
}

function mapSuperAuthError(err: unknown): {
  message: string;
  setupLink?: { href: string; label: string };
} {
  const raw = err instanceof Error ? err.message : 'Unable to verify Super Admin access.';
  if (raw.includes('auth/operation-not-allowed')) {
    return {
      message:
        'Enable "Email/Password" and "Email link (passwordless sign-in)" under Firebase Console → Authentication → Sign-in method.',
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
      message: `Add "${window.location.hostname}" to Firebase Authorized Domains so sign-in links work directly on this URL.`,
      setupLink: {
        href: `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`,
        label: 'Open Firebase Authorized Domains Settings →',
      },
    };
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return {
      message:
        'Incorrect email or password. Use "First time? Set Password" or switch to the Email OTP tab.',
    };
  }
  if (raw.includes('auth/user-not-found')) {
    return {
      message:
        'No password has been created for this email yet. Click "First time? Set Password" or use Email OTP.',
    };
  }
  if (raw.includes('auth/email-already-in-use')) {
    return {
      message: 'This email already has a password. Switch to Sign In or click Forgot Password.',
    };
  }
  if (raw.includes('auth/invalid-action-code') || raw.includes('auth/expired-action-code')) {
    return {
      message: 'This one-time verification link/code has expired or was already used. Send a fresh OTP.',
    };
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return { message: 'Sign-in popup was closed. Click below to try again.' };
  }
  return { message: raw };
}

export function SuperAdminLoginView({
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
}: SuperAdminLoginViewProps) {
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
    if (pendingEmailLinkInfo && pendingEmailLinkInfo.role === 'super_admin') {
      setMethod('otp');
      setOtpSent(true);
      setOtpInput(pendingEmailLinkInfo.href);
      if (pendingEmailLinkInfo.suggestedEmail) {
        setEmail(pendingEmailLinkInfo.suggestedEmail);
      }
      setNotice('Confirm your Super Admin email address below to finish sign-in.');
    }
  }, [pendingEmailLinkInfo]);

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
        role: 'super_admin',
        isRegister: isRegisterMode,
      });
      if (result.status === 'authenticated') {
        onSuccess(result.session);
      } else {
        setAwaitingEmailVerification(true);
        setNotice(
          `Verification link sent to ${result.email}. Verify your email from your inbox, then click "I've Verified — Continue".`
        );
      }
    } catch (err) {
      const mapped = mapSuperAuthError(err);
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
      const session = await onVerifyEmailContinue({ role: 'super_admin' });
      setAwaitingEmailVerification(false);
      onSuccess(session);
    } catch (err) {
      const mapped = mapSuperAuthError(err);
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
      await onResendVerification('super_admin');
      setNotice('Fresh verification email sent. Check your inbox.');
    } catch (err) {
      const mapped = mapSuperAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    resetFeedback();
    if (!email.trim()) {
      setError('Enter your registered Super Admin email ID first.');
      return;
    }
    setBusy(true);
    try {
      await onSendPasswordReset(email);
      setNotice(`Password reset link sent to ${email.trim().toLowerCase()}.`);
    } catch (err) {
      const mapped = mapSuperAuthError(err);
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
      const result = await onSendEmailOtp({ email, role: 'super_admin' });
      setOtpSent(true);
      if (result && result.usedFallbackDomain) {
        setNotice(
          `One-time sign-in link sent to ${email.trim().toLowerCase()}. Copy the sign-in link from your email and paste it into the box below to sign in immediately.`
        );
      } else {
        setNotice(
          `One-time sign-in link sent to ${email.trim().toLowerCase()}. Click the link in your email or paste the code/link below.`
        );
      }
    } catch (err) {
      const mapped = mapSuperAuthError(err);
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
        role: 'super_admin',
      });
      onClearPendingEmailLink?.();
      onSuccess(session);
    } catch (err) {
      const mapped = mapSuperAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    resetFeedback();
    setBusy(true);
    try {
      const session = await onGoogleSignIn({ role: 'super_admin' });
      onSuccess(session);
    } catch (err) {
      const mapped = mapSuperAuthError(err);
      setError(mapped.message);
      setSetupLink(mapped.setupLink ?? null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#121312] text-[#F3F3EF] flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md mx-auto space-y-5">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-[#A3A6A1] hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Public Storefront
        </button>

        <div className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 sm:p-8 space-y-5">
          <div className="space-y-3">
            <KasaQrLogo tone="dark" size="md" />
            <div>
              <p className="text-xs font-medium text-[#86EFAC] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Restricted Platform Route · /super-admin-login
              </p>
              <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-white">
                Super Admin Sign In
              </h1>
              <p className="mt-1.5 text-xs text-[#A3A6A1] leading-relaxed">
                Sign in with your registered Super Admin email using either your password or a
                one-time verification link sent to your inbox.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#121312] border border-[#2A2D2A]">
            <button
              type="button"
              onClick={() => {
                setMethod('password');
                setAwaitingEmailVerification(false);
                resetFeedback();
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                method === 'password'
                  ? 'bg-[#262926] text-white'
                  : 'text-[#A3A6A1] hover:text-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Email &amp; Password
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod('otp');
                setAwaitingEmailVerification(false);
                resetFeedback();
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                method === 'otp'
                  ? 'bg-[#262926] text-white'
                  : 'text-[#A3A6A1] hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Email OTP
            </button>
          </div>

          {notice && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-[#14532D]/40 border border-[#166534] text-xs text-[#BBF7D0] flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#86EFAC]" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#450A0A] border border-[#7F1D1D] text-xs text-[#FCA5A5] space-y-2"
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
                  className="inline-block font-semibold underline text-white"
                >
                  {setupLink.label}
                </a>
              )}
            </div>
          )}

          {method === 'password' && !awaitingEmailVerification && (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="super-login-email"
                  className="block text-xs font-medium text-[#C2C5BF] mb-1.5"
                >
                  Super Admin Email ID
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#7D807B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="super-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@platform.com"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#2F332F] bg-[#121312] text-sm text-white placeholder:text-[#666964] focus:border-[#86EFAC] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="super-login-password"
                    className="block text-xs font-medium text-[#C2C5BF]"
                  >
                    {isRegisterMode ? 'Create Password (min 6 chars)' : 'Password'}
                  </label>
                  {!isRegisterMode && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-[11px] font-semibold text-[#86EFAC] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#7D807B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="super-login-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={isRegisterMode ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#2F332F] bg-[#121312] text-sm text-white placeholder:text-[#666964] focus:border-[#86EFAC] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {busy
                  ? 'Verifying...'
                  : isRegisterMode
                    ? 'Set Password & Verify Email'
                    : 'Sign In to Super Admin'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setIsRegisterMode((v) => !v);
                    resetFeedback();
                  }}
                  className="text-xs text-[#A3A6A1] hover:text-white underline cursor-pointer"
                >
                  {isRegisterMode
                    ? 'Already have a password? Sign in'
                    : 'First time? Set password for your Super Admin email'}
                </button>
              </div>
            </form>
          )}

          {method === 'password' && awaitingEmailVerification && (
            <div className="space-y-4">
              <p className="text-xs text-[#C2C5BF] leading-relaxed">
                Click the verification link sent to <strong className="text-white">{email}</strong>,
                then continue below.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleVerifyContinue}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#166534] hover:bg-[#15803D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {busy ? 'Checking Verification...' : "I've Verified — Continue"}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResendVerify}
                  className="font-semibold text-[#86EFAC] hover:underline cursor-pointer"
                >
                  Resend email
                </button>
                <button
                  type="button"
                  onClick={() => setAwaitingEmailVerification(false)}
                  className="text-[#A3A6A1] hover:text-white cursor-pointer"
                >
                  Back
                </button>
              </div>
            </div>
          )}

          {method === 'otp' && (
            <div className="space-y-4">
              <form onSubmit={handleSendOtp} className="space-y-3">
                <div>
                  <label
                    htmlFor="super-otp-email"
                    className="block text-xs font-medium text-[#C2C5BF] mb-1.5"
                  >
                    Super Admin Email ID
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#7D807B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="super-otp-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@platform.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#2F332F] bg-[#121312] text-sm text-white placeholder:text-[#666964] focus:border-[#86EFAC] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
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
                  className="pt-4 border-t border-[#2D302D] space-y-3"
                >
                  <div>
                    <label
                      htmlFor="super-otp-code"
                      className="block text-xs font-medium text-[#C2C5BF] mb-1.5"
                    >
                      Paste Verification Link or One-Time Code from Email
                    </label>
                    <input
                      id="super-otp-code"
                      type="text"
                      required
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      placeholder="Paste link or oobCode from your email..."
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2F332F] bg-[#121312] font-mono text-xs text-white placeholder:text-[#666964] focus:border-[#86EFAC] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#F3F3EF] hover:bg-white text-[#121312] text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Verify OTP & Enter Command Center'}
                  </button>
                </form>
              )}
            </div>
          )}

          <div className="pt-2 space-y-3">
            <div className="relative flex items-center">
              <div className="flex-1 border-t border-[#2D302D]" />
              <span className="px-3 text-[11px] text-[#7D807B]">or</span>
              <div className="flex-1 border-t border-[#2D302D]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[44px] px-4 rounded-xl border border-[#2F332F] bg-[#121312] hover:bg-[#232623] disabled:opacity-60 text-[#F3F3EF] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
        </div>

        <p className="text-center text-xs text-[#7D807B]">
          Design and maintained by{' '}
          <a
            href="https://mahishika.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#C8CBC5] hover:text-white underline-offset-4 hover:underline transition-colors"
          >
            @mahishika.digital
          </a>
        </p>
      </div>
    </div>
  );
}
