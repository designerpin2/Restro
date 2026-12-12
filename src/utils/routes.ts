import { RESERVED_USERNAMES } from '../firebase';
import type { FulfillmentType, Restaurant } from '../types/order';

export type AppTab = 'menu' | 'track' | 'kitchen' | 'restro_admin' | 'super_admin';
export type KitchenSubTab = 'tickets' | 'menu' | 'profile';
export type RestroAdminSubTab = 'pnl' | 'reports' | 'menu' | 'specials' | 'orders' | 'team' | 'qr';
export type SuperAdminSubTab =
  | 'onboarding'
  | 'restaurants'
  | 'access'
  | 'reports'
  | 'live_ops'
  | 'dish_publisher'
  | 'specials'
  | 'stories';

export const KITCHEN_SUBTAB_SLUGS: Record<KitchenSubTab, string> = {
  tickets: 'live-orders',
  menu: 'customize-menu',
  profile: 'edit-chef-owner',
};

export const RESTRO_ADMIN_SUBTAB_SLUGS: Record<RestroAdminSubTab, string> = {
  pnl: 'daily-pnl',
  reports: 'sales-report',
  menu: 'menu',
  specials: 'daily-specials',
  orders: 'order-history',
  team: 'team-chefs',
  qr: 'qr-stickers',
};

export const SUPER_ADMIN_SUBTAB_SLUGS: Record<SuperAdminSubTab, string> = {
  onboarding: 'onboarding',
  restaurants: 'outlets',
  access: 'access',
  reports: 'sales-report',
  live_ops: 'live-ops',
  dish_publisher: 'dish-publisher',
  specials: 'daily-specials',
  stories: 'stories',
};

export interface ParsedAppRoute {
  isHomePage: boolean;
  isStoriesIndex: boolean;
  storySlug: string | null;
  onboardingTrackingCode: string | null;
  isSuperAdminLogin: boolean;
  isRestroLogin: boolean;
  restroLoginSlug: string | null;
  restaurantId: string | null;
  restaurantSlug: string | null;
  tab: AppTab;
  kitchenSubTab: KitchenSubTab;
  restroAdminSubTab: RestroAdminSubTab;
  superAdminSubTab: SuperAdminSubTab;
  fulfillment: FulfillmentType;
  table: string;
  /** True when the URL explicitly requested a kitchen or admin sub-route that requires auth */
  explicitProtectedRoute: boolean;
}

function parseKitchenSubSlug(raw?: string): KitchenSubTab | null {
  switch ((raw ?? '').toLowerCase()) {
    case 'live-orders':
    case 'live-order':
    case 'tickets':
      return 'tickets';
    case 'customize-menu':
    case 'customise-menu':
    case 'menu':
      return 'menu';
    case 'edit-chef-owner':
    case 'chef-owner':
    case 'profile':
      return 'profile';
    default:
      return null;
  }
}

function parseRestroAdminSubSlug(raw?: string): RestroAdminSubTab | null {
  switch ((raw ?? '').toLowerCase()) {
    case 'daily-pnl':
    case 'pnl':
      return 'pnl';
    case 'sales-report':
    case 'sales-reports':
    case 'reports':
      return 'reports';
    case 'menu':
      return 'menu';
    case 'daily-specials':
    case 'specials':
    case 'promos':
      return 'specials';
    case 'order-history':
    case 'orders':
      return 'orders';
    case 'team-chefs':
    case 'team':
      return 'team';
    case 'qr-stickers':
    case 'qr':
      return 'qr';
    default:
      return null;
  }
}

function parseSuperAdminSubSlug(raw?: string): SuperAdminSubTab | null {
  switch ((raw ?? '').toLowerCase()) {
    case 'onboarding':
    case 'leads':
      return 'onboarding';
    case 'outlets':
    case 'restaurants':
      return 'restaurants';
    case 'access':
      return 'access';
    case 'sales-report':
    case 'sales-reports':
    case 'reports':
      return 'reports';
    case 'live-ops':
    case 'live_ops':
      return 'live_ops';
    case 'dish-publisher':
    case 'dish_publisher':
      return 'dish_publisher';
    case 'daily-specials':
    case 'specials':
    case 'promos':
      return 'specials';
    case 'stories':
    case 'blog':
      return 'stories';
    default:
      return null;
  }
}

export function getRestaurantRouteSlug(restaurant: Pick<Restaurant, 'id' | 'username'>): string {
  const cleanUsername = (restaurant.username ?? '').trim().toLowerCase();
  if (cleanUsername && !RESERVED_USERNAMES.has(cleanUsername)) {
    return cleanUsername;
  }
  return restaurant.id;
}

export function parseLocationRoute(
  pathnameInput?: string,
  searchInput?: string
): ParsedAppRoute {
  const rawPathname =
    pathnameInput ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const rawSearch =
    searchInput ?? (typeof window !== 'undefined' ? window.location.search : '');

  const pathname = rawPathname.replace(/\/+$/, '') || '/';
  const segments = pathname
    .split('/')
    .filter(Boolean)
    .map((s) => decodeURIComponent(s));
  const params = new URLSearchParams(rawSearch);

  const mode = params.get('mode');
  const tableParam = params.get('table');
  const viewParam = params.get('view');
  const portalParam = params.get('portal');
  const restaurantQueryId = params.get('restaurant');

  let fulfillment: FulfillmentType = 'dine_in';
  let table = '3';
  if (mode === 'street') {
    fulfillment = 'street_queue';
    table = '';
  } else if (mode === 'takeaway') {
    fulfillment = 'takeaway';
    table = '';
  } else if (tableParam) {
    fulfillment = 'dine_in';
    table = tableParam.slice(0, 12);
  }

  const base: ParsedAppRoute = {
    isHomePage: false,
    isStoriesIndex: false,
    storySlug: null,
    onboardingTrackingCode: null,
    isSuperAdminLogin: false,
    isRestroLogin: false,
    restroLoginSlug: null,
    restaurantId: restaurantQueryId,
    restaurantSlug: null,
    tab: 'menu',
    kitchenSubTab: 'tickets',
    restroAdminSubTab: 'pnl',
    superAdminSubTab: 'restaurants',
    fulfillment,
    table,
    explicitProtectedRoute: false,
  };

  // 0. Public Restaurant Onboarding Progress Tracker (/onboarding/<trackingCode>)
  if (segments[0]?.toLowerCase() === 'onboarding' && segments[1]) {
    const cleanCode = segments[1].trim().toLowerCase().replace(/[^a-z0-9-]+/g, '');
    if (cleanCode.length >= 4) {
      return {
        ...base,
        onboardingTrackingCode: cleanCode,
      };
    }
  }

  // 0b. Public Stories / SEO Blog routes (/stories and /stories/<slug>)
  if (segments[0]?.toLowerCase() === 'stories') {
    if (segments[1]) {
      return {
        ...base,
        storySlug: segments[1].toLowerCase(),
      };
    }
    return {
      ...base,
      isStoriesIndex: true,
    };
  }

  // 1. Super Admin Login (/super-admin-login or ?portal=super-admin)
  if (pathname === '/super-admin-login' || portalParam === 'super-admin') {
    return { ...base, isSuperAdminLogin: true };
  }

  // 2. Super Admin Workspace (/super-admin or /super-admin/<subtab>)
  if (segments[0]?.toLowerCase() === 'super-admin') {
    const parsedSub = parseSuperAdminSubSlug(segments[1]) ?? 'restaurants';
    return {
      ...base,
      tab: 'super_admin',
      superAdminSubTab: parsedSub,
      explicitProtectedRoute: true,
    };
  }

  // 3. Canonical Restaurant Hierarchy: /restaurant/<username>/...
  if (segments[0]?.toLowerCase() === 'restaurant' && segments[1]) {
    const slug = segments[1].toLowerCase();
    const section = (segments[2] ?? '').toLowerCase();
    const subSegment = (segments[3] ?? '').toLowerCase();

    if (section === 'login') {
      return {
        ...base,
        isRestroLogin: true,
        restroLoginSlug: slug,
        restaurantSlug: slug,
      };
    }

    if (section === 'track') {
      return {
        ...base,
        restaurantSlug: slug,
        tab: 'track',
      };
    }

    if (section === 'kitchen') {
      const parsedKitchen = parseKitchenSubSlug(subSegment);
      return {
        ...base,
        restaurantSlug: slug,
        tab: 'kitchen',
        kitchenSubTab: parsedKitchen ?? 'tickets',
        explicitProtectedRoute: Boolean(parsedKitchen),
      };
    }

    if (section === 'admin' || section === 'restro-admin') {
      const parsedAdmin = parseRestroAdminSubSlug(subSegment);
      return {
        ...base,
        restaurantSlug: slug,
        tab: 'restro_admin',
        restroAdminSubTab: parsedAdmin ?? 'pnl',
        explicitProtectedRoute: true,
      };
    }

    // /restaurant/<slug> or /restaurant/<slug>/menu
    return {
      ...base,
      restaurantSlug: slug,
      tab: 'menu',
    };
  }

  // 4. Legacy Restaurant Login aliases:
  //    /<username>/login, /r/<id>/login, /restro-login, ?portal=restro-admin
  if (segments.length === 2 && segments[1].toLowerCase() === 'login') {
    const slug = segments[0].toLowerCase();
    if (slug !== 'super-admin-login') {
      return {
        ...base,
        isRestroLogin: true,
        restroLoginSlug: slug,
        restaurantSlug: slug,
      };
    }
  }

  if (segments[0]?.toLowerCase() === 'r' && segments[1]) {
    const legacyId = segments[1];
    if (segments[2]?.toLowerCase() === 'login') {
      return {
        ...base,
        isRestroLogin: true,
        restroLoginSlug: legacyId.toLowerCase(),
        restaurantId: legacyId,
      };
    }
    return {
      ...base,
      restaurantId: legacyId,
      tab: viewParam === 'kitchen' || viewParam === 'track' ? viewParam : 'menu',
    };
  }

  if (pathname === '/restro-login' || portalParam === 'restro-admin') {
    return {
      ...base,
      isRestroLogin: true,
      restroLoginSlug: restaurantQueryId?.toLowerCase() || null,
    };
  }

  // 5. Legacy single-segment storefront slug: /<username> (and /<username>/menu|track|kitchen|admin/...)
  if (segments.length >= 1) {
    const first = segments[0].toLowerCase();
    if (/^[a-z0-9][a-z0-9_-]{1,39}$/.test(first) && !RESERVED_USERNAMES.has(first)) {
      const section = (segments[1] ?? '').toLowerCase();
      const subSegment = (segments[2] ?? '').toLowerCase();
      if (section === 'track') {
        return { ...base, restaurantSlug: first, tab: 'track' };
      }
      if (section === 'kitchen') {
        const parsedKitchen = parseKitchenSubSlug(subSegment);
        return {
          ...base,
          restaurantSlug: first,
          tab: 'kitchen',
          kitchenSubTab: parsedKitchen ?? 'tickets',
          explicitProtectedRoute: Boolean(parsedKitchen),
        };
      }
      if (section === 'admin' || section === 'restro-admin') {
        const parsedAdmin = parseRestroAdminSubSlug(subSegment);
        return {
          ...base,
          restaurantSlug: first,
          tab: 'restro_admin',
          restroAdminSubTab: parsedAdmin ?? 'pnl',
          explicitProtectedRoute: true,
        };
      }
      return {
        ...base,
        restaurantSlug: first,
        tab: viewParam === 'kitchen' || viewParam === 'track' ? viewParam : 'menu',
      };
    }
  }

  // 6. Root path (/) — marketing homepage unless app query params (?restaurant=, ?table=, ?mode=, ?view=) exist
  const hasAppParams =
    params.has('restaurant') ||
    params.has('table') ||
    params.has('mode') ||
    params.has('view') ||
    params.has('portal');

  if (pathname === '/' && !hasAppParams) {
    return { ...base, isHomePage: true };
  }

  const fallbackTab: AppTab =
    viewParam === 'kitchen' || viewParam === 'track' ? viewParam : 'menu';
  return { ...base, tab: fallbackTab };
}

export interface BuildAppUrlInput {
  isHomePage?: boolean;
  isStoriesIndex?: boolean;
  storySlug?: string | null;
  onboardingTrackingCode?: string | null;
  isSuperAdminLogin?: boolean;
  isRestroLogin?: boolean;
  restaurantSlug: string;
  tab: AppTab;
  kitchenSubTab: KitchenSubTab;
  restroAdminSubTab: RestroAdminSubTab;
  superAdminSubTab: SuperAdminSubTab;
  canManageKitchen: boolean;
  preserveSearch?: string;
}

export function buildAppUrl({
  isHomePage = false,
  isStoriesIndex = false,
  storySlug = null,
  onboardingTrackingCode = null,
  isSuperAdminLogin = false,
  isRestroLogin = false,
  restaurantSlug,
  tab,
  kitchenSubTab,
  restroAdminSubTab,
  superAdminSubTab,
  canManageKitchen,
  preserveSearch,
}: BuildAppUrlInput): string {
  if (isSuperAdminLogin) return '/super-admin-login';
  if (onboardingTrackingCode) {
    return `/onboarding/${encodeURIComponent(onboardingTrackingCode.toLowerCase())}`;
  }
  if (storySlug) return `/stories/${encodeURIComponent(storySlug)}`;
  if (isStoriesIndex) return '/stories';
  if (isHomePage) return '/';

  const safeSlug = encodeURIComponent(restaurantSlug || 'swad41nangloi');

  if (isRestroLogin) {
    return `/${safeSlug}/login`;
  }

  if (tab === 'super_admin') {
    return `/super-admin/${SUPER_ADMIN_SUBTAB_SLUGS[superAdminSubTab]}`;
  }

  let nextPath = `/${safeSlug}/menu`;
  if (tab === 'track') {
    nextPath = `/${safeSlug}/track`;
  } else if (tab === 'kitchen') {
    nextPath = canManageKitchen
      ? `/${safeSlug}/kitchen/${KITCHEN_SUBTAB_SLUGS[kitchenSubTab]}`
      : `/${safeSlug}/kitchen`;
  } else if (tab === 'restro_admin') {
    nextPath = `/${safeSlug}/admin/${RESTRO_ADMIN_SUBTAB_SLUGS[restroAdminSubTab]}`;
  }

  // Only keep table / mode query parameters on the menu route (strip legacy restaurant/view/portal params)
  if (tab === 'menu' && preserveSearch) {
    const incoming = new URLSearchParams(preserveSearch);
    const kept = new URLSearchParams();
    const tableVal = incoming.get('table');
    const modeVal = incoming.get('mode');
    if (tableVal) kept.set('table', tableVal);
    if (modeVal) kept.set('mode', modeVal);
    const qs = kept.toString();
    if (qs) {
      return `${nextPath}?${qs}`;
    }
  }

  return nextPath;
}
