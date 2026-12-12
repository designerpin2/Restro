import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Rocket,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { getOnboardingTrackerUrl, LIVE_APP_URL } from '../firebase';
import { usePublicOnboardingTracker } from '../hooks/useOnboarding';
import {
  getChecklistProgress,
  ONBOARDING_CHECKLIST_STEPS,
  ONBOARDING_STAGE_MAP,
  ONBOARDING_STAGES,
} from '../utils/onboarding';
import { applyPageSeo } from '../utils/seoMeta';
import { KasaQrLogo } from './KasaQrLogo';

interface PublicOnboardingTrackerViewProps {
  trackingCode: string;
  onGoHome: () => void;
  onOpenLiveMenu?: (restaurantIdOrSlug: string) => void;
}

export function PublicOnboardingTrackerView({
  trackingCode,
  onGoHome,
}: PublicOnboardingTrackerViewProps) {
  const { tracker, loading, notFound } = usePublicOnboardingTracker(trackingCode);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const resolveNewTabHref = (canonicalUrl: string, relativePath: string): string => {
    if (typeof window === 'undefined') return canonicalUrl;
    const host = window.location.hostname.toLowerCase();
    if (host === 'kasaqr.in' || host === 'www.kasaqr.in') {
      return canonicalUrl;
    }
    return relativePath ? `${window.location.origin}${relativePath}` : canonicalUrl;
  };

  useEffect(() => {
    const label = tracker?.restaurantName
      ? `${tracker.restaurantName} Onboarding Status | KasaQR`
      : 'Restaurant Onboarding Status | KasaQR';
    applyPageSeo({
      title: label,
      description:
        'Track your live KasaQR restaurant onboarding progress, digital menu setup, and printable QR pack status.',
      canonicalUrl: getOnboardingTrackerUrl(trackingCode),
      ogType: 'website',
    });
  }, [trackingCode, tracker?.restaurantName]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  const progress = tracker ? getChecklistProgress(tracker.checklist) : null;
  const stageMeta = tracker
    ? ONBOARDING_STAGE_MAP[tracker.stage] ?? ONBOARDING_STAGES[0]
    : null;
  const trackerUrl = getOnboardingTrackerUrl(trackingCode);

  return (
    <div className="min-h-[100dvh] bg-[#FFFDF9] text-[#181512] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white/92 backdrop-blur-md border-b border-[#E5E5E0]">
        <div className="max-w-4xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2 cursor-pointer"
            aria-label="KasaQR Home"
          >
            <KasaQrLogo size="md" />
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[38px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-white text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to KasaQR
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-12 text-center text-sm text-[#575752] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#166534]" />
            Loading your live onboarding status...
          </div>
        ) : notFound || !tracker || !progress || !stageMeta ? (
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-8 sm:p-10 text-center space-y-4">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
              Onboarding tracker not found
            </h1>
            <p className="text-sm text-[#575752] max-w-md mx-auto">
              We couldn&apos;t find an active onboarding record for code{' '}
              <code className="font-mono bg-[#FAF9F7] px-1.5 py-0.5 rounded border border-[#E5E5E0]">
                {trackingCode}
              </code>
              . Double-check the link shared by the KasaQR team or submit a fresh request on our
              homepage.
            </p>
            <button
              type="button"
              onClick={onGoHome}
              className="min-h-[42px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              Visit kasaqr.in
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Hero Status Card */}
            <section className="bg-white rounded-3xl border border-[#E5E5E0] p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${stageMeta.badgeClass}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${stageMeta.dotClass}`} />
                      {stageMeta.customerLabel}
                    </span>
                    <span className="font-mono text-xs text-[#6B6B65]">#{tracker.trackingCode}</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[#141413]">
                    {tracker.restaurantName}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#575752]">
                    {tracker.city ? `${tracker.city} · ` : ''}
                    {tracker.serviceLayout}
                    {tracker.tables && tracker.tables !== 'N/A'
                      ? ` · ${tracker.tables} tables`
                      : ''}
                  </p>
                </div>

                <div className="sm:text-right shrink-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                    Setup Progress
                  </p>
                  <p className="font-mono tabular-nums text-3xl sm:text-4xl font-bold text-[#166534]">
                    {progress.percent}%
                  </p>
                  <p className="text-xs text-[#575752]">
                    {progress.completed} of {progress.total} milestones done
                  </p>
                </div>
              </div>

              {/* Visual Progress Bar */}
              <div className="space-y-2">
                <div className="h-3 rounded-full bg-[#ECECE7] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      tracker.stage === 'live' ? 'bg-[#166534]' : 'bg-[#EA580C]'
                    }`}
                    style={{ width: `${Math.max(8, progress.percent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#6B6B65]">
                  <span>Request Received</span>
                  <span>Live on kasaqr.in</span>
                </div>
              </div>

              {/* Latest Team Note */}
              {tracker.publicNote && (
                <div className="rounded-2xl border border-[#FED7AA] bg-[#FFF7ED] px-4 py-3.5 flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C]">
                      Latest Update from KasaQR Team
                    </p>
                    <p className="text-xs sm:text-sm text-[#181512] mt-0.5 leading-relaxed">
                      {tracker.publicNote}
                    </p>
                  </div>
                </div>
              )}

              {/* Live Links Banner once Onboarding is 100% Complete */}
              {(progress.percent === 100 || tracker.stage === 'live') && (() => {
                const slugOrId = tracker.linkedRestaurantSlug || tracker.linkedRestaurantId;
                const displayMenuUrl =
                  tracker.liveMenuUrl ||
                  (slugOrId ? `${LIVE_APP_URL}/${encodeURIComponent(slugOrId)}/menu` : '');
                const displayLoginUrl =
                  tracker.adminLoginUrl ||
                  (slugOrId ? `${LIVE_APP_URL}/${encodeURIComponent(slugOrId)}/login` : '');
                const openMenuHref = displayMenuUrl
                  ? resolveNewTabHref(
                      displayMenuUrl,
                      slugOrId ? `/${encodeURIComponent(slugOrId)}/menu` : ''
                    )
                  : '';
                const openLoginHref = displayLoginUrl
                  ? resolveNewTabHref(
                      displayLoginUrl,
                      slugOrId ? `/${encodeURIComponent(slugOrId)}/login` : ''
                    )
                  : '';

                return (
                  <div className="rounded-2xl border border-[#86EFAC] bg-[#F0FDF4] p-5 space-y-3.5">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#166534] text-white flex items-center justify-center shrink-0">
                        <Rocket className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="font-display text-lg sm:text-xl font-semibold text-[#14532D]">
                          Your Outlet is Live on kasaqr.in!
                        </h2>
                        <p className="text-xs sm:text-sm text-[#166534]">
                          Guests can scan and order at 0% commission right now.
                        </p>
                      </div>
                    </div>

                    {(displayMenuUrl || displayLoginUrl) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {displayMenuUrl && (
                          <div className="bg-white rounded-xl border border-[#BBF7D0] p-3.5 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#166534] inline-flex items-center gap-1.5">
                              <Store className="w-3.5 h-3.5" />
                              Live QR Menu URL
                            </p>
                            <p className="font-mono text-xs text-[#141413] break-all">
                              {displayMenuUrl}
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <a
                                href={openMenuHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[34px] px-3 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                Open Menu
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <button
                                type="button"
                                onClick={() => void handleCopy('menu-url', displayMenuUrl)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] text-xs font-semibold text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedKey === 'menu-url' ? (
                                  <Check className="w-3.5 h-3.5 text-[#166534]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5 text-[#6B6B65]" />
                                )}
                                {copiedKey === 'menu-url' ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          </div>
                        )}

                        {displayLoginUrl && (
                          <div className="bg-white rounded-xl border border-[#BBF7D0] p-3.5 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#166534] inline-flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Admin &amp; Kitchen Login
                            </p>
                            <p className="font-mono text-xs text-[#141413] break-all">
                              {displayLoginUrl}
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <a
                                href={openLoginHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[34px] px-3 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                Staff Login
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <button
                                type="button"
                                onClick={() => void handleCopy('login-url', displayLoginUrl)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] text-xs font-semibold text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedKey === 'login-url' ? (
                                  <Check className="w-3.5 h-3.5 text-[#166534]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5 text-[#6B6B65]" />
                                )}
                                {copiedKey === 'login-url' ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>

            {/* 5-Step Setup Timeline */}
            <section className="bg-white rounded-3xl border border-[#E5E5E0] p-6 sm:p-8 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413]">
                    Your 5-Step Go-Live Checklist
                  </h2>
                  <p className="text-xs sm:text-sm text-[#575752]">
                    This page updates live automatically as our team completes each step.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopy('self-link', trackerUrl)}
                  className="min-h-[36px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-white text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'self-link' ? (
                    <Check className="w-3.5 h-3.5 text-[#166534]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#6B6B65]" />
                  )}
                  {copiedKey === 'self-link' ? 'Copied Tracker Link' : 'Copy Tracker Link'}
                </button>
              </div>

              <ol className="space-y-3">
                {ONBOARDING_CHECKLIST_STEPS.map((step, index) => {
                  const done = Boolean(tracker.checklist[step.key]);
                  const firstPendingIdx = ONBOARDING_CHECKLIST_STEPS.findIndex(
                    (s) => !tracker.checklist[s.key]
                  );
                  const isNextUp = !done && index === firstPendingIdx;
                  return (
                    <li
                      key={step.key}
                      className={`rounded-2xl border p-4 flex items-start gap-3.5 transition-colors ${
                        done
                          ? 'bg-[#F0FDF4]/70 border-[#BBF7D0]'
                          : isNextUp
                            ? 'bg-[#FFF7ED] border-[#FED7AA]'
                            : 'bg-[#FAF9F7] border-[#ECECE7]'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-mono text-xs font-bold ${
                          done
                            ? 'bg-[#166534] text-white'
                            : isNextUp
                              ? 'bg-[#EA580C] text-white'
                              : 'bg-white border border-[#E5E5E0] text-[#6B6B65]'
                        }`}
                      >
                        {done ? <CheckCircle2 className="w-4 h-4" /> : index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p
                            className={`text-sm font-semibold ${
                              done ? 'text-[#14532D]' : 'text-[#141413]'
                            }`}
                          >
                            {step.title}
                          </p>
                          <span
                            className={`text-[11px] font-semibold ${
                              done
                                ? 'text-[#166534]'
                                : isNextUp
                                  ? 'text-[#C2410C]'
                                  : 'text-[#6B6B65]'
                            }`}
                          >
                            {done ? 'Completed' : isNextUp ? 'In Progress' : 'Upcoming'}
                          </span>
                        </div>
                        <p className="text-xs text-[#575752] mt-1 leading-relaxed">
                          {step.customerDescription}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>

              <p className="text-[11px] text-[#6B6B65] pt-2 border-t border-[#ECECE7]">
                Last updated:{' '}
                {new Date(tracker.updatedAt).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                · Hosted on <span className="font-mono">{LIVE_APP_URL}</span>
              </p>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-[#E5E5E0] bg-white py-5 px-4 text-center text-xs text-[#575752]">
        Design and maintained by{' '}
        <a
          href="https://mahishika.com"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#141413] hover:text-[#166534] underline underline-offset-2"
        >
          @mahishika.digital
        </a>
      </footer>
    </div>
  );
}
