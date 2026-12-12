import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowDown,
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
import { getOnboardingTrackerUrl, getRestaurantPublicUrl } from '../firebase';
import { submitPublicOnboardingLead } from '../hooks/useOnboarding';
import { KasaQrLogo } from './KasaQrLogo';
import { getIndianPhoneError, normalizeIndianPhoneInput } from '../utils/validation';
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
  onOpenStories: () => void;
  onOpenOnboardingTracker?: (trackingCode: string) => void;
}

interface HeroSlide {
  id: string;
  index: string;
  label: string;
  title: string;
  caption: string;
  accentHex: string;
  image: string;
  alt: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'table-qr',
    index: '01',
    label: 'QR Table Ordering',
    title: 'Digital Menu QR Code at Every Table',
    caption:
      'Diners scan a tabletop Quick Response (QR) code standee to open your digital menu for restaurants right in their phone browser—zero app downloads.',
    accentHex: '#EA580C',
    image: indianTableQrImg,
    alt: 'Smiling Indian friends at a sunlit cafe table scanning a matte white QR menu standee with a smartphone beside dosa and masala chai',
  },
  {
    id: 'upi-track',
    index: '02',
    label: 'Self Ordering & UPI',
    title: 'Contactless Ordering System with Online Pay',
    caption:
      'Our self ordering system for restaurants lets guests pick Full, Half, or Quarter plates, set spice levels, and pay via Unified Payments Interface (UPI), card, or cash.',
    accentHex: '#D97706',
    image: indianUpiTrackImg,
    alt: 'Indian cafe guest holding a smartphone viewing a digital menu QR code ordering screen beside South Indian filter coffee and medu vada',
  },
  {
    id: 'kitchen-kds',
    index: '03',
    label: 'Kitchen Display',
    title: '4-Stage Live Kitchen Display System (KDS)',
    caption:
      'Chefs run fast restaurant order taking software on any tablet or phone—moving tickets smoothly from Incoming Queue to Ready to Pick.',
    accentHex: '#0F5132',
    image: indianKitchenKdsImg,
    alt: 'Indian head chef in a bright modern open kitchen glancing at a mounted tablet kitchen display system while plating curry and kulcha',
  },
  {
    id: 'counter-pickup',
    index: '04',
    label: 'Counter Pickup',
    title: 'Calm Cafe & Takeaway Counter Ordering',
    caption:
      'Built for busy cafe ordering in India—automatic token numbers and instant phone ready chimes clear evening street-counter and takeaway rushes calmly.',
    accentHex: '#0F766E',
    image: indianCounterPickupImg,
    alt: 'Smiling Indian customer holding a phone while collecting a kraft takeaway bag at a sunlit Indian cafe pickup counter with a white QR code ordering standee',
  },
];

interface JourneyStep {
  index: string;
  shortLabel: string;
  tabAccent: {
    activeBorder: string;
    activeBg: string;
    numberColor: string;
    buttonBg: string;
    kickerColor: string;
  };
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
    shortLabel: 'Place QR Code',
    tabAccent: {
      activeBorder: 'border-[#EA580C]',
      activeBg: 'bg-[#FFF7ED]',
      numberColor: 'text-[#C2410C]',
      buttonBg: 'bg-[#EA580C] hover:bg-[#C2410C]',
      kickerColor: 'text-[#C2410C]',
    },
    title: 'Generate & print table Quick Response (QR) code standees in 15 minutes',
    summary:
      'Our table QR code ordering software lets you enter your table count—10, 20, or up to 100—and print clean Table Stickers, Street Queue posters, or Takeaway Desk standees directly from your admin panel.',
    details: [
      'Each table sticker knows its exact table number, powering a true restaurant table ordering system where your kitchen never guesses where to serve.',
      'Street counters, dhabas, and takeaway desks get one express walk-up digital menu QR code poster for fast queues.',
      'Prints cleanly on regular A4 paper in a crisp 2-column layout with your cafe name and tagline.',
    ],
    outcome: 'Live on your tables in under 15 minutes—no special Point of Sale (POS) machines or wiring required.',
    image: indianTableQrImg,
    imageAlt: 'Indian cafe diners scanning a clean tabletop QR code menu standee with a smartphone',
    imageCaption: 'Branded tabletop QR code ordering standee at an Indian cafe',
  },
  {
    index: '02',
    shortLabel: 'Scan & Order',
    tabAccent: {
      activeBorder: 'border-[#D97706]',
      activeBg: 'bg-[#FFFBEB]',
      numberColor: 'text-[#B45309]',
      buttonBg: 'bg-[#D97706] hover:bg-[#B45309]',
      kickerColor: 'text-[#B45309]',
    },
    title: 'Guests scan your QR menu with online ordering—zero app install',
    summary:
      'No app store download and no sign-up password. Your colourful digital menu for restaurants opens immediately in Chrome or Safari on any smartphone for effortless contactless self-ordering.',
    details: [
      'Diners filter Veg / Non-Veg dishes, select Full, Half, or Quarter plates, and customize spice levels or extra ghee.',
      'Commission-free online ordering supports Unified Payments Interface (UPI — GPay, PhonePe, Paytm), Card, or Pay at Counter.',
      'Every placed order gets an automatic sequential token number (#108, #109) synced across all devices.',
    ],
    outcome: 'Faster table turnover and bigger bills with QR code menu ordering guests love using.',
    image: indianUpiTrackImg,
    imageAlt: 'Indian guest viewing a mobile QR menu with online ordering confirmation at a cafe table',
    imageCaption: 'Instant mobile QR menu with Unified Payments Interface (UPI) and cash checkout',
  },
  {
    index: '03',
    shortLabel: 'Kitchen Sync',
    tabAccent: {
      activeBorder: 'border-[#0F5132]',
      activeBg: 'bg-[#ECFDF5]',
      numberColor: 'text-[#0F5132]',
      buttonBg: 'bg-[#0F5132] hover:bg-[#14532D]',
      kickerColor: 'text-[#0F5132]',
    },
    title: 'Live Kitchen Display System (KDS) & restaurant order taking software',
    summary:
      'Orders land immediately on any tablet, phone, or laptop open to your Kitchen Display System (KDS)—complete with an instant new-order bell chime and zero paper chaos.',
    details: [
      'Multiple chefs, managers, and cashiers can sign in together under one restaurant ordering system.',
      'Tap orders smoothly across Incoming Queue, Preparing, Ready to Pick, and Order Complete.',
      'Marking an order Ready rings the guest phone screen and offers 1-tap WhatsApp or Text Message (SMS) alerts.',
    ],
    outcome: 'Zero lost paper Kitchen Order Tickets (KOTs) and zero shouting over counter noise.',
    image: indianKitchenKdsImg,
    imageAlt: 'Indian head chef checking a live tablet Kitchen Display System while plating hot Indian dishes',
    imageCaption: 'Real-time 4-stage Kitchen Display System (KDS) on any tablet',
  },
  {
    index: '04',
    shortLabel: 'Track & Pick Up',
    tabAccent: {
      activeBorder: 'border-[#0F766E]',
      activeBg: 'bg-[#F0FDFA]',
      numberColor: 'text-[#0F766E]',
      buttonBg: 'bg-[#0F766E] hover:bg-[#115E59]',
      kickerColor: 'text-[#0F766E]',
    },
    title: 'Guests track live food ordering status and pick up hot meals on time',
    summary:
      'Diners relax at their table or near the counter while watching real-time kitchen status on their phone until the pickup chime plays.',
    details: [
      'Live progress tracker mirrors the exact stage your chef tapped in the kitchen.',
      'Guests can reopen past orders anytime using browser memory or their 10-digit phone number.',
      'Owners see every completed order permanently inside a read-only Order History and daily Profit & Loss (P&L) ledger.',
    ],
    outcome: 'Calm pickup counters, zero mixed-up bags, and crystal-clear daily profit visibility.',
    image: indianCounterPickupImg,
    imageAlt: 'Indian customer holding her phone collecting a ready takeaway order from an Indian cafe counter',
    imageCaption: 'Smooth counter handover the moment the ready chime rings',
  },
];

interface ProblemGroup {
  id: string;
  tag: string;
  surfaceTint: string;
  accentColor: string;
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
    tag: 'Evening Rush & Counter Chaos',
    surfaceTint: 'bg-[#FFF7ED]',
    accentColor: 'text-[#C2410C]',
    image: indianProblemRushImg,
    imageAlt:
      'Busy Indian snacks and cafe counter crowded with customers holding paper token slips waiting at peak evening rush hour',
    imageCaption: 'Crowded counters, crumpled paper tokens, and guests waving for attention',
    items: [
      {
        num: '01',
        title: 'Guests wait 15 minutes just to place an order',
        problem:
          'During peak lunch and evening rushes, staff cannot hand out menus, take orders, and handle add-ons like extra chai or bread fast enough—so hungry guests walk out.',
        solution:
          'Turn every table into a self ordering system for restaurants with a scannable Quick Response (QR) menu. Diners browse dish photos, customize spice or plate size, and send orders directly to your kitchen in seconds.',
      },
      {
        num: '02',
        title: 'Crowded pickup counters & shouted token numbers',
        problem:
          'Walk-up customers bunch around the cash counter waving paper slips and asking "how much longer?" while parcels get handed to the wrong person.',
        solution:
          'Our contactless ordering system syncs automatic digital token numbers with your Kitchen Display System (KDS). One tap plays a ready chime on the guest phone and opens a WhatsApp or Text Message (SMS) alert.',
      },
    ],
  },
  {
    id: 'menus-and-commissions',
    tag: 'Menu Costs & Heavy Commissions',
    surfaceTint: 'bg-[#FFFBEB]',
    accentColor: 'text-[#B45309]',
    image: indianProblemMenuImg,
    imageAlt:
      'Worn laminated Indian restaurant menu card with pen-crossed-out prices beside a spike stacked with handwritten paper Kitchen Order Ticket slips',
    imageCaption: 'Pen-crossed menu prices, stacked paper Kitchen Order Tickets (KOTs), and heavy fees',
    items: [
      {
        num: '03',
        title: 'Expensive menu reprints & sold-out dish apologies',
        problem:
          'Every time ingredient rates rise or a bestseller runs out at 8 PM, staff either cross out laminated menus with a marker or apologize after taking the order.',
        solution:
          'Use built-in online menu management for restaurants to pause any sold-out dish in 1 tap, edit prices live, organize categories, upload photos (up to 500 KB), or scan your printed menu pamphlet automatically.',
      },
      {
        num: '04',
        title: '18%–30% app commissions & clunky Restaurant Point of Sale (POS) rentals',
        problem:
          'Third-party dining apps take a huge cut from every bill, while legacy restaurant Point of Sale (POS) software locks small cafes into bulky terminals and costly yearly renewals.',
        solution:
          'KasaQR gives you QR code ordering without commission—lightweight restaurant software for small businesses that runs in any browser on phones or tablets you already own with your own branded Website Link (URL).',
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
    feature: 'Per-order commission fee',
    kasa: '0% commission',
    legacyPos: '0% + hardware Annual Maintenance Contract (AMC)',
    aggregators: '18% – 30% cut per order',
    pdfQr: '0% (view-only menu)',
  },
  {
    feature: 'Guest app download or sign-up',
    kasa: 'None — instant phone browser',
    legacyPos: 'Often required',
    aggregators: 'Mandatory app + login',
    pdfQr: 'None (cannot place orders)',
  },
  {
    feature: 'Table, Street Counter & Takeaway modes',
    kasa: 'All 3 built-in',
    legacyPos: 'Separate paid add-ons',
    aggregators: 'Limited dine-in only',
    pdfQr: 'Static file only',
  },
  {
    feature: 'Live Kitchen Display System (KDS) & ready pings',
    kasa: 'Included on any phone or tablet',
    legacyPos: 'Paid Kitchen Display System (KDS) screen',
    aggregators: 'Not included',
    pdfQr: 'Not supported',
  },
  {
    feature: 'Printed menu pamphlet photo import',
    kasa: 'Included (1 quick photo scan)',
    legacyPos: 'Manual Spreadsheet (CSV) onboarding',
    aggregators: 'Account manager wait queue',
    pdfQr: 'Manual Portable Document Format (PDF) upload',
  },
  {
    feature: 'Daily Profit & Loss (P&L) & expense ledger',
    kasa: 'Included for every outlet',
    legacyPos: 'Expensive enterprise plan only',
    aggregators: 'No expense tracking',
    pdfQr: 'Not supported',
  },
  {
    feature: 'Branded Website Link (URL) & multi-chef logins',
    kasa: 'Included (/yourcafe)',
    legacyPos: 'Generic shared portal',
    aggregators: 'Crowded marketplace listing',
    pdfQr: 'Generic short link',
  },
  {
    feature: 'Time to launch live',
    kasa: 'Under 15 minutes',
    legacyPos: '3 – 7 days installation',
    aggregators: '5 – 14 days approval',
    pdfQr: '10 minutes',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Do my customers need to download an app to use this QR menu ordering system?',
    a: 'No. Guests simply point their phone camera at your table or counter digital menu QR code. Your live QR menu with online ordering opens straight inside Chrome or Safari so diners can order and track their food with zero app download or sign-up password.',
  },
  {
    q: 'Do I need to buy special Restaurant Point of Sale (POS) machines for my kitchen?',
    a: 'No extra hardware is required. KasaQR works as lightweight cafe ordering software and restaurant order taking software on any smartphone, tablet, or laptop you already own—complete with a live Kitchen Display System (KDS) and new-order chimes.',
  },
  {
    q: 'Does KasaQR charge any commission on table or counter orders?',
    a: 'Never. KasaQR is built for QR code ordering without commission—you keep 100% of your dine-in, takeaway, and counter revenue instead of paying 18%–30% to third-party aggregator apps.',
  },
  {
    q: 'Can I manage my digital menu, edit prices, and pause out-of-stock dishes myself?',
    a: 'Yes. Built-in restaurant menu management software gives owners and managers full control to add dishes, upload photos up to 500 KB, update prices live, organize categories, and pause sold-out items in 1 tap—or scan a printed menu pamphlet.',
  },
  {
    q: 'Can multiple chefs, managers, and cashiers log in at the same time?',
    a: 'Yes. Inside your Restaurant Admin panel, you can add individual emails for your Head Chef, Kitchen Chefs, Managers, and Cashiers. Everyone logs in through your private outlet link (kasaqr.in/yourcafe/login) and sees the exact same live kitchen queue.',
  },
  {
    q: 'Does KasaQR work for Indian cafes, dhabas, street food counters, and small businesses?',
    a: 'Yes. Switch your outlet layout between Dine-In Tables, Street Counter Queue, or Takeaway Desk in our Printable QR Sticker Studio. Whether you run a 50-table restaurant, a specialty cafe, or a fast street counter, KasaQR adapts in minutes.',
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
        className={`flex flex-col items-center justify-center bg-[#FFF7ED] border border-[#FED7AA] text-[#7C2D12] p-8 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <QrCode className="w-8 h-8 text-[#EA580C] mb-3" />
        <p className="font-display text-lg font-semibold text-[#181512]">{caption}</p>
        <p className="text-xs text-[#6B5B50] mt-1 max-w-xs">{alt}</p>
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

const NAV_LINKS = [
  { id: 'problem', label: 'Problem' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'capabilities', label: 'Features' },
  { id: 'compare', label: 'Compare' },
  { id: 'demo', label: 'Live Stores' },
];

export function HomePage({
  restaurants,
  onOpenRestaurantDemo,
  onOpenStories,
  onOpenOnboardingTracker,
}: HomePageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNavId, setActiveNavId] = useState<string>('');

  // Hero Feature Slider state
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);

  // How It Works step state (single horizontal tab set in the body)
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Interactive Profit & Savings Estimator state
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
    trackingCode?: string;
    trackerUrl?: string;
  } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedTrackerUrl, setCopiedTrackerUrl] = useState(false);

  // Auto-advance hero slider while respecting prefers-reduced-motion
  useEffect(() => {
    if (sliderPaused || typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [sliderPaused]);

  // Subtle scroll-spy so the top nav highlights the current section as the user scrolls
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const sectionIds = NAV_LINKS.map((n) => n.id);
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveNavId(visible[0].target.id);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const activeOutlets = useMemo(
    () => restaurants.filter((r) => r.isActive !== false),
    [restaurants]
  );

  const primaryDemoRestaurant = activeOutlets[0] ?? restaurants[0];
  const currentHeroSlide = HERO_SLIDES[heroSlideIdx];
  const activeStep = JOURNEY_STEPS[activeStepIdx];
  const nextStepIdx = (activeStepIdx + 1) % JOURNEY_STEPS.length;
  const nextStep = JOURNEY_STEPS[nextStepIdx];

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
    const cleanCity = cityArea.trim();
    const cleanOwner = ownerName.trim();
    const cleanPhone = normalizeIndianPhoneInput(ownerPhone);
    const cleanEmail = ownerEmail.trim().toLowerCase();

    if (cleanOutlet.length < 2) {
      setFormError('Please enter your restaurant or cafe name (at least 2 characters).');
      return;
    }
    if (cleanCity && cleanCity.length < 2) {
      setFormError('Please enter a valid city or area name.');
      return;
    }
    if (serviceType === 'hybrid') {
      const parsedTables = Number(tableCount);
      if (!Number.isInteger(parsedTables) || parsedTables < 1 || parsedTables > 500) {
        setFormError('Please enter a valid number of tables between 1 and 500.');
        return;
      }
    }
    if (cleanOwner.length < 2 || !/[a-zA-Z]/.test(cleanOwner)) {
      setFormError('Please enter a valid owner or manager name.');
      return;
    }
    const phoneValidationError = getIndianPhoneError(cleanPhone);
    if (phoneValidationError) {
      setFormError(phoneValidationError);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address for your outlet login setup.');
      return;
    }

    if (honeypotWebsite.trim()) {
      return;
    }

    const serviceLayoutLabel =
      serviceType === 'hybrid'
        ? 'Dine-In Tables + Counter'
        : serviceType === 'street_counter'
          ? 'Street Counter Queue Only'
          : 'Takeaway Desk & Pickup';

    const tablesValue = serviceType === 'hybrid' ? tableCount || '12' : 'N/A';

    const modeLabel =
      serviceType === 'hybrid'
        ? `Dine-In Tables (${tableCount || '12'} tables) + Counter`
        : serviceType === 'street_counter'
          ? 'Street Counter Queue Only'
          : 'Takeaway Desk & Pickup';

    const summary = [
      `KasaQR Outlet Setup Request`,
      `Restaurant: ${cleanOutlet}`,
      `City / Area: ${cityArea.trim() || 'Not specified'}`,
      `Service Layout: ${modeLabel}`,
      `Contact Person: ${cleanOwner}`,
      `Phone / WhatsApp: ${cleanPhone}`,
      `Email: ${cleanEmail}`,
    ].join('\n');

    const webhookPayload = {
      restaurantName: cleanOutlet,
      city: cityArea.trim(),
      serviceLayout: serviceLayoutLabel,
      tables: tablesValue,
      ownerName: cleanOwner,
      phone: cleanPhone,
      email: cleanEmail,
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setFormError(
        'You appear to be offline. Please check your internet connection and try again.'
      );
      return;
    }

    setSubmittingForm(true);
    try {
      // Dual lead capture: keep Google Apps Script Sheet webhook + save to Super Admin Firestore pipeline in parallel
      const [webhookRes, firestoreRes] = await Promise.allSettled([
        fetch(
          'https://script.google.com/macros/s/AKfycbxIhfiTvKaCudB8aJoGNnG833fl7I6V692QsMpe-G8aF7t-Whot0u7Y7ZjzXGbUwVOp/exec',
          {
            method: 'POST',
            mode: 'no-cors',
            redirect: 'follow',
            headers: {
              'Content-Type': 'text/plain',
            },
            body: JSON.stringify(webhookPayload),
          }
        ),
        submitPublicOnboardingLead(webhookPayload),
      ]);

      const webhookOk = webhookRes.status === 'fulfilled';
      const createdLead = firestoreRes.status === 'fulfilled' ? firestoreRes.value : null;

      if (!webhookOk && !createdLead) {
        throw new Error('Could not send your onboarding request due to a network error.');
      }

      const trackerUrl = createdLead ? getOnboardingTrackerUrl(createdLead.trackingCode) : undefined;
      const summaryWithTracker = trackerUrl
        ? `${summary}\nLive Onboarding Tracker: ${trackerUrl}`
        : summary;

      setSubmittedInquiry({
        summary: summaryWithTracker,
        outletName: cleanOutlet,
        ownerEmail: cleanEmail,
        delivered: true,
        recipients: ['mahishika.digital@gmail.com', 'designerpin2@gmail.com'],
        statusMessage: `Thank you! Your onboarding request for ${cleanOutlet} has been submitted. Our team will reach out shortly on ${cleanPhone} or ${cleanEmail} to set up your outlet link and printable QR pack.`,
        trackingCode: createdLead?.trackingCode,
        trackerUrl,
      });

      setOutletName('');
      setCityArea('');
      setTableCount('12');
      setOwnerName('');
      setOwnerPhone('');
      setOwnerEmail('');
    } catch {
      setFormError(
        'Could not send your onboarding request due to a network error. Please check your connection and try again.'
      );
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

  const handleCopyTrackerUrl = async () => {
    if (!submittedInquiry?.trackerUrl) return;
    try {
      await navigator.clipboard.writeText(submittedInquiry.trackerUrl);
      setCopiedTrackerUrl(true);
      window.setTimeout(() => setCopiedTrackerUrl(false), 2500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const partnerAccentRings = [
    { cardBg: 'bg-[#FFFDF9]', qrBoxBg: 'bg-[#FFF7ED] border-[#FED7AA]', textAccent: 'text-[#C2410C]' },
    { cardBg: 'bg-[#FFFDF9]', qrBoxBg: 'bg-[#ECFDF5] border-[#A7F3D0]', textAccent: 'text-[#0F5132]' },
    { cardBg: 'bg-[#FFFDF9]', qrBoxBg: 'bg-[#FFFBEB] border-[#FDE68A]', textAccent: 'text-[#B45309]' },
    { cardBg: 'bg-[#FFFDF9]', qrBoxBg: 'bg-[#F0FDFA] border-[#99F6E4]', textAccent: 'text-[#0F766E]' },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#FFFDF9] text-[#181512] flex flex-col overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#181512] focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 bg-[#FFFDF9]/95 backdrop-blur-md border-b border-[#EFE7DC]">
        <div className="max-w-7xl mx-auto h-full px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-8">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#E7DDD0] bg-white text-[#181512] hover:bg-[#FFF7ED] transition-colors shrink-0 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                setActiveNavId('');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center whitespace-nowrap shrink-0"
              aria-label="KasaQR Home"
            >
              <KasaQrLogo tone="light" size="md" />
            </a>
          </div>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#5C534A]"
            aria-label="Primary navigation"
          >
            {NAV_LINKS.map((link) => {
              const isCurrent = activeNavId === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => scrollToSection(link.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isCurrent
                      ? 'text-[#181512] border-[#EA580C]'
                      : 'border-transparent hover:text-[#181512] hover:border-[#F59E0B]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
            <a
              href="/stories"
              onClick={(e) => {
                e.preventDefault();
                onOpenStories();
              }}
              className="py-1 border-b-2 border-transparent hover:text-[#181512] hover:border-[#EA580C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Stories
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => scrollToSection('setup-form')}
              className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book a Setup
            </button>
          </div>
        </div>
      </header>

      {/* 60% Left-to-Right Responsive Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-[#181512]/50 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 w-[60vw] min-w-[240px] max-w-[340px] h-[100dvh] bg-[#FFFDF9] border-r border-[#EFE7DC] shadow-2xl flex flex-col"
            >
              <div className="h-16 px-4 border-b border-[#EFE7DC] flex items-center justify-between gap-2 shrink-0">
                <KasaQrLogo tone="light" size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-[#5C534A] hover:bg-[#FFF7ED] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav
                className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
                aria-label="Mobile navigation"
              >
                {NAV_LINKS.map((link) => {
                  const isCurrent = activeNavId === link.id;
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => scrollToSection(link.id)}
                      className={`w-full text-left min-h-[44px] px-3.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#FFF7ED] text-[#EA580C]'
                          : 'text-[#181512] hover:bg-[#FFF7ED]'
                      }`}
                    >
                      {link.label}
                    </button>
                  );
                })}
                <a
                  href="/stories"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    onOpenStories();
                  }}
                  className="flex items-center w-full text-left min-h-[44px] px-3.5 rounded-xl text-sm font-semibold text-[#EA580C] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                >
                  Stories
                </a>
              </nav>
              <div className="p-3.5 border-t border-[#EFE7DC]">
                <button
                  type="button"
                  onClick={() => scrollToSection('setup-form')}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Book Free Setup
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <main id="main-content" className="flex-1">
        {/* 1. VIBRANT HERO SECTION — SUNLIT HOSPITALITY ENERGY + MULTI-IMAGE FEATURE SLIDER */}
        <section className="bg-gradient-to-b from-[#FFF7ED] via-[#FFFDF9] to-[#FFFDF9] pt-10 pb-14 sm:pt-14 sm:pb-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              {/* Left Column: Catchy, Plain-Language Value Proposition */}
              <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
                <p className="text-xs sm:text-sm font-semibold text-[#C2410C]">
                  KasaQR · Commission-Free QR Ordering &amp; Digital Menu for Indian Restaurants &amp; Cafes
                </p>

                <h1 className="font-display text-[clamp(2.3rem,4vw,3.55rem)] font-bold leading-[1.06] tracking-tight text-[#181512] max-w-xl">
                  QR menu ordering for restaurants &amp; cafes, with{' '}
                  <span className="text-[#0F5132]">0% commission</span>.
                </h1>

                <p className="text-base text-[#4A423B] leading-relaxed max-w-xl">
                  Launch a contactless Quick Response (QR) code ordering system and digital menu for
                  your restaurant, cafe, dhaba, or counter in 15 minutes. Guests scan at the table,
                  order online, pay via Unified Payments Interface (UPI), card, or cash, while your
                  live Kitchen Display System (KDS) keeps every ticket moving smoothly.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToSection('setup-form')}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Launch Your Outlet Free
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('problem')}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-[#D9CBB9] bg-white hover:bg-[#FFFBEB] text-[#181512] text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    See the Rush-Hour Problem
                    <ArrowDown className="w-4 h-4 text-[#C2410C]" />
                  </button>
                </div>

                <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#5C534A]">
                  <span>
                    Dedicated outlet link:{' '}
                    <strong className="font-mono text-[#181512]">kasaqr.in/yourcafe</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenRestaurantDemo(primaryDemoRestaurant?.id || 'swad-41', 'dine_in', '3')
                    }
                    className="inline-flex items-center gap-1 font-semibold text-[#0F5132] hover:underline cursor-pointer"
                  >
                    Preview a live QR menu
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Right Column: Vibrant Multi-Image Interactive Indian Feature Slider */}
              <div
                className="lg:col-span-7 flex flex-col space-y-3"
                onMouseEnter={() => setSliderPaused(true)}
                onMouseLeave={() => setSliderPaused(false)}
                aria-roledescription="carousel"
                aria-label="KasaQR Quick Response (QR) menu and contactless ordering highlights"
              >
                <div className="relative flex-1 rounded-3xl overflow-hidden border border-[#EBDCCB] bg-[#181512] min-h-[290px] sm:min-h-[390px] lg:min-h-[450px]">
                  <ResilientEditorialImage
                    key={currentHeroSlide.id}
                    src={currentHeroSlide.image}
                    alt={currentHeroSlide.alt}
                    caption={currentHeroSlide.title}
                    className="w-full h-full object-cover"
                  />

                  {/* Rich contrast scrim for legible bottom feature story */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#14100D]/92 via-[#14100D]/55 to-transparent p-5 sm:p-7 flex items-end justify-between gap-4">
                    <div className="space-y-1.5 max-w-lg">
                      <p className="font-mono tabular-nums text-xs font-semibold text-[#FCD34D]">
                        {currentHeroSlide.index} / 0{HERO_SLIDES.length} · {currentHeroSlide.label}
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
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
                        className="min-h-[42px] min-w-[42px] rounded-xl bg-white/95 hover:bg-[#FFF7ED] text-[#181512] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextSlide}
                        aria-label="Next feature slide"
                        className="min-h-[42px] min-w-[42px] rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Colourful Interactive Slide Selector Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                        className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[#EA580C] bg-[#FFF7ED] text-[#181512]'
                            : 'border-[#EAE0D2] bg-white text-[#5C534A] hover:border-[#D9CBB9] hover:text-[#181512]'
                        }`}
                      >
                        <p className="text-xs font-semibold truncate">
                          <span
                            className={`font-mono tabular-nums mr-1.5 ${
                              isActive ? 'text-[#EA580C]' : 'text-[#0F5132]'
                            }`}
                          >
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

            {/* Full-Width Colour-Keyed Proof Strip below the Hero Split */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-5">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#0F5132]">
                  0%
                </p>
                <p className="text-xs sm:text-sm font-medium text-[#181512] mt-1">
                  Commission on every dine-in, takeaway, and street-counter bill
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] p-5">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#C2410C]">
                  &lt; 15 sec
                </p>
                <p className="text-xs sm:text-sm font-medium text-[#181512] mt-1">
                  Phone camera scan to live photo menu with zero app download
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-5">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#B45309]">
                  1–100 Tables
                </p>
                <p className="text-xs sm:text-sm font-medium text-[#181512] mt-1">
                  Numbered table stickers &amp; counter posters printable in 1 click
                </p>
              </div>
              <div className="rounded-2xl bg-[#F0FDFA] border border-[#99F6E4] p-5">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#0F766E]">
                  4 Stages
                </p>
                <p className="text-xs sm:text-sm font-medium text-[#181512] mt-1">
                  Live kitchen sync from Incoming Queue to Order Complete
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. PROBLEM STATEMENT VS. SOLUTION — WARM CORAL & EMERALD STORYTELLING */}
        <section
          id="problem"
          className="bg-[#FFF5EA] border-t border-b border-[#F3DFC8] py-16 sm:py-24 scroll-mt-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs sm:text-sm font-bold text-[#C2410C]">
                  The Real-World Problem &amp; How KasaQR Fixes It
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181512]">
                  Why Indian cafes &amp; restaurants lose margin without a QR ordering system
                </h2>
                <p className="text-sm sm:text-base text-[#4A423B] leading-relaxed">
                  Your food brings crowds in—slow paper ordering and high commission apps eat your
                  profits. See how KasaQR&apos;s food ordering system for restaurants clears all
                  four everyday floor headaches.
                </p>
              </div>

              <button
                type="button"
                onClick={() => scrollToSection('how-it-works')}
                className="self-start lg:self-end min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E7CFB3] hover:bg-[#FFFBEB] text-[#181512] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                See the 4-step journey
                <ArrowDown className="w-4 h-4 text-[#0F5132]" />
              </button>
            </div>

            <div className="space-y-8">
              {PROBLEM_GROUPS.map((group, groupIdx) => (
                <div
                  key={group.id}
                  className="bg-white rounded-3xl border border-[#EDD8C0] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
                >
                  {/* Visual Indian Pain-Point Photograph */}
                  <div
                    className={`lg:col-span-5 flex flex-col ${group.surfaceTint} border-b lg:border-b-0 ${
                      groupIdx % 2 === 1
                        ? 'lg:order-2 lg:border-l border-[#EDD8C0]'
                        : 'lg:border-r border-[#EDD8C0]'
                    }`}
                  >
                    <div className="flex-1 min-h-[250px] sm:min-h-[320px] relative">
                      <ResilientEditorialImage
                        src={group.image}
                        alt={group.imageAlt}
                        caption={group.imageCaption}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="px-5 py-4 border-t border-[#EDD8C0] bg-white space-y-0.5">
                      <p className={`text-xs font-bold ${group.accentColor}`}>{group.tag}</p>
                      <p className="text-xs text-[#4A423B]">{group.imageCaption}</p>
                    </div>
                  </div>

                  {/* Paired Problem -> Solution Details */}
                  <div className="lg:col-span-7 divide-y divide-[#F3E8DB]">
                    {group.items.map((item) => (
                      <article key={item.num} className="p-6 sm:p-8 space-y-4">
                        <div className="space-y-1.5">
                          <p className="text-xs font-bold text-[#C2410C]">
                            <span className="font-mono tabular-nums mr-1">{item.num}.</span>
                            The Pain Point
                          </p>
                          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#181512]">
                            {item.title}
                          </h3>
                          <p className="text-sm text-[#4A423B] leading-relaxed">{item.problem}</p>
                        </div>

                        <div className="rounded-2xl bg-[#ECFDF5] border border-[#BBF7D0] p-4 space-y-1">
                          <p className="text-xs font-bold text-[#0F5132]">The KasaQR Fix</p>
                          <p className="text-sm text-[#181512] leading-relaxed">{item.solution}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. HOW THE SYSTEM WORKS — HORIZONTAL STEP TABS IN BODY + LEFT INDIAN PHOTO / RIGHT CONTENT */}
        <section id="how-it-works" className="bg-[#FFFDF9] py-16 sm:py-24 scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-bold text-[#0F5132]">How the System Works</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181512]">
                From table scan to piping-hot handover in four effortless steps
              </h2>
              <p className="text-sm sm:text-base text-[#4A423B] leading-relaxed">
                Click through the four steps below to watch how guests, cashiers, and chefs stay
                perfectly synchronized from start to finish.
              </p>
            </div>

            <div className="space-y-5">
              {/* Single Horizontal 4-Step Tab Bar inside the Body */}
              <div
                className="grid grid-cols-2 lg:grid-cols-4 gap-3"
                role="tablist"
                aria-label="Four-step Quick Response (QR) ordering journey"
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
                      className={`min-h-[62px] text-left px-4 py-3.5 rounded-2xl border-2 transition-colors cursor-pointer ${
                        isCurrent
                          ? `${step.tabAccent.activeBorder} ${step.tabAccent.activeBg} text-[#181512]`
                          : 'border-[#EDE4D8] bg-white text-[#5C534A] hover:border-[#D9CBB9] hover:bg-[#FFFDF9] hover:text-[#181512]'
                      }`}
                    >
                      <p className="text-xs sm:text-sm font-bold text-[#181512] whitespace-nowrap truncate">
                        <span
                          className={`font-mono tabular-nums text-xs mr-1.5 ${step.tabAccent.numberColor}`}
                        >
                          {step.index}.
                        </span>
                        {step.shortLabel}
                      </p>
                      <p className="text-[11px] font-medium text-[#6B5F55] mt-0.5 truncate">
                        {isCurrent ? 'Currently viewing' : `Explore step ${step.index}`}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Balanced 2-Column Content Card: Left Authentic Indian Photo, Right Step Details */}
              <div className="bg-white rounded-3xl border border-[#EAE0D2] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                {/* Left-Hand Side: Authentic Indian Photo */}
                <div className="lg:col-span-6 min-h-[260px] sm:min-h-[340px] lg:min-h-[440px] bg-[#FFF7ED] border-b lg:border-b-0 lg:border-r border-[#EAE0D2]">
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
                    <p className={`text-xs font-bold ${activeStep.tabAccent.kickerColor}`}>
                      Step {activeStep.index} of 04 · {activeStep.shortLabel}
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#181512] leading-snug">
                      {activeStep.title}
                    </h3>
                    <p className="text-sm sm:text-base text-[#4A423B] leading-relaxed">
                      {activeStep.summary}
                    </p>

                    <ul className="space-y-3 pt-1">
                      {activeStep.details.map((detail) => (
                        <li
                          key={detail}
                          className="flex items-start gap-2.5 text-sm text-[#181512] leading-relaxed"
                        >
                          <Check
                            className="w-4 h-4 text-[#0F5132] shrink-0 mt-1"
                            aria-hidden="true"
                          />
                          <span>{detail}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-5 border-t border-[#EFE7DC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#0F5132]">Result for your outlet</p>
                      <p className="text-xs sm:text-sm font-medium text-[#181512]">
                        {activeStep.outcome}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveStepIdx(nextStepIdx)}
                      className={`min-h-[42px] px-4 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeStep.tabAccent.buttonBg}`}
                    >
                      Next: {nextStep.index}. {nextStep.shortLabel}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. CORE CAPABILITIES — COLOUR-BLOCKED ASYMMETRIC SHOWCASE */}
        <section
          id="capabilities"
          className="bg-[#F2FBF6] border-t border-b border-[#CBEAD9] py-16 sm:py-24 scroll-mt-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-bold text-[#0F5132]">
                All-in-One Cafe &amp; Restaurant Ordering Software
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181512]">
                Everything small restaurants &amp; Indian cafes need—from digital menu maker to daily accounts
              </h2>
              <p className="text-sm sm:text-base text-[#4A423B] leading-relaxed">
                No hidden add-ons. Every outlet gets QR ordering software for cafes, a live Kitchen
                Display System (KDS), online menu management, printable table QR packs, and daily
                Profit &amp; Loss (P&amp;L) tracking.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Feature 01 — Rich Deep Emerald Marquee Card */}
              <article className="lg:col-span-7 bg-[#0F5132] text-white rounded-3xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-[#FDE68A]">
                      01 · Kitchen Display System (KDS)
                    </p>
                    <h3 className="font-display text-2xl font-bold text-white leading-snug">
                      Live 4-stage kitchen board with multi-chef sign-in
                    </h3>
                    <p className="text-sm text-[#DCFCE7] leading-relaxed">
                      Add multiple chefs, managers, and cashiers under one outlet. Orders move
                      cleanly from Incoming Queue to Preparing, Ready to Pick, and Order Complete
                      with instant guest alerts. Older completed tickets clear after 2 minutes while
                      keeping the latest 4 visible.
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-[#FDE68A] pt-3 border-t border-white/15">
                    Works on any phone, tablet, or kitchen screen
                  </p>
                </div>
                <div className="sm:col-span-6 min-h-[250px]">
                  <ResilientEditorialImage
                    src={indianKitchenKdsImg}
                    alt="Indian head chef checking a mounted kitchen display tablet while plating fresh Indian dishes"
                    caption="Live Kitchen Display System (KDS)"
                    className="w-full h-full object-cover"
                  />
                </div>
              </article>

              {/* Feature 02 — Sunlit Marigold Card */}
              <article className="lg:col-span-5 bg-[#FFFBEB] rounded-3xl border border-[#FDE68A] p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <p className="text-xs font-bold text-[#B45309]">
                    02 · Digital Menu Maker &amp; Online Menu Management
                  </p>
                  <h3 className="font-display text-2xl font-bold text-[#181512] leading-snug">
                    Scan your printed menu pamphlet into a live digital menu in minutes
                  </h3>
                  <p className="text-sm text-[#4A423B] leading-relaxed">
                    Use our digital menu maker for cafes and restaurants to snap one photo of your
                    printed card and extract dish names, categories, prices, and Veg / Non-Veg
                    markers automatically. Edit prices, upload photos (up to 500 KB), and pause
                    sold-out items anytime.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#FDE68A]">
                  <div>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#B45309]">
                      500 KB
                    </p>
                    <p className="text-xs text-[#5C534A]">Direct dish photo upload</p>
                  </div>
                  <div>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#B45309]">
                      1-Tap
                    </p>
                    <p className="text-xs text-[#5C534A]">In-stock or pause switch</p>
                  </div>
                </div>
              </article>

              {/* Feature 03 — Warm Coral Card */}
              <article className="lg:col-span-5 bg-[#FFF7ED] rounded-3xl border border-[#FED7AA] p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <p className="text-xs font-bold text-[#C2410C]">
                    03 · Table QR Code Ordering Software &amp; Printable Packs
                  </p>
                  <h3 className="font-display text-2xl font-bold text-[#181512] leading-snug">
                    Generate 10, 20, or 100 table QR stickers in one click
                  </h3>
                  <p className="text-sm text-[#4A423B] leading-relaxed">
                    Enter your restaurant name, short description, and exact table count. KasaQR
                    generates crisp, ink-friendly Table QR Stickers, Street Queue standees, and
                    Takeaway Desk posters ready for A4 printing in minutes.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#FED7AA]">
                  <div>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#C2410C]">
                      A4 Ready
                    </p>
                    <p className="text-xs text-[#5C534A]">Ink-friendly crisp posters</p>
                  </div>
                  <div>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#C2410C]">
                      3 Modes
                    </p>
                    <p className="text-xs text-[#5C534A]">Table, Street &amp; Takeaway</p>
                  </div>
                </div>
              </article>

              {/* Feature 04 — Crisp White Split with Counter Pickup Photo */}
              <article className="lg:col-span-7 bg-white rounded-3xl border border-[#CBEAD9] overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <p className="text-xs font-bold text-[#0F766E]">
                      04 · Branded Links &amp; Daily Profit &amp; Loss (P&amp;L)
                    </p>
                    <h3 className="font-display text-2xl font-bold text-[#181512] leading-snug">
                      Your own Website Link (URL), daily profit report &amp; order history
                    </h3>
                    <p className="text-sm text-[#4A423B] leading-relaxed">
                      Every outlet gets a clean public link (
                      <span className="font-mono text-xs text-[#181512]">/yourcafe/menu</span>) and a
                      private staff login (
                      <span className="font-mono text-xs text-[#181512]">/yourcafe/login</span>).
                      Log daily expenses like groceries, wages, gas, and packaging to see your real
                      daily Profit &amp; Loss (P&amp;L) alongside a tamper-proof read-only Order
                      History.
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-[#0F766E] pt-3 border-t border-[#E6F4EC]">
                    Private customer phone numbers &amp; verified staff access
                  </p>
                </div>
                <div className="sm:col-span-6 min-h-[250px]">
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

        {/* 5. COMPETITOR COMPARISON & HIGH-CONTRAST MARGIN CALCULATOR */}
        <section id="compare" className="bg-[#FFFDF9] py-16 sm:py-24 scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-bold text-[#C2410C]">Side-by-Side Comparison</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181512]">
                How KasaQR compares to traditional Restaurant Point of Sale (POS) systems, delivery
                apps, and static QR menus
              </h2>
              <p className="text-sm sm:text-base text-[#4A423B] leading-relaxed">
                See why Indian cafes, dhabas, small restaurants, and takeaway counters choose KasaQR
                for commission-free online ordering instead of paying heavy commissions or buying
                bulky machines.
              </p>
            </div>

            <div className="rounded-3xl border border-[#EAE0D2] overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-[#EAE0D2] bg-[#FFF7ED] text-xs font-bold text-[#4A423B]">
                      <th scope="col" className="py-4 px-5 w-[27%]">
                        What Your Restaurant Needs
                      </th>
                      <th
                        scope="col"
                        className="py-4 px-5 w-[21%] bg-[#0F5132] text-white border-x border-[#0F5132]"
                      >
                        KasaQR Ordering Platform
                      </th>
                      <th scope="col" className="py-4 px-5 w-[18%]">
                        Traditional Restaurant Point of Sale (POS)
                      </th>
                      <th scope="col" className="py-4 px-5 w-[17%]">
                        Dining &amp; Delivery Apps
                      </th>
                      <th scope="col" className="py-4 px-5 w-[17%]">
                        Static Portable Document Format (PDF)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E8DC] text-sm">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.feature} className="hover:bg-[#FFFDF9] transition-colors">
                        <th
                          scope="row"
                          className="py-4 px-5 font-semibold text-[#181512] align-top"
                        >
                          {row.feature}
                        </th>
                        <td className="py-4 px-5 bg-[#ECFDF5] border-x border-[#BBF7D0] font-semibold text-[#0F5132] align-top">
                          <span className="inline-flex items-start gap-2">
                            <Check
                              className="w-4 h-4 shrink-0 mt-0.5 text-[#0F5132]"
                              aria-hidden="true"
                            />
                            <span className="tabular-nums">{row.kasa}</span>
                          </span>
                        </td>
                        <td className="py-4 px-5 text-[#4A423B] align-top tabular-nums">
                          {row.legacyPos}
                        </td>
                        <td className="py-4 px-5 text-[#4A423B] align-top tabular-nums">
                          {row.aggregators}
                        </td>
                        <td className="py-4 px-5 text-[#6B5F55] align-top tabular-nums">
                          <span className="inline-flex items-start gap-1.5">
                            <Minus
                              className="w-3.5 h-3.5 shrink-0 mt-1 text-[#A89E93]"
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

            {/* Interactive Margin Calculator — Rich Espresso & Marigold Centerpiece */}
            <div className="rounded-3xl bg-[#181512] text-white p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#FCD34D]">
                    Interactive Monthly Savings Calculator
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white leading-snug">
                    See how much commission stays in your pocket every month
                  </h3>
                  <p className="text-sm text-[#D6CFC7] leading-relaxed">
                    Slide your daily orders and average bill value to compare 0% KasaQR
                    commission-free ordering against a typical 20% third-party app commission.
                  </p>
                </div>

                <div className="space-y-5 pt-1">
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-[#F5EFE6] mb-2">
                      <label htmlFor="calc-daily-orders">Daily dine-in &amp; counter orders</label>
                      <span className="font-mono tabular-nums text-[#FCD34D]">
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
                      className="w-full accent-[#F59E0B] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-[#F5EFE6] mb-2">
                      <label htmlFor="calc-avg-ticket">Average bill value in Indian Rupees (₹)</label>
                      <span className="font-mono tabular-nums text-[#FCD34D]">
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
                      className="w-full accent-[#F59E0B] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#24201C] rounded-2xl border border-[#38322C] p-6 space-y-1.5">
                  <p className="text-xs font-semibold text-[#C9C0B6]">Monthly Sales Volume</p>
                  <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
                    {formatInr(monthlyRevenue)}
                  </p>
                  <p className="text-xs text-[#A89E93]">
                    {dailyOrders * 30} orders processed per month
                  </p>
                </div>

                <div className="bg-[#0F5132] rounded-2xl border border-[#34D399]/30 p-6 space-y-1.5">
                  <p className="text-xs font-semibold text-[#FDE68A]">
                    Extra Profit Saved / Month
                  </p>
                  <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
                    {formatInr(aggregatorFeeSavedMonthly)}
                  </p>
                  <p className="text-xs text-[#DCFCE7]">
                    {formatInr(annualSavings)} kept every year vs. 20% fee
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. LIVE PARTNER STORES — SCANNABLE PHONE QR CODE ON THE RIGHT-HAND SIDE */}
        <section
          id="demo"
          className="bg-[#FFFBEB] border-t border-b border-[#F6E2A5] py-16 sm:py-24 scroll-mt-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-bold text-[#B45309]">
                Live Partner Storefronts
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181512]">
                Scan a live restaurant Quick Response (QR) code right on your phone
              </h2>
              <p className="text-sm sm:text-base text-[#4A423B] leading-relaxed">
                Open your phone camera and scan any partner code below to experience the live menu,
                dish customizations, and checkout flow just like a real dining guest.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {activeOutlets.slice(0, 4).map((outlet, idx) => {
                const publicUrl = getRestaurantPublicUrl(
                  outlet.customUrl,
                  outlet.id,
                  outlet.username
                );
                const slugPath = `/${outlet.username || outlet.id}/menu`;
                const availableCount = outlet.menu.filter((m) => m.isAvailable).length;
                const accent = partnerAccentRings[idx % partnerAccentRings.length];

                return (
                  <article
                    key={outlet.id}
                    className={`${accent.cardBg} rounded-3xl border border-[#EED9A5] p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6`}
                  >
                    {/* Left: Outlet Information */}
                    <div className="flex-1 min-w-0 space-y-2.5">
                      <p className={`text-xs font-semibold ${accent.textAccent}`}>
                        <span>
                          {outlet.venueMode === 'street_counter'
                            ? 'Street Counter Queue'
                            : 'Cafe & Table Service'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{availableCount} live dishes</span>
                      </p>

                      <h3 className="font-display text-2xl font-bold text-[#181512]">
                        {outlet.name}
                      </h3>

                      <p className="text-sm text-[#4A423B] leading-relaxed">{outlet.subtitle}</p>

                      {outlet.address && (
                        <p className="text-xs text-[#6B5F55] leading-relaxed">{outlet.address}</p>
                      )}

                      <p className="text-xs font-mono text-[#6B5F55] pt-1 break-all">
                        Website Link (URL): <span className="text-[#181512]">{slugPath}</span>
                      </p>
                    </div>

                    {/* Right-Hand Side: Scannable Restaurant QR Code */}
                    <div
                      className={`shrink-0 w-full sm:w-auto flex flex-col items-center rounded-2xl border p-4 text-center space-y-2 ${accent.qrBoxBg}`}
                    >
                      <div className="rounded-xl bg-white p-2.5 border border-[#EAE0D2]">
                        <QRCodeSVG
                          value={publicUrl}
                          size={128}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#181512"
                          aria-label={`Quick Response (QR) code for ${outlet.name}`}
                        />
                      </div>
                      <p className="text-[11px] font-bold text-[#181512]">Scan on your phone</p>
                      <p className="text-[10px] text-[#5C534A]">Opens {outlet.name} menu</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. CONVERSION: OUTLET SETUP FORM (EMAILS SUPER ADMIN) & FREQUENTLY ASKED QUESTIONS (FAQ) */}
        <section id="setup-form" className="bg-[#FFFDF9] py-16 sm:py-24 scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            {/* Left: Onboarding Request Form */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <p className="text-xs sm:text-sm font-bold text-[#C2410C]">
                  Get Started in 15 Minutes
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181512]">
                  Get your custom Website Link (URL) and printable QR pack
                </h2>
                <p className="text-sm sm:text-base text-[#4A423B] leading-relaxed">
                  Share your cafe or restaurant details below. Your form goes straight to our Super
                  Admin email inbox so we can activate your outlet link, staff logins, and printable
                  table standees.
                </p>
              </div>

              {submittedInquiry ? (
                <div
                  className="rounded-3xl border border-[#A7F3D0] bg-[#ECFDF5] p-6 sm:p-7 space-y-4"
                  role="status"
                  aria-live="polite"
                >
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#0F5132]">
                      Onboarding Request Confirmed
                    </p>
                    <h3 className="font-display text-2xl font-bold text-[#181512]">
                      Request submitted for {submittedInquiry.outletName}
                    </h3>
                    <p className="text-sm text-[#4A423B] leading-relaxed">
                      {submittedInquiry.statusMessage}
                    </p>
                  </div>

                  {submittedInquiry.trackerUrl && submittedInquiry.trackingCode && (
                    <div className="rounded-2xl border border-[#86EFAC] bg-white p-4 space-y-2.5">
                      <p className="text-xs font-bold text-[#166534]">
                        Your Live Onboarding Progress Link
                      </p>
                      <p className="text-xs text-[#4A423B] leading-relaxed">
                        Bookmark this link to track your menu setup, QR pack, and go-live status in
                        real time:
                      </p>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <code className="flex-1 text-xs font-mono bg-[#FAF9F7] border border-[#E5E5E0] rounded-lg px-3 py-2 text-[#141413] break-all">
                          {submittedInquiry.trackerUrl}
                        </code>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={handleCopyTrackerUrl}
                            className="min-h-[38px] px-3 rounded-lg border border-[#C5E5D4] bg-white hover:bg-[#F0FDF4] text-xs font-semibold text-[#166534] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedTrackerUrl ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            {copiedTrackerUrl ? 'Copied' : 'Copy Link'}
                          </button>
                          {onOpenOnboardingTracker && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenOnboardingTracker(submittedInquiry.trackingCode!)
                              }
                              className="min-h-[38px] px-3.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              Track Progress
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <pre className="text-xs font-mono bg-white border border-[#CBEAD9] rounded-xl p-4 text-[#181512] whitespace-pre-wrap leading-relaxed">
                    {submittedInquiry.summary}
                  </pre>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {!submittedInquiry.delivered && (
                      <a
                        href={`mailto:${submittedInquiry.recipients.join(',')}?subject=${encodeURIComponent(
                          `Kasa QR Setup — ${submittedInquiry.outletName}`
                        )}&body=${encodeURIComponent(submittedInquiry.summary)}`}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Mail className="w-4 h-4" />
                        Open Email App
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#C5E5D4] bg-white hover:bg-[#F2FBF6] text-[#181512] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedSummary ? (
                        <Check className="w-4 h-4 text-[#0F5132]" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#5C534A]" />
                      )}
                      {copiedSummary ? 'Copied Summary' : 'Copy Details'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubmittedInquiry(null)}
                      className="min-h-[44px] px-3 py-2 text-xs font-semibold text-[#5C534A] hover:text-[#181512] cursor-pointer"
                    >
                      Submit Another Outlet
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleInquirySubmit}
                  noValidate
                  className="rounded-3xl border border-[#FED7AA] bg-[#FFF7ED] p-6 sm:p-7 space-y-4"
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
                        className="block text-xs font-semibold text-[#181512] mb-1.5"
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
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7CFB3] bg-white text-sm text-[#181512] focus:border-[#EA580C] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="setup-city"
                        className="block text-xs font-semibold text-[#181512] mb-1.5"
                      >
                        City / Locality
                      </label>
                      <input
                        id="setup-city"
                        type="text"
                        value={cityArea}
                        onChange={(e) => setCityArea(e.target.value)}
                        placeholder="e.g. Connaught Place, New Delhi"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7CFB3] bg-white text-sm text-[#181512] focus:border-[#EA580C] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="setup-service-type"
                        className="block text-xs font-semibold text-[#181512] mb-1.5"
                      >
                        Service Layout
                      </label>
                      <select
                        id="setup-service-type"
                        value={serviceType}
                        onChange={(e) =>
                          setServiceType(e.target.value as 'hybrid' | 'street_counter' | 'takeaway')
                        }
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7CFB3] bg-white text-sm text-[#181512] focus:border-[#EA580C] focus:outline-none"
                      >
                        <option value="hybrid">Dine-In Tables + Counter</option>
                        <option value="street_counter">Street Counter Queue Only</option>
                        <option value="takeaway">Takeaway Desk &amp; Pickup</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="setup-tables"
                        className="block text-xs font-semibold text-[#181512] mb-1.5"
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
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7CFB3] bg-white disabled:bg-[#F5ECE2] disabled:text-[#6B5F55] font-mono tabular-nums text-sm text-[#181512] focus:border-[#EA580C] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="setup-owner"
                        className="block text-xs font-semibold text-[#181512] mb-1.5"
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
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7CFB3] bg-white text-sm text-[#181512] focus:border-[#EA580C] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="setup-phone"
                        className="block text-xs font-semibold text-[#181512] mb-1.5"
                      >
                        Phone / WhatsApp Number *
                      </label>
                      <input
                        id="setup-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={10}
                        pattern="[6-9][0-9]{9}"
                        title="Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9"
                        required
                        value={ownerPhone}
                        onChange={(e) => {
                          setOwnerPhone(normalizeIndianPhoneInput(e.target.value));
                          if (formError) setFormError(null);
                        }}
                        placeholder="10-digit mobile (starts with 6–9)"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7CFB3] bg-white font-mono text-sm text-[#181512] focus:border-[#EA580C] focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-[#6B5F55]">
                        Must be 10 digits starting with 6, 7, 8, or 9.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="setup-email"
                      className="block text-xs font-semibold text-[#181512] mb-1.5"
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
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E7CFB3] bg-white text-sm text-[#181512] focus:border-[#EA580C] focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-[#6B5F55]">
                      We&apos;ll send all your onboarding details, admin login access, and live QR
                      links to this email address.
                    </p>
                  </div>

                  {formError && (
                    <p
                      role="alert"
                      className="text-xs font-semibold text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl px-3.5 py-2.5"
                    >
                      {formError}
                    </p>
                  )}

                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={submittingForm}
                      className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {submittingForm ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Submitting Request...
                        </>
                      ) : (
                        <>
                          Request onboarding
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Right: Accessible Frequently Asked Questions (FAQ) Accordion */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2">
                <p className="text-xs sm:text-sm font-bold text-[#0F5132]">
                  Frequently Asked Questions (FAQ)
                </p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-[#181512]">
                  Straight answers for restaurant owners
                </h2>
              </div>

              <div className="divide-y divide-[#EAE0D2] border-t border-b border-[#EAE0D2]">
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
                        <span className="text-sm sm:text-base font-bold text-[#181512]">
                          {item.q}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#EA580C] shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p className="text-sm text-[#4A423B] leading-relaxed pt-2.5 pr-6">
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

      {/* Rich Espresso Footer */}
      <footer className="bg-[#181512] text-[#D6CFC7] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <KasaQrLogo tone="dark" size="sm" />
            <p className="text-xs text-[#C9C0B6]">
              Commission-Free Quick Response (QR) Menu Ordering for Indian Restaurants &amp; Cafes ·
              Design and maintained by{' '}
              <a
                href="https://mahishika.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white hover:text-[#FCD34D] underline-offset-4 hover:underline transition-colors"
              >
                @mahishika.digital
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-[#D6CFC7]">
            {NAV_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="hover:text-[#FCD34D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {link.label}
              </button>
            ))}
            <a
              href="/stories"
              onClick={(e) => {
                e.preventDefault();
                onOpenStories();
              }}
              className="hover:text-[#FCD34D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Stories
            </a>
            <button
              type="button"
              onClick={() => scrollToSection('setup-form')}
              className="text-[#FCD34D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book a Setup
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
