import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, Printer, ExternalLink, Save } from 'lucide-react';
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
  const [tableNumber, setTableNumber] = useState('3');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setVenueName(settings.venueName);
    setVenueSubtitle(settings.venueSubtitle);
    setVenueMode(settings.venueMode);
  }, [settings.venueName, settings.venueSubtitle, settings.venueMode]);

  const effectiveQrTarget = venueMode === 'street_counter' && qrTarget === 'table' ? 'street' : qrTarget;

  const qrUrl = useMemo(() => {
    const resolvedId = restaurantId || 'swad-41';
    const base = getRestaurantPublicUrl(customUrl, resolvedId, username);
    const url = new URL(base);
    const cleanPath = url.pathname.replace(/\/+$/, '');
    const hasPathSlug = cleanPath.length > 1;
    if (!url.searchParams.get('restaurant') && !hasPathSlug) {
      url.searchParams.set('restaurant', resolvedId);
    }
    if (effectiveQrTarget === 'table') {
      url.searchParams.set('table', tableNumber.trim() || '1');
    } else if (effectiveQrTarget === 'street') {
      url.searchParams.set('mode', 'street');
    } else {
      url.searchParams.set('mode', 'takeaway');
    }
    return url.toString();
  }, [restaurantId, username, customUrl, effectiveQrTarget, tableNumber]);

  const handleSaveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateSettings({
        venueName: venueName.trim() || 'Swad 41',
        venueSubtitle: venueSubtitle.trim() || 'Taste That Stays With You · Pure Eggs. Pure Goodness.',
        venueMode,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in some contexts
    }
  };

  const handleSimulate = () => {
    if (effectiveQrTarget === 'table') {
      onSimulateScan('dine_in', tableNumber.trim() || '1');
    } else if (effectiveQrTarget === 'takeaway') {
      onSimulateScan('takeaway');
    } else {
      onSimulateScan('street_queue');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-10 space-y-8 sm:space-y-10 pb-24 lg:pb-12">
      <div className="max-w-2xl no-print">
        <p className="text-xs font-medium text-[#575752]">
          Field Prototype &amp; Local Restaurant Pitch Kit
        </p>
        <h1 className="mt-1.5 font-display text-2xl sm:text-4xl font-semibold text-[#141413]">
          Table Stickers &amp; Counter QR Studio
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-[#575752] leading-relaxed">
          Customize the venue name and seating format live during a restaurant demo. Customers can
          scan this QR code directly off your screen to place a real order into the Kitchen Display.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Left: Live Venue Configurator */}
        <div className="lg:col-span-6 space-y-5 sm:space-y-6 no-print">
          <form
            onSubmit={handleSaveVenue}
            className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                1. Configure Demo Venue
              </h2>
              <p className="text-xs text-[#6B6B65] mt-1">
                Changes sync instantly to every connected phone and kitchen screen.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="venue-name-input"
                  className="block text-xs font-medium text-[#575752] mb-1.5"
                >
                  Cafe or restaurant name
                </label>
                <input
                  id="venue-name-input"
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="venue-subtitle-input"
                  className="block text-xs font-medium text-[#575752] mb-1.5"
                >
                  Short description
                </label>
                <input
                  id="venue-subtitle-input"
                  type="text"
                  value={venueSubtitle}
                  onChange={(e) => setVenueSubtitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                />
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
                      Supports table QR stickers, takeaway, and counter pickup.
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
                      No seating — crowd scans one poster &amp; gets token-by-token pings.
                    </p>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Updating...' : 'Apply Venue Branding'}
              </button>
              {savedNotice && (
                <span className="text-xs font-medium text-[#166534]">Synced live</span>
              )}
            </div>
          </form>

          {/* Sticker Type Selector */}
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#141413]">
              2. Generate Sticker or Counter Poster
            </h2>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F2F2EE]">
              <button
                type="button"
                disabled={venueMode === 'street_counter'}
                onClick={() => setQrTarget('table')}
                className={`min-h-[40px] px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                  effectiveQrTarget === 'table'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <span className="sm:hidden">Table</span>
                <span className="hidden sm:inline">Table Sticker</span>
              </button>
              <button
                type="button"
                onClick={() => setQrTarget('street')}
                className={`min-h-[40px] px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveQrTarget === 'street'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <span className="sm:hidden">Queue</span>
                <span className="hidden sm:inline">Street Queue</span>
              </button>
              <button
                type="button"
                onClick={() => setQrTarget('takeaway')}
                className={`min-h-[40px] px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveQrTarget === 'takeaway'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <span className="sm:hidden">Takeaway</span>
                <span className="hidden sm:inline">Takeaway Desk</span>
              </button>
            </div>

            {effectiveQrTarget === 'table' && (
              <div className="flex flex-wrap items-center gap-2">
                {['1', '2', '3', '4', '5', '6', '8', 'Patio-1'].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setTableNumber(num)}
                    className={`min-h-[38px] px-3 rounded-lg border font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      tableNumber === num
                        ? 'border-[#166534] bg-[#166534] text-white'
                        : 'border-[#E5E5E0] bg-white text-[#141413] hover:border-[#B5B5AD]'
                    }`}
                  >
                    T-{num}
                  </button>
                ))}
                <input
                  type="text"
                  aria-label="Custom table number"
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder="Custom #"
                  className="w-24 min-h-[38px] px-2.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs text-[#141413]"
                />
              </div>
            )}

            <div className="pt-2 grid grid-cols-1 sm:flex sm:flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleSimulate}
                className="min-h-[44px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                Simulate Scanning This QR
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="min-h-[44px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-[#141413] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[#166534]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Link Copied' : 'Copy Link'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-[#141413] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Standee
              </button>
            </div>
          </div>
        </div>

        {/* Right: Printable Tabletop Standee Preview */}
        <div className="lg:col-span-6 flex justify-center">
          <div className="print-only-card w-full max-w-md bg-white rounded-3xl border border-[#E5E5E0] p-5 sm:p-9 text-center space-y-5 sm:space-y-6 shadow-sm">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#166534]">100% Pure Eggs · Pure Desi Ghee (+₹20)</p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
                {venueName || settings.venueName}
              </h2>
              <p className="text-xs text-[#6B6B65]">
                {effectiveQrTarget === 'table'
                  ? `Table ${tableNumber || '1'} · Scan to Order & Pay`
                  : effectiveQrTarget === 'takeaway'
                    ? 'Takeaway Counter · Skip the Line'
                    : 'Express Street Queue · Order & Get Pinged'}
              </p>
            </div>

            <div className="inline-flex max-w-full p-3.5 sm:p-5 rounded-2xl bg-[#F7F7F5] border border-[#E5E5E0]">
              <QRCodeSVG
                value={qrUrl}
                size={210}
                level="M"
                bgColor="#F7F7F5"
                fgColor="#141413"
                className="max-w-full h-auto"
              />
            </div>

            <div className="space-y-1">
              <p className="font-mono tabular-nums text-sm font-semibold text-[#141413]">
                {effectiveQrTarget === 'table'
                  ? `TABLE ${tableNumber || '1'}`
                  : effectiveQrTarget === 'takeaway'
                    ? 'TAKEAWAY PICKUP'
                    : 'COUNTER QUEUE'}
              </p>
              <p className="text-xs text-[#575752]">
                1. Scan with phone camera · 2. Add dishes &amp; pay via UPI · 3. Get pinged when ready
              </p>
            </div>

            {settings.address && (
              <p className="text-[11px] text-[#6B6B65] leading-relaxed">
                {settings.address}
                {settings.phoneNumbers?.length ? ` · ${settings.phoneNumbers.join(' / ')}` : ''}
              </p>
            )}

            <p className="text-[11px] font-mono text-[#8E8E87] break-all pt-3 border-t border-[#ECECE7]">
              {qrUrl}
            </p>
          </div>
        </div>
      </div>

      {/* Brand Guidelines Strip for Pitch Deck Context */}
      <section className="no-print pt-8 border-t border-[#E5E5E0] space-y-5">
        <h2 className="font-display text-2xl font-semibold text-[#141413]">
          Brand &amp; Field Pitch System
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 space-y-3">
            <p className="text-xs font-medium text-[#6B6B65]">01. Palette (60 / 30 / 10)</p>
            <div className="grid grid-cols-4 gap-2 pt-1">
              {[
                { hex: '#F7F7F5', label: 'Alabaster' },
                { hex: '#141413', label: 'Charcoal' },
                { hex: '#166534', label: 'Emerald' },
                { hex: '#B45309', label: 'Spice' },
              ].map((swatch) => (
                <div key={swatch.hex} className="space-y-1.5">
                  <div
                    className="h-11 rounded-lg border border-[#E5E5E0]"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <p className="text-[11px] font-medium text-[#141413]">{swatch.label}</p>
                  <p className="font-mono text-[10px] text-[#6B6B65]">{swatch.hex}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 space-y-2.5">
            <p className="text-xs font-medium text-[#6B6B65]">02. Typography Pairing</p>
            <p className="font-display text-xl font-semibold text-[#141413]">
              Fraunces Display
            </p>
            <p className="text-sm text-[#575752]">
              Plus Jakarta Sans for crisp mobile readability.
            </p>
            <p className="font-mono tabular-nums text-xs text-[#166534]">
              JetBrains Mono · #103 · ₹140
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 space-y-2">
            <p className="text-xs font-medium text-[#6B6B65]">03. Pitch Flow</p>
            <p className="text-sm font-semibold text-[#141413]">
              Zero-app download. Live in 30 seconds.
            </p>
            <p className="text-xs text-[#575752] leading-relaxed">
              Open Kitchen Display on a tablet, scan the QR standee on a customer phone, add
              multiple dishes in ₹, and test instant order-ready pings.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
