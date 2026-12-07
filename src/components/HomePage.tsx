import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Menu,
  Minus,
  QrCode,
  X,
} from 'lucide-react';
import { getRestaurantPublicUrl } from '../firebase';
import indianTableQrImg from '../assets/images/indian_hero_table_qr_1796670372737.jpg';
import indianKitchenKdsImg from '../assets/images/indian_kitchen_chef_kds_1796670372997.jpg';
import indianCounterPickupImg from '../assets/images/indian_counter_pickup_1796670373180.jpg';
import indianProblemRushImg from '../assets/images/indian_problem_rush_1796670373819.jpg';
import indianProblemMenuImg from '../assets/images/indian_problem_menu_bills_1796670373416.jpg';
import indianUpiTrackImg from '../assets/images/indian_how_upi_track_1796670373668.jpg';
import type { FulfillmentType, Restaurant } from '../types/order';

interface HomePageProps {
  restaurants: Restaurant[];
  onOpenRestaurantDemo: (
    restaurantId: string,
    fulfillment?: FulfillmentType,
    tableNumber?: string
  ) => void;
}

interface HeroSlide {
  id: string;
  index: string;
  label: string;
  title: string;
  caption: string;
  image: string;
  alt: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'table-qr',
    index: '01',
    label: 'Tabletop QR',
    title: 'Instant Table Ordering',
    caption: 'Guests scan a clean table standee and browse your live menu with zero app download.',
    image: indianTableQrImg,
    alt: 'Smiling Indian friends at a sunlit cafe table scanning a matte white QR code standee with a smartphone beside dosa and masala chai',
  },
  {
    id: 'upi-track',
    index: '02',
    label: 'Menu & UPI',
    title: 'Customize, Pay & Track Live',
    caption: 'Pick Full/Half/Quarter plates, spice levels, UPI, card, or pay-at-counter in seconds.',
    image: indianUpiTrackImg,
    alt: 'Indian cafe guest holding a smartphone viewing a clean mobile digital menu beside South Indian filter coffee and medu vada',
  },
  {
    id: 'kitchen-kds',
    index: '03',
    label: 'Kitchen KDS',
    title: 'Live 4-Stage Kitchen Display',
    caption: 'Multiple chefs track orders from Incoming Queue to Ready to Pick on any tablet or phone.',
    image: indianKitchenKdsImg,
    alt: 'Indian head chef in a bright modern open kitchen glancing at a mounted tablet kitchen order screen while plating curry and kulcha',
  },
  {
    id: 'counter-pickup',
    index: '04',
    label: 'Counter Pickup',
    title: 'Express Counter Ready Pings',
    caption: 'Automatic token numbers and ready chimes clear crowded takeaway and street counters fast.',
    image: indianCounterPickupImg,
    alt: 'Smiling Indian customer holding a phone while collecting a kraft takeaway bag at a sunlit Indian cafe pickup counter with a white QR standee',
  },
];

interface JourneyStep {
  index: string;
  shortLabel: string;
  title: string;
  summary: string;
  details: string[];
  outcome: string;
  image: string;
  imageAlt: string;
  imageCaption: string;
}

const JOURNEY_STEPS: JourneyStep[] = [
  {
    index: '01',
    shortLabel: 'Place QR',
    title: 'Place a printed QR standee on every table or counter',
    summary:
      'Generate numbered Table Stickers (1 to 100), Street Queue posters, or Takeaway Desk standees directly from your admin panel in clean light mode.',
    details: [
      'Each table sticker encodes its exact table number so the kitchen knows where to serve.',
      'Street counter and takeaway posters generate a single express queue link for walk-up crowds.',
      'Print directly on standard A4 sheets in a crisp 2-column layout with your restaurant name and tagline.',
    ],
    outcome: 'Live on your tables in under 15 minutes with zero special hardware.',
    image: indianTableQrImg,
    imageAlt: 'Indian cafe diners scanning a clean tabletop QR code standee with a smartphone',
    imageCaption: 'Branded tabletop QR standee at an Indian cafe',
  },
  {
    index: '02',
    shortLabel: 'Scan & Order',
    title: 'Guests scan with their phone camera and order without an app',
    summary:
      'No app store download and no customer account creation. Your branded digital menu opens immediately in the mobile browser.',
    details: [
      'Diners choose Veg / Non-Veg filters, Full/Half/Quarter plate sizes, spice levels, and add-ons.',
      'Checkout supports UPI, Card, or Pay at Counter with guest name and phone number.',
      'Every confirmed order receives an automatic sequential token number (#108, #109) across all devices.',
    ],
    outcome: 'Faster table turns and higher average ticket size from self-paced add-ons.',
    image: indianUpiTrackImg,
    imageAlt: 'Indian guest viewing a mobile digital menu and order confirmation screen at a cafe table',
    imageCaption: 'Instant browser menu with UPI, card, or pay-at-counter checkout',
  },
  {
    index: '03',
    shortLabel: 'Kitchen Sync',
    title: 'Your kitchen receives live tickets and alerts guests in one tap',
    summary:
      'Orders arrive instantaneously on any tablet, laptop, or phone open to your Kitchen Display System with an optional audible bell.',
    details: [
      'Multiple chefs and cashiers can sign in simultaneously under one restaurant account.',
      'Move tickets cleanly across Incoming Queue, Preparing, Ready to Pick, and Order Complete.',
      'Marking an order Ready automatically pings the guest screen and enables 1-tap WhatsApp or SMS pickup alerts.',
    ],
    outcome: 'Zero lost paper KOTs and no shouting token numbers over counter noise.',
    image: indianKitchenKdsImg,
    imageAlt: 'Indian head chef checking a live tablet Kitchen Display System while plating hot Indian dishes',
    imageCaption: 'Real-time 4-stage Kitchen Display System on any tablet',
  },
  {
    index: '04',
    shortLabel: 'Track & Pick Up',
    title: 'Guests watch live prep progress and collect fresh food on time',
    summary:
      'Customers stay seated or relaxed near the counter while their phone displays real-time kitchen progress and chimes when ready.',
    details: [
      'Live progress tracker reflects exact kitchen stages in real time across devices.',
      'Order history stays accessible on the guest phone via browser memory or 10-digit phone lookup.',
      'Restaurant owners see every completed ticket permanently in a read-only Order History and daily P&L ledger.',
    ],
    outcome: 'Calmer counter lines, accurate handovers, and transparent daily profit tracking.',
    image: indianCounterPickupImg,
    imageAlt: 'Indian customer holding her phone collecting a ready takeaway order from an Indian cafe counter',
    imageCaption: 'Smooth counter pickup once the ready alert arrives',
  },
];

interface ProblemGroup {
  id: string;
  image: string;
  imageAlt: string;
  imageCaption: string;
  items: {
    num: string;
    title: string;
    problem: string;
    solution: string;
  }[];
}

const PROBLEM_GROUPS: ProblemGroup[] = [
  {
    id: 'rush-and-crowds',
    image: indianProblemRushImg,
    imageAlt: 'Busy Indian snacks and cafe counter crowded with customers holding paper token slips waiting at peak evening rush hour',
    imageCaption: 'Peak-hour counter crowding, paper token slips, and delayed table service',
    items: [
      {
        num: '01',
        title: 'Peak-hour waiter bottlenecks',
        problem:
          'Guests wait 10–15 minutes just to get a menu, flag down staff, or add one extra chai or starter during busy lunch and evening hours.',
        solution:
          'Every table carries an instant scannable QR menu. Diners browse live photos, customize spice or plate sizes, and fire orders straight to the kitchen.',
      },
      {
        num: '02',
        title: 'Crowded pickup counters & shouted tokens',
        problem:
          'Walk-up guests huddle around the billing desk waving pink paper slips and asking "how much longer?" while orders get mixed up.',
        solution:
          'Sequential digital tokens sync with your Kitchen Display. One tap sends an audible ready chime to the guest phone plus optional WhatsApp/SMS pickup text.',
      },
    ],
  },
  {
    id: 'menus-and-commissions',
    image: indianProblemMenuImg,
    imageAlt: 'Worn laminated Indian restaurant menu card with pen-crossed-out prices beside a spike stacked with handwritten paper KOT slips',
    imageCaption: 'Hand-crossed menu prices, cluttered paper KOT spikes, and legacy billing friction',
    items: [
      {
        num: '03',
        title: 'Costly menu reprints & out-of-stock confusion',
        problem:
          'Every price change or sold-out dish means scribbling over laminated cards with a marker or apologizing after taking the guest order.',
        solution:
          'Pause any item in 1 tap, update prices instantly, manage categories, upload dish photos (up to 500 KB), or scan a printed pamphlet to import dishes automatically.',
      },
      {
        num: '04',
        title: '18%–30% commissions & bulky POS terminals',
        problem:
          'Dining apps eat into every order while legacy POS suites lock independent cafes into proprietary hardware rentals and week-long installations.',
        solution:
          'Kasa runs in any browser on phones or tablets you already own, charges 0% commission per order, and gives your outlet a dedicated branded URL.',
      },
    ],
  },
];

interface ComparisonRow {
  feature: string;
  kasa: string;
  legacyPos: string;
  aggregators: string;
  pdfQr: string;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: 'Per-order commission',
    kasa: '0% commission',
    legacyPos: '0% + hardware AMC',
    aggregators: '18% – 30% per order',
    pdfQr: '0% (view-only)',
  },
  {
    feature: 'Guest app download or login',
    kasa: 'None — instant browser',
    legacyPos: 'Often required',
    aggregators: 'Mandatory app + login',
    pdfQr: 'None (cannot order)',
  },
  {
    feature: 'Table, Street Counter & Takeaway modes',
    kasa: 'All 3 built-in',
    legacyPos: 'Separate paid modules',
    aggregators: 'Limited dine-in only',
    pdfQr: 'Static file only',
  },
  {
    feature: 'Live Kitchen Display & ready pings',
    kasa: 'Included on any device',
    legacyPos: 'Dedicated KDS add-on',
    aggregators: 'Not included',
    pdfQr: 'Not supported',
  },
  {
    feature: 'Printed menu pamphlet photo import',
    kasa: 'Included (1 photo scan)',
    legacyPos: 'Manual CSV / onboarding',
    aggregators: 'Account manager queue',
    pdfQr: 'Manual PDF re-upload',
  },
  {
    feature: 'Daily P&L, food cost & expense ledger',
    kasa: 'Included per outlet',
    legacyPos: 'Enterprise tier only',
    aggregators: 'No expense tracking',
    pdfQr: 'Not supported',
  },
  {
    feature: 'Branded URL & multi-chef logins',
    kasa: 'Included (/yourcafe)',
    legacyPos: 'Shared generic portal',
    aggregators: 'Marketplace listing',
    pdfQr: 'Generic shortlink',
  },
  {
    feature: 'Time to go live',
    kasa: 'Under 15 minutes',
    legacyPos: '3 – 7 days installation',
    aggregators: '5 – 14 days approval',
    pdfQr: '10 minutes',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Do my customers need to download an app or create an account?',
    a: 'No. Guests simply point their standard phone camera at the table or counter QR code. Your live digital menu opens directly in Chrome or Safari, and they can place an order and track it without signing up.',
  },
  {
    q: 'What hardware do I need in my kitchen or billing counter?',
    a: 'None beyond a smartphone, tablet, or laptop you already own. Kasa runs in any modern web browser, syncs tickets in real time via cloud infrastructure, and plays an audible chime when new orders arrive.',
  },
  {
    q: 'Can multiple chefs and staff members log in at the same time?',
    a: 'Yes. From your Restaurant Admin panel, you can add individual email accounts for multiple Kitchen Chefs, Head Chefs, Managers, and Cashiers. Everyone signs in through your private outlet link (/yourcafe/login) and stays synchronized.',
  },
  {
    q: 'Can I update prices, categories, or pause out-of-stock dishes myself?',
    a: 'Yes. Restaurant Admins have full independent control over their menu—add dishes, upload photos up to 500 KB, manage categories, edit prices, or pause out-of-stock items in one tap without waiting for Super Admin approval.',
  },
  {
    q: 'Does Kasa work for street counters and takeaway kiosks without tables?',
    a: 'Yes. Switch your outlet service layout to Street Counter Only or Hybrid mode in the QR Studio. You can print a single Street Queue or Takeaway Desk standee where walk-up guests scan, order, and receive live ready pings.',
  },
];

function ResilientEditorialImage({
  src,
  alt,
  caption,
  className = '',
}: {
  src: string;
  alt: string;
  caption: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F2F2EE] border border-[#E5E5E0] text-[#575752] p-8 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <QrCode className="w-8 h-8 text-[#166534] mb-3" />
        <p className="font-display text-lg font-semibold text-[#141413]">{caption}</p>
        <p className="text-xs text-[#6B6B65] mt-1 max-w-xs">{alt}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function HomePage({ restaurants, onOpenRestaurantDemo }: HomePageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Hero Feature Slider state
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);

  // How It Works step state (single tab set inside the body)
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Interactive Savings Estimator state
  const [dailyOrders, setDailyOrders] = useState(65);
  const [avgTicketInr, setAvgTicketInr] = useState(260);

  // Outlet Setup Inquiry Form state
  const [outletName, setOutletName] = useState('');
  const [cityArea, setCityArea] = useState('');
  const [serviceType, setServiceType] = useState<'hybrid' | 'street_counter' | 'takeaway'>('hybrid');
  const [tableCount, setTableCount] = useState('12');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [honeypotWebsite, setHoneypotWebsite] = useState('');
  const [submittingForm, setSubmittingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedInquiry, setSubmittedInquiry] = useState<{
    summary: string;
    outletName: string;
    ownerEmail: string;
    delivered: boolean;
    recipients: string[];
    statusMessage: string;
  } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Respect prefers-reduced-motion for auto-advancing hero slider
  useEffect(() => {
    if (sliderPaused || typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [sliderPaused]);

  const activeOutlets = useMemo(
    () => restaurants.filter((r) => r.isActive !== false),
    [restaurants]
  );

  const primaryDemoRestaurant = activeOutlets[0] ?? restaurants[0];
  const currentHeroSlide = HERO_SLIDES[heroSlideIdx];
  const activeStep = JOURNEY_STEPS[activeStepIdx];

  const monthlyRevenue = dailyOrders * avgTicketInr * 30;
  const aggregatorFeeSavedMonthly = Math.round(monthlyRevenue * 0.2);
  const annualSavings = aggregatorFeeSavedMonthly * 12;

  const formatInr = (value: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePrevSlide = () => {
    setSliderPaused(true);
    setHeroSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const handleNextSlide = () => {
    setSliderPaused(true);
    setHeroSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanOutlet = outletName.trim();
    const cleanOwner = ownerName.trim();
    const cleanPhone = ownerPhone.trim();
    const cleanEmail = ownerEmail.trim().toLowerCase();
    const digitsOnly = cleanPhone.replace(/\D/g, '');

    if (!cleanOutlet) {
      setFormError('Please enter your restaurant or cafe name.');
      return;
    }
    if (!cleanOwner) {
      setFormError('Please enter the owner or manager name.');
      return;
    }
    if (digitsOnly.length < 10) {
      setFormError('Please enter a valid 10-digit phone or WhatsApp number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address for your outlet login setup.');
      return;
    }

    const modeLabel =
      serviceType === 'hybrid'
        ? `Dine-In Tables (${tableCount || '10'} tables) + Counter`
        : serviceType === 'street_counter'
          ? 'Street Counter Queue Only'
          : 'Takeaway Desk & Pickup';

    const summary = [
      `Kasa QR Outlet Setup Request`,
      `Restaurant: ${cleanOutlet}`,
      `City / Area: ${cityArea.trim() || 'Not specified'}`,
      `Service Layout: ${modeLabel}`,
      `Contact Person: ${cleanOwner}`,
      `Phone / WhatsApp: ${cleanPhone}`,
      `Email: ${cleanEmail}`,
    ].join('\n');

    setSubmittingForm(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outletName: cleanOutlet,
          cityArea: cityArea.trim(),
          serviceType,
          tableCount,
          ownerName: cleanOwner,
          ownerPhone: cleanPhone,
          ownerEmail: cleanEmail,
          website: honeypotWebsite,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        delivered?: boolean;
        recipients?: string[];
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        setFormError(data.error || 'Could not submit your setup request. Please try again.');
        return;
      }

      const recipients =
        Array.isArray(data.recipients) && data.recipients.length > 0
          ? data.recipients
          : ['mahishika.digital@gmail.com', 'designerpin2@gmail.com'];

      setSubmittedInquiry({
        summary,
        outletName: cleanOutlet,
        ownerEmail: cleanEmail,
        delivered: Boolean(data.delivered),
        recipients,
        statusMessage:
          data.message || `Inquiry routed to Super Admin (${recipients.join(', ')}).`,
      });
    } catch {
      const defaultRecipients = ['mahishika.digital@gmail.com', 'designerpin2@gmail.com'];
      setSubmittedInquiry({
        summary,
        outletName: cleanOutlet,
        ownerEmail: cleanEmail,
        delivered: false,
        recipients: defaultRecipients,
        statusMessage:
          'We saved your details below — click "Send via Email App" to email the Super Admin team directly.',
      });
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleCopySummary = async () => {
    if (!submittedInquiry) return;
    try {
      await navigator.clipboard.writeText(submittedInquiry.summary);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const navLinks = [
    { id: 'problem', label: 'Problem' },
    { id: 'how-it-works', label: 'How It Works' },
    { id: 'capabilities', label: 'Capabilities' },
    { id: 'compare', label: 'Compare' },
    { id: 'demo', label: 'Live Stores' },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#FFFFFF] text-[#141413] flex flex-col overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#141413] focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-[#E5E5E0]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-xl font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0"
          >
            Kasa
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#575752]"
            aria-label="Primary navigation"
          >
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="py-1 border-b-2 border-transparent hover:text-[#141413] hover:border-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => scrollToSection('setup-form')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book a Setup
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#E5E5E0] text-[#141413] hover:bg-[#F7F7F5] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            className="md:hidden bg-white border-b border-[#E5E5E0] px-4 py-3 space-y-1 shadow-sm"
            aria-label="Mobile navigation"
          >
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="w-full text-left min-h-[44px] px-3 rounded-lg text-sm font-medium text-[#141413] hover:bg-[#F7F7F5] transition-colors cursor-pointer"
              >
                {link.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {/* 1. HERO SECTION — Proposition + Multi-Image Interactive Feature Slider */}
        <section className="bg-white pt-10 pb-14 sm:pt-16 sm:pb-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 sm:space-y-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
                <p className="text-xs sm:text-sm font-medium text-[#575752]">
                  Kasa QR Cafe &amp; Counter Ordering · Built for Indian Cafes, Tables &amp; Counters
                </p>

                <h1 className="font-display text-[clamp(2.25rem,3.9vw,3.45rem)] font-semibold leading-[1.08] tracking-tight text-[#141413] max-w-xl">
                  Turn every table and counter into a self-ordering lane.
                </h1>

                <p className="text-base text-[#575752] leading-relaxed max-w-xl">
                  Place a scannable QR code at each table or pickup desk. Guests scan with their
                  phone camera, browse your live digital menu, pay via UPI, card, or cash at the
                  counter, and get pinged the moment the kitchen marks their order ready.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToSection('setup-form')}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Request Outlet Setup
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenRestaurantDemo(primaryDemoRestaurant?.id || 'swad-41', 'dine_in', '3')
                    }
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-[#D8D8D1] bg-white hover:bg-[#F7F7F5] text-[#141413] text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Try Live Menu
                    <ExternalLink className="w-4 h-4 text-[#575752]" />
                  </button>
                </div>

                <p className="text-xs text-[#6B6B65]">
                  Dedicated public URL (
                  <span className="font-mono text-[#141413]">yourdomain.com/yourcafe</span>) and
                  private staff login (
                  <span className="font-mono text-[#141413]">/yourcafe/login</span>) included for
                  every partner.
                </p>
              </div>

              {/* Right Column: Interactive Multi-Feature Indian Photo Slider */}
              <div
                className="lg:col-span-7 flex flex-col space-y-3"
                onMouseEnter={() => setSliderPaused(true)}
                onMouseLeave={() => setSliderPaused(false)}
                aria-roledescription="carousel"
                aria-label="Kasa QR ordering feature highlights"
              >
                <div className="relative flex-1 rounded-2xl overflow-hidden border border-[#E5E5E0] bg-[#F7F7F5] min-h-[280px] sm:min-h-[380px] lg:min-h-[430px]">
                  <ResilientEditorialImage
                    key={currentHeroSlide.id}
                    src={currentHeroSlide.image}
                    alt={currentHeroSlide.alt}
                    caption={currentHeroSlide.title}
                    className="w-full h-full object-cover"
                  />

                  {/* Measured contrast scrim for bottom feature caption */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5 sm:p-6 flex items-end justify-between gap-4">
                    <div className="space-y-1 max-w-lg">
                      <p className="font-mono tabular-nums text-[11px] font-semibold text-white/85">
                        {currentHeroSlide.index} / 0{HERO_SLIDES.length} · {currentHeroSlide.label}
                      </p>
                      <h2 className="font-display text-lg sm:text-2xl font-semibold text-white leading-snug">
                        {currentHeroSlide.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                        {currentHeroSlide.caption}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handlePrevSlide}
                        aria-label="Previous feature slide"
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-white/95 hover:bg-white text-[#141413] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextSlide}
                        aria-label="Next feature slide"
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-white/95 hover:bg-white text-[#141413] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Feature Slide Selector Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {HERO_SLIDES.map((slide, idx) => {
                    const isActive = idx === heroSlideIdx;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => {
                          setSliderPaused(true);
                          setHeroSlideIdx(idx);
                        }}
                        aria-current={isActive ? 'true' : undefined}
                        className={`min-h-[42px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[#166534] bg-[#166534]/[0.05] text-[#141413]'
                            : 'border-[#E5E5E0] bg-white text-[#575752] hover:border-[#C5C5BD] hover:text-[#141413]'
                        }`}
                      >
                        <p className="text-xs font-semibold truncate">
                          <span className="font-mono tabular-nums text-[#166534] mr-1.5">
                            {slide.index}
                          </span>
                          {slide.label}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Full-Width Quantified Proof Strip directly below the Hero Split */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-b border-[#E5E5E0] divide-y sm:divide-y-0 lg:divide-x divide-[#E5E5E0]">
              <div className="py-6 pr-4 lg:px-6 lg:first:pl-0">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#141413]">
                  0%
                </p>
                <p className="text-xs sm:text-sm text-[#575752] mt-1">
                  Commission on every dine-in, takeaway, and counter order
                </p>
              </div>
              <div className="py-6 pl-4 lg:px-6">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#141413]">
                  &lt; 15 sec
                </p>
                <p className="text-xs sm:text-sm text-[#575752] mt-1">
                  Camera scan to live digital menu with zero app install
                </p>
              </div>
              <div className="py-6 pr-4 lg:px-6">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#141413]">
                  1–100 QRs
                </p>
                <p className="text-xs sm:text-sm text-[#575752] mt-1">
                  Numbered table stickers &amp; counter posters printable in one batch
                </p>
              </div>
              <div className="py-6 pl-4 lg:px-6 lg:last:pr-0">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#141413]">
                  4 Stages
                </p>
                <p className="text-xs sm:text-sm text-[#575752] mt-1">
                  Live kitchen sync from Incoming Queue to Order Complete
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. PROBLEM STATEMENT VS. SOLUTION — WITH RELATABLE INDIAN PAIN-POINT PHOTOS */}
        <section id="problem" className="bg-[#F7F7F5] border-t border-b border-[#E5E5E0] py-16 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-medium text-[#166534]">
                Problem Statement &amp; Operational Solution
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#141413]">
                Why busy Indian cafes and street counters lose orders during rush hour
              </h2>
              <p className="text-sm sm:text-base text-[#575752] leading-relaxed">
                Most outlets do not have a demand problem—they have an ordering bottleneck. See the
                everyday floor pain points below and how Kasa resolves each one cleanly.
              </p>
            </div>

            <div className="space-y-8">
              {PROBLEM_GROUPS.map((group, groupIdx) => (
                <div
                  key={group.id}
                  className="bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
                >
                  {/* Visual Pain-Point Photograph */}
                  <div
                    className={`lg:col-span-5 flex flex-col bg-[#FAF9F7] border-b lg:border-b-0 ${
                      groupIdx % 2 === 1
                        ? 'lg:order-2 lg:border-l border-[#E5E5E0]'
                        : 'lg:border-r border-[#E5E5E0]'
                    }`}
                  >
                    <div className="flex-1 min-h-[240px] sm:min-h-[300px]">
                      <ResilientEditorialImage
                        src={group.image}
                        alt={group.imageAlt}
                        caption={group.imageCaption}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="px-5 py-3.5 text-xs font-medium text-[#575752] border-t border-[#E5E5E0] bg-white">
                      Everyday floor reality: {group.imageCaption}
                    </p>
                  </div>

                  {/* Paired Problem -> Solution Details */}
                  <div className="lg:col-span-7 divide-y divide-[#ECECE7]">
                    {group.items.map((item) => (
                      <article key={item.num} className="p-6 sm:p-8 space-y-4">
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-[#6B6B65]">
                            <span className="font-mono tabular-nums">{item.num}.</span> Pain Point
                          </p>
                          <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#141413]">
                            {item.title}
                          </h3>
                          <p className="text-sm text-[#575752] leading-relaxed">{item.problem}</p>
                        </div>

                        <div className="pt-3 border-t border-[#F0F0EC] space-y-1">
                          <p className="text-xs font-semibold text-[#166534]">How Kasa Solves It</p>
                          <p className="text-sm text-[#141413] leading-relaxed">{item.solution}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. HOW THE SYSTEM WORKS — SINGLE TAB SET IN BODY + AUTHENTIC INDIAN IMAGERY */}
        <section id="how-it-works" className="bg-white py-16 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            {/* Clean Section Header (duplicate top tabs removed) */}
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-medium text-[#166534]">
                How the System Works
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#141413]">
                From table scan to kitchen handover in four smooth steps
              </h2>
              <p className="text-sm sm:text-base text-[#575752] leading-relaxed">
                Select any stage in the journey below to see how guests, cashiers, and kitchen
                chefs stay in sync from start to finish.
              </p>
            </div>

            {/* Body Container: Horizontal Step Tabs on Top + Left Image / Right Content Split */}
            <div className="space-y-5">
              {/* Horizontal 4-Step Tab Bar */}
              <div
                className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
                role="tablist"
                aria-label="Four-step QR ordering journey"
              >
                {JOURNEY_STEPS.map((step, idx) => {
                  const isCurrent = idx === activeStepIdx;
                  return (
                    <button
                      key={step.index}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      onClick={() => setActiveStepIdx(idx)}
                      className={`min-h-[56px] text-left px-4 py-3.5 rounded-xl border transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-[#166534] bg-[#166534]/[0.05] text-[#141413]'
                          : 'border-[#E5E5E0] bg-[#FAF9F7] text-[#575752] hover:bg-white hover:border-[#C5C5BD] hover:text-[#141413]'
                      }`}
                    >
                      <p className="text-xs sm:text-sm font-semibold text-[#141413] whitespace-nowrap truncate">
                        <span className="font-mono tabular-nums text-xs text-[#166534] mr-1.5">
                          {step.index}.
                        </span>
                        {step.shortLabel}
                      </p>
                      <p className="text-[11px] text-[#6B6B65] mt-0.5 truncate">
                        {isCurrent ? 'Active stage' : `View step ${step.index}`}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Balanced 2-Column Content Card: Left Image, Right Step Details */}
              <div className="bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                {/* Left-Hand Side: Authentic Indian Photo */}
                <div className="lg:col-span-6 min-h-[260px] sm:min-h-[340px] lg:min-h-[420px] bg-[#F2F2EE] border-b lg:border-b-0 lg:border-r border-[#E5E5E0]">
                  <ResilientEditorialImage
                    key={activeStep.index}
                    src={activeStep.image}
                    alt={activeStep.imageAlt}
                    caption={activeStep.imageCaption}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Right-Hand Side: Active Step Content */}
                <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <p className="text-xs font-semibold text-[#166534]">
                      Step {activeStep.index} of 04 · {activeStep.shortLabel}
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413] leading-snug">
                      {activeStep.title}
                    </h3>
                    <p className="text-sm sm:text-base text-[#575752] leading-relaxed">
                      {activeStep.summary}
                    </p>

                    <ul className="space-y-3 pt-1">
                      {activeStep.details.map((detail) => (
                        <li
                          key={detail}
                          className="flex items-start gap-2.5 text-sm text-[#141413] leading-relaxed"
                        >
                          <Check
                            className="w-4 h-4 text-[#166534] shrink-0 mt-1"
                            aria-hidden="true"
                          />
                          <span>{detail}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-[#ECECE7] space-y-2">
                    <p className="text-xs sm:text-sm font-medium text-[#575752]">
                      Outcome: <span className="text-[#141413]">{activeStep.outcome}</span>
                    </p>
                    <p className="text-xs text-[#6B6B65]">
                      Want to test this live on your phone? Scroll to{' '}
                      <button
                        type="button"
                        onClick={() => scrollToSection('demo')}
                        className="text-[#166534] font-semibold hover:underline cursor-pointer"
                      >
                        Live Partner Stores
                      </button>{' '}
                      and scan a restaurant QR code.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. CORE CAPABILITIES — ASYMMETRIC BENTO GRID */}
        <section
          id="capabilities"
          className="bg-[#F7F7F5] border-t border-b border-[#E5E5E0] py-16 sm:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-medium text-[#166534]">
                Built for Real Restaurant Operations
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#141413]">
                Everything an independent cafe or multi-outlet group needs
              </h2>
              <p className="text-sm sm:text-base text-[#575752] leading-relaxed">
                Designed around daily service realities—fast menu editing, multi-chef kitchen
                coordination, printable QR sheets, and clean financial reporting.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <article className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[#6B6B65]">
                      01 · Kitchen Display System
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#141413] leading-snug">
                      Live 4-stage kitchen board with multi-chef sign-in
                    </h3>
                    <p className="text-sm text-[#575752] leading-relaxed">
                      Assign multiple chefs, managers, and cashiers to the same outlet. Tickets
                      move from Incoming Queue to Preparing, Ready to Pick, and Order Complete with
                      instant customer pings. Older completed cards automatically clear after 2
                      minutes while keeping the latest 4 visible.
                    </p>
                  </div>
                  <p className="text-xs font-medium text-[#166534] pt-2 border-t border-[#ECECE7]">
                    Runs on any tablet, phone, or kitchen monitor
                  </p>
                </div>
                <div className="sm:col-span-6 min-h-[240px]">
                  <ResilientEditorialImage
                    src={indianKitchenKdsImg}
                    alt="Indian head chef checking a mounted kitchen display tablet while plating fresh Indian dishes"
                    caption="Live Kitchen Display System"
                    className="w-full h-full object-cover"
                  />
                </div>
              </article>

              <article className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E5E0] p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <p className="text-xs font-medium text-[#6B6B65]">
                    02 · Fast Menu Setup &amp; Pamphlet Scanner
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-[#141413] leading-snug">
                    Snap your printed menu to upload every dish in one go
                  </h3>
                  <p className="text-sm text-[#575752] leading-relaxed">
                    Take a photo of your existing printed pamphlet and import dish names,
                    categories, prices, and veg/non-veg markers automatically. Restaurant admins
                    can then edit prices, add or rename categories, upload dish photos (up to 500
                    KB), and pause out-of-stock dishes anytime.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#ECECE7]">
                  <div>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#141413]">
                      500 KB
                    </p>
                    <p className="text-xs text-[#6B6B65]">Direct dish photo upload</p>
                  </div>
                  <div>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#141413]">
                      1-Tap
                    </p>
                    <p className="text-xs text-[#6B6B65]">In-stock / pause toggle</p>
                  </div>
                </div>
              </article>

              <article className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E5E0] p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <p className="text-xs font-medium text-[#6B6B65]">
                    03 · Printable QR Sticker Studio
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-[#141413] leading-snug">
                    Generate 10, 20, or 100 table stickers in one click
                  </h3>
                  <p className="text-sm text-[#575752] leading-relaxed">
                    Enter your restaurant name, short tagline, and table count. Kasa generates
                    light-mode, print-ready Table Stickers, Street Queue standees, and Takeaway
                    Desk posters—complete with test-scan buttons and clean 2-column A4 print
                    sheets.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#ECECE7]">
                  <div>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#141413]">
                      Light Mode
                    </p>
                    <p className="text-xs text-[#6B6B65]">Ink-friendly crisp posters</p>
                  </div>
                  <div>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#141413]">
                      3 Modes
                    </p>
                    <p className="text-xs text-[#6B6B65]">Table, Street &amp; Takeaway</p>
                  </div>
                </div>
              </article>

              <article className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[#6B6B65]">
                      04 · Branded URLs, Order Ledger &amp; Daily P&amp;L
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#141413] leading-snug">
                      Dedicated outlet URLs, daily profit tracking, and read-only audit history
                    </h3>
                    <p className="text-sm text-[#575752] leading-relaxed">
                      Each partner gets a memorable storefront URL (
                      <span className="font-mono text-xs text-[#141413]">/yourcafe</span>) and a
                      private admin login URL (
                      <span className="font-mono text-xs text-[#141413]">/yourcafe/login</span>).
                      Log daily expenses (ingredients, wages, gas, packaging), export sales
                      reports, and review a tamper-proof read-only Order History.
                    </p>
                  </div>
                  <p className="text-xs font-medium text-[#166534] pt-2 border-t border-[#ECECE7]">
                    Isolated customer phone privacy &amp; role-verified security rules
                  </p>
                </div>
                <div className="sm:col-span-6 min-h-[240px]">
                  <ResilientEditorialImage
                    src={indianCounterPickupImg}
                    alt="Happy Indian guest holding a smartphone collecting a fresh takeaway order at a sunlit cafe counter"
                    caption="Fast Counter Pickup & Ready Pings"
                    className="w-full h-full object-cover"
                  />
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 5. COMPETITOR ANALYSIS & SAVINGS ESTIMATOR */}
        <section id="compare" className="bg-white py-16 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-medium text-[#166534]">
                Competitor Analysis
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#141413]">
                How Kasa compares to legacy POS terminals, aggregators, and PDF menus
              </h2>
              <p className="text-sm sm:text-base text-[#575752] leading-relaxed">
                Before adopting any ordering tool, restaurant owners weigh commission fees,
                hardware costs, and guest friction. Here is how Kasa stacks up across everyday
                operations.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E5E0] overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[720px]">
                  <thead>
                    <tr className="border-b border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#575752]">
                      <th scope="col" className="py-4 px-5 w-[28%]">
                        Capability
                      </th>
                      <th
                        scope="col"
                        className="py-4 px-5 w-[20%] bg-[#166534]/[0.06] text-[#141413] border-x border-[#E5E5E0]"
                      >
                        Kasa QR Platform
                      </th>
                      <th scope="col" className="py-4 px-5 w-[18%]">
                        Legacy POS Suites
                      </th>
                      <th scope="col" className="py-4 px-5 w-[17%]">
                        Dining Aggregators
                      </th>
                      <th scope="col" className="py-4 px-5 w-[17%]">
                        Static PDF QR
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECECE7] text-sm">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.feature} className="hover:bg-[#FAF9F7]/60 transition-colors">
                        <th
                          scope="row"
                          className="py-4 px-5 font-medium text-[#141413] align-top"
                        >
                          {row.feature}
                        </th>
                        <td className="py-4 px-5 bg-[#166534]/[0.04] border-x border-[#E5E5E0] font-semibold text-[#166534] align-top">
                          <span className="inline-flex items-start gap-2">
                            <Check
                              className="w-4 h-4 shrink-0 mt-0.5 text-[#166534]"
                              aria-hidden="true"
                            />
                            <span className="tabular-nums">{row.kasa}</span>
                          </span>
                        </td>
                        <td className="py-4 px-5 text-[#575752] align-top tabular-nums">
                          {row.legacyPos}
                        </td>
                        <td className="py-4 px-5 text-[#575752] align-top tabular-nums">
                          {row.aggregators}
                        </td>
                        <td className="py-4 px-5 text-[#6B6B65] align-top tabular-nums">
                          <span className="inline-flex items-start gap-1.5">
                            <Minus
                              className="w-3.5 h-3.5 shrink-0 mt-1 text-[#A1A19A]"
                              aria-hidden="true"
                            />
                            <span>{row.pdfQr}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Interactive Commission Savings Estimator */}
            <div className="rounded-2xl border border-[#E5E5E0] bg-[#FAF9F7] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#166534]">
                    Interactive Margin Calculator
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-[#141413]">
                    Estimate how much commission you keep every month
                  </h3>
                  <p className="text-sm text-[#575752]">
                    Adjust your average daily order volume and ticket size to compare 0% Kasa QR
                    ordering against a typical 20% aggregator commission.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-[#141413] mb-2">
                      <label htmlFor="calc-daily-orders">Daily dine-in &amp; counter orders</label>
                      <span className="font-mono tabular-nums font-semibold">
                        {dailyOrders} orders / day
                      </span>
                    </div>
                    <input
                      id="calc-daily-orders"
                      type="range"
                      min={15}
                      max={300}
                      step={5}
                      value={dailyOrders}
                      onChange={(e) => setDailyOrders(Number(e.target.value))}
                      className="w-full accent-[#166534] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-[#141413] mb-2">
                      <label htmlFor="calc-avg-ticket">Average order value (INR)</label>
                      <span className="font-mono tabular-nums font-semibold">
                        {formatInr(avgTicketInr)}
                      </span>
                    </div>
                    <input
                      id="calc-avg-ticket"
                      type="range"
                      min={80}
                      max={1500}
                      step={20}
                      value={avgTicketInr}
                      onChange={(e) => setAvgTicketInr(Number(e.target.value))}
                      className="w-full accent-[#166534] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white rounded-xl border border-[#E5E5E0] p-5 space-y-1">
                  <p className="text-xs font-medium text-[#6B6B65]">Monthly Order Volume</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#141413]">
                    {formatInr(monthlyRevenue)}
                  </p>
                  <p className="text-xs text-[#575752]">
                    {dailyOrders * 30} monthly orders processed
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-[#166534]/40 p-5 space-y-1">
                  <p className="text-xs font-semibold text-[#166534]">
                    Commission Retained / Month
                  </p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#166534]">
                    {formatInr(aggregatorFeeSavedMonthly)}
                  </p>
                  <p className="text-xs text-[#575752]">
                    {formatInr(annualSavings)} saved per year vs. 20% fee
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. LIVE PARTNER STORES — SCANNABLE PHONE QR CODE ON THE RIGHT-HAND SIDE */}
        <section
          id="demo"
          className="bg-[#F7F7F5] border-t border-b border-[#E5E5E0] py-16 sm:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-medium text-[#166534]">
                Live Partner Storefronts
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#141413]">
                Scan a live restaurant QR right on your phone
              </h2>
              <p className="text-sm sm:text-base text-[#575752] leading-relaxed">
                Point your phone camera at any partner QR code below to open their real digital
                menu, customize dishes, and experience the Kasa guest flow firsthand.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {activeOutlets.slice(0, 4).map((outlet) => {
                const publicUrl = getRestaurantPublicUrl(
                  outlet.customUrl,
                  outlet.id,
                  outlet.username
                );
                const slugPath = outlet.username
                  ? `/${outlet.username}`
                  : `/?restaurant=${outlet.id}`;
                const availableCount = outlet.menu.filter((m) => m.isAvailable).length;

                return (
                  <article
                    key={outlet.id}
                    className="bg-white rounded-2xl border border-[#E5E5E0] p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
                  >
                    {/* Left: Outlet Information */}
                    <div className="flex-1 min-w-0 space-y-2.5">
                      <p className="text-xs text-[#6B6B65]">
                        <span>
                          {outlet.venueMode === 'street_counter'
                            ? 'Street Counter Queue'
                            : 'Cafe & Table Service'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{availableCount} live dishes</span>
                      </p>

                      <h3 className="font-display text-2xl font-semibold text-[#141413]">
                        {outlet.name}
                      </h3>

                      <p className="text-sm text-[#575752] leading-relaxed">{outlet.subtitle}</p>

                      {outlet.address && (
                        <p className="text-xs text-[#6B6B65] leading-relaxed">{outlet.address}</p>
                      )}

                      <p className="text-xs font-mono text-[#6B6B65] pt-1 break-all">
                        URL: <span className="text-[#141413]">{slugPath}</span>
                      </p>
                    </div>

                    {/* Right-Hand Side: Scannable Restaurant QR Code */}
                    <div className="shrink-0 w-full sm:w-auto flex flex-col items-center rounded-2xl border border-[#E5E5E0] bg-[#FAF9F7] p-4 text-center space-y-2">
                      <div className="rounded-xl bg-white p-2.5 border border-[#ECECE7]">
                        <QRCodeSVG
                          value={publicUrl}
                          size={128}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#141413"
                          aria-label={`QR code for ${outlet.name}`}
                        />
                      </div>
                      <p className="text-[11px] font-semibold text-[#141413]">
                        Scan on your phone
                      </p>
                      <p className="text-[10px] text-[#6B6B65]">Opens {outlet.name} menu</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. CONVERSION: OUTLET SETUP FORM (EMAILS SUPER ADMIN) & FAQ */}
        <section id="setup-form" className="bg-white py-16 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            {/* Left: Onboarding Request Form */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <p className="text-xs sm:text-sm font-medium text-[#166534]">
                  Launch Your Restaurant on Kasa
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#141413]">
                  Get your custom URL and printable QR pack
                </h2>
                <p className="text-sm sm:text-base text-[#575752] leading-relaxed">
                  Fill out your outlet details below. Your request is delivered directly to the
                  Kasa Super Admin team so we can activate your storefront URL, admin logins, and
                  table QR pack.
                </p>
              </div>

              {submittedInquiry ? (
                <div
                  className="rounded-2xl border border-[#166534]/30 bg-[#166534]/[0.04] p-6 sm:p-7 space-y-4"
                  role="status"
                  aria-live="polite"
                >
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#166534]">
                      {submittedInquiry.delivered
                        ? 'Email Delivered to Super Admin'
                        : 'Setup Request Ready to Send'}
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#141413]">
                      {submittedInquiry.delivered
                        ? `Request sent for ${submittedInquiry.outletName}`
                        : `Ready to onboard ${submittedInquiry.outletName}`}
                    </h3>
                    <p className="text-sm text-[#575752] leading-relaxed">
                      {submittedInquiry.statusMessage}
                    </p>
                  </div>

                  <pre className="text-xs font-mono bg-white border border-[#E5E5E0] rounded-xl p-4 text-[#141413] whitespace-pre-wrap leading-relaxed">
                    {submittedInquiry.summary}
                  </pre>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {!submittedInquiry.delivered && (
                      <a
                        href={`mailto:${submittedInquiry.recipients.join(',')}?subject=${encodeURIComponent(
                          `Kasa QR Setup — ${submittedInquiry.outletName}`
                        )}&body=${encodeURIComponent(submittedInquiry.summary)}`}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Mail className="w-4 h-4" />
                        Open Email App
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D8D8D1] bg-white hover:bg-[#F7F7F5] text-[#141413] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedSummary ? (
                        <Check className="w-4 h-4 text-[#166534]" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#575752]" />
                      )}
                      {copiedSummary ? 'Copied Summary' : 'Copy Details'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubmittedInquiry(null)}
                      className="min-h-[44px] px-3 py-2 text-xs font-medium text-[#575752] hover:text-[#141413] cursor-pointer"
                    >
                      Submit Another Outlet
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleInquirySubmit}
                  noValidate
                  className="rounded-2xl border border-[#E5E5E0] bg-[#FAF9F7] p-6 sm:p-7 space-y-4"
                >
                  {/* Hidden anti-spam honeypot field */}
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="setup-website">Website</label>
                    <input
                      id="setup-website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypotWebsite}
                      onChange={(e) => setHoneypotWebsite(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="setup-outlet-name"
                        className="block text-xs font-medium text-[#141413] mb-1.5"
                      >
                        Restaurant / Cafe Name *
                      </label>
                      <input
                        id="setup-outlet-name"
                        type="text"
                        required
                        value={outletName}
                        onChange={(e) => setOutletName(e.target.value)}
                        placeholder="e.g. Chai & Tawa House"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D8D1] bg-white text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="setup-city"
                        className="block text-xs font-medium text-[#141413] mb-1.5"
                      >
                        City / Locality
                      </label>
                      <input
                        id="setup-city"
                        type="text"
                        value={cityArea}
                        onChange={(e) => setCityArea(e.target.value)}
                        placeholder="e.g. Connaught Place, New Delhi"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D8D1] bg-white text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="setup-service-type"
                        className="block text-xs font-medium text-[#141413] mb-1.5"
                      >
                        Service Layout
                      </label>
                      <select
                        id="setup-service-type"
                        value={serviceType}
                        onChange={(e) =>
                          setServiceType(e.target.value as 'hybrid' | 'street_counter' | 'takeaway')
                        }
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D8D1] bg-white text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                      >
                        <option value="hybrid">Dine-In Tables + Counter</option>
                        <option value="street_counter">Street Counter Queue Only</option>
                        <option value="takeaway">Takeaway Desk &amp; Pickup</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="setup-tables"
                        className="block text-xs font-medium text-[#141413] mb-1.5"
                      >
                        Number of Tables (if applicable)
                      </label>
                      <input
                        id="setup-tables"
                        type="number"
                        min={1}
                        max={100}
                        disabled={serviceType !== 'hybrid'}
                        value={tableCount}
                        onChange={(e) => setTableCount(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D8D1] bg-white disabled:bg-[#F2F2EE] disabled:text-[#6B6B65] font-mono tabular-nums text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="setup-owner"
                        className="block text-xs font-medium text-[#141413] mb-1.5"
                      >
                        Owner / Manager Name *
                      </label>
                      <input
                        id="setup-owner"
                        type="text"
                        required
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Full name"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D8D1] bg-white text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="setup-phone"
                        className="block text-xs font-medium text-[#141413] mb-1.5"
                      >
                        Phone / WhatsApp Number *
                      </label>
                      <input
                        id="setup-phone"
                        type="tel"
                        required
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        placeholder="10-digit mobile number"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D8D1] bg-white text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="setup-email"
                      className="block text-xs font-medium text-[#141413] mb-1.5"
                    >
                      Admin Email Address *
                    </label>
                    <input
                      id="setup-email"
                      type="email"
                      required
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="owner@yourrestaurant.com"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D8D1] bg-white text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
                    />
                  </div>

                  {formError && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl px-3.5 py-2.5"
                    >
                      {formError}
                    </p>
                  )}

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={submittingForm}
                      className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {submittingForm ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Sending to Super Admin...
                        </>
                      ) : (
                        <>
                          Request Free Onboarding
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                    <p className="text-xs text-[#6B6B65]">
                      Sent straight to our Super Admin inbox.
                    </p>
                  </div>
                </form>
              )}
            </div>

            {/* Right: Accessible FAQ Accordion */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2">
                <p className="text-xs sm:text-sm font-medium text-[#166534]">
                  Common Questions
                </p>
                <h2 className="font-display text-3xl font-semibold tracking-tight text-[#141413]">
                  Answers for restaurant owners
                </h2>
              </div>

              <div className="divide-y divide-[#E5E5E0] border-t border-b border-[#E5E5E0]">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div key={item.q} className="py-4">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between gap-4 text-left py-1 cursor-pointer"
                      >
                        <span className="text-sm sm:text-base font-semibold text-[#141413]">
                          {item.q}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#575752] shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p className="text-sm text-[#575752] leading-relaxed pt-2.5 pr-6">
                          {item.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-[#FAF9F7] border-t border-[#E5E5E0] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <p className="font-display text-lg font-semibold text-[#141413]">Kasa</p>
            <p className="text-xs text-[#575752]">
              QR Cafe &amp; Counter Ordering Platform · Design and maintained by @mahishika.digital
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#575752]">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => scrollToSection('setup-form')}
              className="text-[#166534] font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book a Setup
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
