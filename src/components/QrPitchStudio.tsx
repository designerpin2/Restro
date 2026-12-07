import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Copy,
  Check,
  Printer,
  ExternalLink,
  Save,
  QrCode,
  AlertCircle,
} from 'lucide-react';
import { getRestaurantPublicUrl } from '../firebase';
import type { FulfillmentType, VenueMode, VenueSettings } from '../types/order';

interface QrPitchStudioProps {
  restaurantId?: string;
  username?: string;
  customUrl?: string;
  settings: VenueSettings;
  onUpdateSettings: (patch: Partial<VenueSettings>) => Promise<VenueSettings>;
  onSimulateScan: (fulfillment: FulfillmentType, tableNumber?: string) => void;
}

const MAINTAINER_FOOTER = 'Design and maintained by @mahishika.digital';
const MAX_TABLE_QRS = 100;

export function QrPitchStudio({
  restaurantId,
  username,
  customUrl,
  settings,
  onUpdateSettings,
  onSimulateScan,
}: QrPitchStudioProps) {
  const [venueName, setVenueName] = useState(settings.venueName);
  const [venueSubtitle, setVenueSubtitle] = useState(settings.venueSubtitle);
  const [venueMode, setVenueMode] = useState<VenueMode>(settings.venueMode);
  const [qrTarget, setQrTarget] = useState<'table' | 'street' | 'takeaway'>(
    settings.venueMode === 'street_counter' ? 'street' : 'table'
  );
  const [tableCountInput, setTableCountInput] = useState('10');
  const [generatedTableCount, setGeneratedTableCount] = useState(10);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setVenueName(settings.venueName);
    setVenueSubtitle(settings.venueSubtitle);
    setVenueMode(settings.venueMode);
  }, [settings.venueName, settings.venueSubtitle, settings.venueMode]);

  const effectiveQrTarget =
    venueMode === 'street_counter' && qrTarget === 'table' ? 'street' : qrTarget;

  const displayVenueName = venueName.trim() || settings.venueName || 'Swad 41';
  const displaySubtitle =
    venueSubtitle.trim() ||
    settings.venueSubtitle ||
    'Taste That Stays With You · Pure Eggs. Pure Goodness.';

  const buildTargetUrl = (target: 'table' | 'street' | 'takeaway', tableNum?: number) => {
    const resolvedId = restaurantId || 'swad-41';
    const base = getRestaurantPublicUrl(customUrl, resolvedId, username);
    const url = new URL(base);
    const cleanPath = url.pathname.replace(/\/+$/, '');
    const hasPathSlug = cleanPath.length > 1;
    if (!url.searchParams.get('restaurant') && !hasPathSlug) {
      url.searchParams.set('restaurant', resolvedId);
    }
    if (target === 'table') {
      url.searchParams.set('table', String(tableNum ?? 1));
    } else if (target === 'street') {
      url.searchParams.set('mode', 'street');
    } else {
      url.searchParams.set('mode', 'takeaway');
    }
    return url.toString();
  };

  const singlePosterUrl = useMemo(
    () => buildTargetUrl(effectiveQrTarget, 1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [restaurantId, username, customUrl, effectiveQrTarget]
  );

  const tablePosterList = useMemo(() => {
    const safeCount = Math.max(1, Math.min(MAX_TABLE_QRS, generatedTableCount));
    return Array.from({ length: safeCount }, (_, index) => {
      const tableNum = index + 1;
      return {
        tableNum,
        url: buildTargetUrl('table', tableNum),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantId, username, customUrl, generatedTableCount]);

  const handleSaveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSavedNotice(false);
    try {
      await onUpdateSettings({
        venueName: venueName.trim() || 'Swad 41',
        venueSubtitle:
          venueSubtitle.trim() || 'Taste That Stays With You · Pure Eggs. Pure Goodness.',
        venueMode,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Could not save venue branding. Please check your permissions and try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateTableQrs = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = Math.floor(Number(tableCountInput));
    const clamped = Number.isFinite(parsed) && parsed >= 1 ? Math.min(MAX_TABLE_QRS, parsed) : 1;
    setTableCountInput(String(clamped));
    setGeneratedTableCount(clamped);
  };

  const handleApplyPresetTableCount = (count: number) => {
    const clamped = Math.max(1, Math.min(MAX_TABLE_QRS, count));
    setTableCountInput(String(clamped));
    setGeneratedTableCount(clamped);
  };

  const handleCopyLink = async (urlToCopy: string, key: string) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      // Clipboard may be blocked in some contexts
    }
  };

  const handleSimulateSingle = () => {
    if (effectiveQrTarget === 'takeaway') {
      onSimulateScan('takeaway');
    } else {
      onSimulateScan('street_queue');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-10 space-y-8 sm:space-y-10 pb-24 lg:pb-12">
      <div className="max-w-2xl no-print">
        <p className="text-xs font-medium text-[#575752]">
          Printable Table Stickers &amp; Counter Posters
        </p>
        <h1 className="mt-1.5 font-display text-2xl sm:text-4xl font-semibold text-[#141413]">
          Table Stickers &amp; Counter QR Studio
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-[#575752] leading-relaxed">
          Brand your restaurant name and tagline, generate any number of individual Table QR
          posters in one click, or print Street Queue and Takeaway Desk standees.
        </p>
      </div>

      {/* Top Controls Grid (or Left/Right Split when single poster mode is active) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Section 1: Configure Venue Branding */}
        <form
          onSubmit={handleSaveVenue}
          className={`${
            effectiveQrTarget === 'table' ? 'lg:col-span-6' : 'lg:col-span-6'
          } bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-5 no-print`}
        >
          <div>
            <h2 className="font-display text-xl font-semibold text-[#141413]">
              1. Configure Venue Branding
            </h2>
            <p className="text-xs text-[#6B6B65] mt-1 leading-relaxed">
              Updates your restaurant name, short description, and service layout on every QR
              poster below and syncs live to the customer menu &amp; kitchen screen.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="venue-name-input"
                className="block text-xs font-medium text-[#575752] mb-1.5"
              >
                Restaurant name
              </label>
              <input
                id="venue-name-input"
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g. Swad 41"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="venue-subtitle-input"
                className="block text-xs font-medium text-[#575752] mb-1.5"
              >
                Short description / tagline
              </label>
              <input
                id="venue-subtitle-input"
                type="text"
                value={venueSubtitle}
                onChange={(e) => setVenueSubtitle(e.target.value)}
                placeholder="e.g. Freshly Cooked · Pure Desi Ghee · Fast Counter Pickup"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
              <p className="text-[11px] text-[#6B6B65] mt-1">
                Printed directly beneath your restaurant name on every QR poster and shown in the
                public menu header.
              </p>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#575752] mb-1.5">
                Service layout
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setVenueMode('hybrid')}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    venueMode === 'hybrid'
                      ? 'border-[#166534] bg-[#166534]/[0.05]'
                      : 'border-[#E5E5E0] bg-white hover:border-[#C5C5BD]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#141413]">Cafe &amp; Tables</p>
                  <p className="text-xs text-[#6B6B65] mt-0.5">
                    Supports Table QRs, Street Queue, and Takeaway Desk.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVenueMode('street_counter');
                    setQrTarget('street');
                  }}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    venueMode === 'street_counter'
                      ? 'border-[#166534] bg-[#166534]/[0.05]'
                      : 'border-[#E5E5E0] bg-white hover:border-[#C5C5BD]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#141413]">Street Counter Only</p>
                  <p className="text-xs text-[#6B6B65] mt-0.5">
                    No seating — crowd scans one counter poster for token pings.
                  </p>
                </button>
              </div>
            </div>
          </div>

          {saveError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{saveError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Branding...' : 'Apply Venue Branding'}
            </button>
            {savedNotice ? (
              <span className="text-xs font-semibold text-[#166534]">
                Saved &amp; synced to menu, kitchen &amp; QRs
              </span>
            ) : (
              <span className="text-[11px] text-[#6B6B65]">
                Saves changes permanently to your live outlet
              </span>
            )}
          </div>
        </form>

        {/* Section 2: QR Poster Type & Table Count Generator */}
        <div className="lg:col-span-6 space-y-5 no-print">
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                2. Generate Table QRs or Counter Posters
              </h2>
              <p className="text-xs text-[#6B6B65] mt-1">
                Choose Table Stickers to generate a full numbered batch (1 to 100), or switch to
                Street Queue / Takeaway Desk.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F2F2EE]">
              <button
                type="button"
                disabled={venueMode === 'street_counter'}
                onClick={() => setQrTarget('table')}
                className={`min-h-[42px] px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                  effectiveQrTarget === 'table'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <span className="sm:hidden">Tables</span>
                <span className="hidden sm:inline">Table Stickers</span>
              </button>
              <button
                type="button"
                onClick={() => setQrTarget('street')}
                className={`min-h-[42px] px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveQrTarget === 'street'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <span className="sm:hidden">Street Queue</span>
                <span className="hidden sm:inline">Street Queue</span>
              </button>
              <button
                type="button"
                onClick={() => setQrTarget('takeaway')}
                className={`min-h-[42px] px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveQrTarget === 'takeaway'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <span className="sm:hidden">Takeaway</span>
                <span className="hidden sm:inline">Takeaway Desk</span>
              </button>
            </div>

            {effectiveQrTarget === 'table' ? (
              <form onSubmit={handleGenerateTableQrs} className="space-y-4">
                <div>
                  <label
                    htmlFor="table-qr-count-input"
                    className="block text-xs font-medium text-[#575752] mb-1.5"
                  >
                    How many Table QR stickers do you need? (1 – {MAX_TABLE_QRS})
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="table-qr-count-input"
                      type="number"
                      min={1}
                      max={MAX_TABLE_QRS}
                      inputMode="numeric"
                      value={tableCountInput}
                      onChange={(e) => setTableCountInput(e.target.value)}
                      placeholder="e.g. 10 or 20"
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono tabular-nums text-sm font-semibold text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" />
                      Generate Table QRs
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-[#6B6B65]">Quick presets:</span>
                  {[4, 10, 15, 20, 30].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleApplyPresetTableCount(preset)}
                      className={`min-h-[36px] px-3 rounded-lg border font-mono tabular-nums text-xs font-semibold transition-colors cursor-pointer ${
                        generatedTableCount === preset
                          ? 'border-[#141413] bg-[#141413] text-white'
                          : 'border-[#E5E5E0] bg-white text-[#141413] hover:border-[#B5B5AD]'
                      }`}
                    >
                      {preset} Tables
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#ECECE7] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#575752]">
                    Showing{' '}
                    <span className="font-mono tabular-nums font-semibold text-[#141413]">
                      {tablePosterList.length}
                    </span>{' '}
                    ready-to-print Table QR posters (Table 1 – Table {tablePosterList.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    Print All {tablePosterList.length} Table QRs
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-[#575752] leading-relaxed">
                  {effectiveQrTarget === 'street'
                    ? 'Single express counter poster for walk-up crowds. Customers scan, order, and receive live token alerts.'
                    : 'Dedicated takeaway desk poster so guests skip the waiting line and collect packed orders quickly.'}
                </p>

                <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleSimulateSingle}
                    className="min-h-[44px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Simulate Scanning This QR
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyLink(singlePosterUrl, 'single')}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-[#141413] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'single' ? (
                      <Check className="w-4 h-4 text-[#166534]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    {copiedKey === 'single' ? 'Link Copied' : 'Copy Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    Print Poster
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Generated Light Mode QR Poster Output */}
      {effectiveQrTarget === 'table' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 no-print">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413]">
                Generated Table QR Posters ({tablePosterList.length})
              </h2>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                Each poster links directly to its table number so the kitchen knows exactly where
                to serve.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 print-qr-grid">
            {tablePosterList.map(({ tableNum, url }) => {
              const copyKey = `table-${tableNum}`;
              return (
                <article
                  key={tableNum}
                  className="print-light-card rounded-3xl bg-white text-[#141413] border border-[#E5E5E0] shadow-xs p-5 sm:p-6 flex flex-col justify-between text-center space-y-5"
                >
                  <div className="space-y-1.5">
                    <p className="font-mono tabular-nums text-[11px] font-semibold uppercase tracking-[0.14em] text-[#166534]">
                      TABLE {tableNum} · SCAN TO ORDER
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#141413] leading-tight">
                      {displayVenueName}
                    </h3>
                    <p className="text-xs text-[#575752] leading-relaxed">{displaySubtitle}</p>
                  </div>

                  <div className="flex justify-center">
                    <div className="inline-flex p-3.5 rounded-2xl bg-[#FAF9F7] border border-[#E5E5E0]">
                      <div className="rounded-xl bg-white p-2">
                        <QRCodeSVG
                          value={url}
                          size={172}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#141413"
                          className="max-w-full h-auto"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="font-mono tabular-nums text-base font-semibold text-[#141413] tracking-wide">
                      TABLE {tableNum}
                    </p>
                    <p className="text-[11px] text-[#575752] leading-relaxed">
                      1. Scan with camera · 2. Order &amp; pay via UPI · 3. Served fresh at your
                      table
                    </p>
                    {settings.address && (
                      <p className="text-[10px] text-[#6B6B65] leading-relaxed pt-0.5">
                        {settings.address}
                        {settings.phoneNumbers?.length
                          ? ` · ${settings.phoneNumbers.join(' / ')}`
                          : ''}
                      </p>
                    )}
                  </div>

                  {/* Quick Interactive Actions (hidden on print) */}
                  <div className="grid grid-cols-2 gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => onSimulateScan('dine_in', String(tableNum))}
                      className="min-h-[38px] px-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Test Scan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(url, copyKey)}
                      className="min-h-[38px] px-2.5 rounded-xl bg-[#FAF9F7] hover:bg-[#F2F2EE] border border-[#E5E5E0] text-[#141413] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {copiedKey === copyKey ? (
                        <Check className="w-3.5 h-3.5 text-[#166534]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === copyKey ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>

                  <div className="print-footer-box rounded-xl bg-[#F7F7F5] border border-[#D8D8D1] px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold tracking-wide text-[#141413]">
                      {MAINTAINER_FOOTER}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="flex justify-center">
          <article className="print-light-card w-full max-w-md rounded-3xl bg-white text-[#141413] border border-[#E5E5E0] shadow-xs p-6 sm:p-9 text-center space-y-5 sm:space-y-6">
            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#166534]">
                {effectiveQrTarget === 'takeaway'
                  ? 'TAKEAWAY COUNTER · SKIP THE LINE'
                  : 'EXPRESS STREET QUEUE · ORDER & GET PINGED'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413] leading-tight">
                {displayVenueName}
              </h2>
              <p className="text-xs sm:text-sm text-[#575752] leading-relaxed">{displaySubtitle}</p>
            </div>

            <div className="flex justify-center">
              <div className="inline-flex max-w-full p-4 rounded-2xl bg-[#FAF9F7] border border-[#E5E5E0]">
                <div className="rounded-xl bg-white p-2">
                  <QRCodeSVG
                    value={singlePosterUrl}
                    size={210}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#141413"
                    className="max-w-full h-auto"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="font-mono tabular-nums text-sm font-semibold text-[#141413] tracking-wide">
                {effectiveQrTarget === 'takeaway' ? 'TAKEAWAY PICKUP' : 'COUNTER QUEUE'}
              </p>
              <p className="text-xs text-[#575752] leading-relaxed">
                1. Scan with phone camera · 2. Add dishes &amp; pay via UPI · 3. Get pinged when
                ready
              </p>
            </div>

            {settings.address && (
              <p className="text-[11px] text-[#6B6B65] leading-relaxed">
                {settings.address}
                {settings.phoneNumbers?.length ? ` · ${settings.phoneNumbers.join(' / ')}` : ''}
              </p>
            )}

            <div className="space-y-2.5">
              <div className="print-footer-box rounded-xl bg-[#F7F7F5] border border-[#D8D8D1] px-4 py-3">
                <p className="text-xs font-semibold tracking-wide text-[#141413]">
                  {MAINTAINER_FOOTER}
                </p>
              </div>
              <p className="text-[10px] font-mono text-[#6B6B65] break-all no-print">
                {singlePosterUrl}
              </p>
            </div>
          </article>
        </section>
      )}
    </div>
  );
}
