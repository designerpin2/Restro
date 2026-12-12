import {
  getOnboardingTrackerUrl,
  getRestaurantLoginUrl,
  getRestaurantPublicUrl,
  LIVE_APP_URL,
  sanitizeUsername,
} from '../firebase';
import type {
  OnboardingChecklist,
  OnboardingLead,
  OnboardingStage,
  Restaurant,
} from '../types/order';
import { normalizeIndianPhoneInput } from './validation';

export const DEFAULT_ONBOARDING_CHECKLIST: OnboardingChecklist = {
  outletCreated: false,
  menuUploaded: false,
  staffInvited: false,
  testOrderVerified: false,
  qrPackShared: false,
};

export interface OnboardingStageMeta {
  id: OnboardingStage;
  label: string;
  shortLabel: string;
  customerLabel: string;
  badgeClass: string;
  dotClass: string;
  order: number;
}

export const ONBOARDING_STAGES: OnboardingStageMeta[] = [
  {
    id: 'new_lead',
    label: 'New Lead',
    shortLabel: 'New Lead',
    customerLabel: 'Request Received',
    badgeClass: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
    dotClass: 'bg-[#EA580C]',
    order: 0,
  },
  {
    id: 'contacted',
    label: 'Telecaller Contacted',
    shortLabel: 'Contacted',
    customerLabel: 'Onboarding Call Complete',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    dotClass: 'bg-[#D97706]',
    order: 1,
  },
  {
    id: 'menu_collected',
    label: 'Menu Collected',
    shortLabel: 'Menu Ready',
    customerLabel: 'Digitizing Your Menu',
    badgeClass: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    dotClass: 'bg-[#15803D]',
    order: 2,
  },
  {
    id: 'outlet_configured',
    label: 'Outlet Configured',
    shortLabel: 'Configured',
    customerLabel: 'Storefront & Kitchen Configured',
    badgeClass: 'bg-[#F0FDF4] text-[#166534] border-[#86EFAC]',
    dotClass: 'bg-[#166534]',
    order: 3,
  },
  {
    id: 'qr_shared',
    label: 'QR Pack Shared',
    shortLabel: 'QR Shared',
    customerLabel: 'QR Pack Ready for Tables',
    badgeClass: 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]',
    dotClass: 'bg-[#0F5132]',
    order: 4,
  },
  {
    id: 'live',
    label: 'Live on kasaqr.in',
    shortLabel: 'Live',
    customerLabel: 'Live & Accepting QR Orders',
    badgeClass: 'bg-[#166534] text-white border-[#14532D]',
    dotClass: 'bg-[#166534]',
    order: 5,
  },
  {
    id: 'on_hold',
    label: 'On Hold',
    shortLabel: 'On Hold',
    customerLabel: 'Paused Temporarily',
    badgeClass: 'bg-[#F2F2EE] text-[#575752] border-[#D6D6CF]',
    dotClass: 'bg-[#8E8E87]',
    order: 6,
  },
  {
    id: 'dropped',
    label: 'Dropped',
    shortLabel: 'Dropped',
    customerLabel: 'Request Closed',
    badgeClass: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
    dotClass: 'bg-[#B91C1C]',
    order: 7,
  },
];

export const ONBOARDING_STAGE_MAP: Record<OnboardingStage, OnboardingStageMeta> =
  ONBOARDING_STAGES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<OnboardingStage, OnboardingStageMeta>
  );

export interface OnboardingChecklistStep {
  key: keyof OnboardingChecklist;
  title: string;
  adminHint: string;
  customerDescription: string;
}

export const ONBOARDING_CHECKLIST_STEPS: OnboardingChecklistStep[] = [
  {
    key: 'outletCreated',
    title: 'Outlet Profile & Live URL Reserved',
    adminHint: 'Create outlet in KasaQR & lock https://kasaqr.in/<slug>/menu',
    customerDescription: 'Your restaurant profile and unique KasaQR ordering link are set up.',
  },
  {
    key: 'menuUploaded',
    title: 'Digital Menu & Prices Verified',
    adminHint: 'Upload dishes, categories, veg/non-veg icons & pricing',
    customerDescription: 'Your dishes, categories, and prices are live on the digital menu.',
  },
  {
    key: 'staffInvited',
    title: 'Owner & Kitchen Login Invited',
    adminHint: 'Assign owner/chef email in Access & Team for KDS + Admin login',
    customerDescription: 'Your owner and kitchen team login access has been configured.',
  },
  {
    key: 'testOrderVerified',
    title: 'Test Order Checked on Kitchen Display',
    adminHint: 'Place a test QR order and confirm kitchen bell + status flow',
    customerDescription: 'We verified your live ordering and Kitchen Display workflow.',
  },
  {
    key: 'qrPackShared',
    title: 'Printable Table / Counter QR Pack Shared',
    adminHint: 'Generate QR posters in QR Studio and share PDF/print pack',
    customerDescription: 'Your scannable table and counter QR codes are ready to print.',
  },
];

export function getChecklistProgress(checklist?: Partial<OnboardingChecklist> | null): {
  completed: number;
  total: number;
  percent: number;
} {
  const safe = checklist ?? DEFAULT_ONBOARDING_CHECKLIST;
  const total = ONBOARDING_CHECKLIST_STEPS.length;
  const completed = ONBOARDING_CHECKLIST_STEPS.filter((step) => Boolean(safe[step.key])).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}

export function isLeadStalled(lead: Pick<OnboardingLead, 'stage' | 'updatedAt' | 'createdAt'>): {
  stalled: boolean;
  hoursSinceUpdate: number;
} {
  if (lead.stage === 'live' || lead.stage === 'dropped' || lead.stage === 'on_hold') {
    return { stalled: false, hoursSinceUpdate: 0 };
  }
  const refTime = new Date(lead.updatedAt || lead.createdAt).getTime();
  if (!Number.isFinite(refTime)) {
    return { stalled: false, hoursSinceUpdate: 0 };
  }
  const hoursSinceUpdate = Math.max(0, Math.floor((Date.now() - refTime) / (1000 * 60 * 60)));
  return {
    stalled: hoursSinceUpdate >= 24,
    hoursSinceUpdate,
  };
}

export function generateTrackingCode(restaurantName: string): string {
  const slugPart = (restaurantName || 'cafe')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 6);
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 6);
  const timePart = Date.now().toString(36).slice(-4);
  const prefix = slugPart.length >= 2 ? slugPart : 'kqr';
  return `${prefix}-${timePart}${rand}`.slice(0, 24);
}

export function suggestSlugFromName(restaurantName: string, city?: string): string {
  const base = sanitizeUsername(restaurantName.replace(/\s+/g, ''));
  if (base.length >= 3) return base;
  const combined = sanitizeUsername(`${restaurantName}${city ?? ''}`.replace(/\s+/g, ''));
  if (combined.length >= 3) return combined;
  return `cafe${Date.now().toString(36).slice(-4)}`;
}

export function buildWelcomeWhatsAppMessage(
  lead: Pick<
    OnboardingLead,
    'restaurantName' | 'ownerName' | 'trackingCode' | 'linkedRestaurantId' | 'linkedRestaurantSlug'
  >,
  linkedRestaurant?: Restaurant | null
): string {
  const slug = linkedRestaurant?.username || lead.linkedRestaurantSlug || lead.linkedRestaurantId;
  const liveMenuUrl = linkedRestaurant
    ? getRestaurantPublicUrl(linkedRestaurant.customUrl, linkedRestaurant.id, linkedRestaurant.username)
    : slug
      ? `${LIVE_APP_URL}/${encodeURIComponent(slug)}/menu`
      : `${LIVE_APP_URL}/`;
  const adminLoginUrl = linkedRestaurant
    ? getRestaurantLoginUrl(linkedRestaurant.customUrl, linkedRestaurant.id, linkedRestaurant.username)
    : slug
      ? `${LIVE_APP_URL}/${encodeURIComponent(slug)}/login`
      : `${LIVE_APP_URL}/`;
  const trackerUrl = getOnboardingTrackerUrl(lead.trackingCode);

  return [
    `Namaste ${lead.ownerName}!`,
    `Welcome to KasaQR — your onboarding for *${lead.restaurantName}* is now *100% Complete & Live*!`,
    ``,
    `Live QR Menu Link:`,
    liveMenuUrl,
    ``,
    `Admin & Kitchen Login:`,
    adminLoginUrl,
    ``,
    `Onboarding Summary:`,
    trackerUrl,
    ``,
    `Quick Start: Open your Admin link to download your printable Table/Counter QR pack and open the Kitchen Display screen to receive live orders at 0% commission.`,
    ``,
    `— Team KasaQR (${LIVE_APP_URL})`,
  ].join('\n');
}

export function buildProgressWhatsAppMessage(
  lead: Pick<OnboardingLead, 'restaurantName' | 'ownerName' | 'trackingCode' | 'checklist' | 'stage'>
): string {
  const progress = getChecklistProgress(lead.checklist);
  const trackerUrl = getOnboardingTrackerUrl(lead.trackingCode);
  const stageLabel = ONBOARDING_STAGE_MAP[lead.stage]?.customerLabel ?? 'In Progress';
  return [
    `Namaste ${lead.ownerName}!`,
    `Here is your live KasaQR onboarding progress link for *${lead.restaurantName}* (${progress.percent}% complete — ${stageLabel}):`,
    trackerUrl,
    ``,
    `You can track every setup step in real time here. Reply anytime if you need help with your menu or table QR codes.`,
    `— Team KasaQR`,
  ].join('\n');
}

export function buildWhatsAppHref(phone: string, message: string): string {
  const normalized = normalizeIndianPhoneInput(phone);
  const digits = normalized.length === 10 ? `91${normalized}` : normalized;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
