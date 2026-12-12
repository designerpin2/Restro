import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getIndianPhoneError, normalizeIndianPhoneInput } from '../utils/validation';
import {
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  FIREBASE_API_KEY,
  FIREBASE_AUTH_DOMAIN,
  getRestaurantPublicUrl,
  googleProvider,
  handleFirestoreError,
  isBootstrappedSuperAdmin,
  LIVE_APP_URL,
  OperationType,
  sanitizeHttpUrl,
  sanitizeUsername,
} from '../firebase';
import { buildPlateSizeModifier, buildStandardModifiers } from '../data/menu';
import { createSeedPlatformState } from '../data/seedData';
import { ORDER_CANCEL_WINDOW_SECONDS } from '../types/order';
import {
  getCancelWindowRemainingSeconds,
  getKitchenAcceptLockSeconds,
} from '../utils/orderTiming';
import { isRestaurantDeleteExpired } from '../utils/restaurantDeletion';
import type {
  AdminEmailGrant,
  AuthRole,
  AuthSession,
  AuthStatus,
  CartItem,
  CustomerPing,
  DailyExpense,
  ExpenseCategory,
  FulfillmentType,
  MenuItem,
  Order,
  OrderStatus,
  PaymentMethod,
  PlateSizePricing,
  Restaurant,
  RestaurantDietaryType,
  SpiceLevel,
  StaffTitle,
  VenueMode,
} from '../types/order';

const EMAIL_OTP_STORAGE_KEY = 'swad_pending_email_otp';
const PORTAL_PREF_STORAGE_KEY = 'swad_portal_pref';
const EMAIL_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;

export type EmailPasswordAuthResult =
  | { status: 'authenticated'; session: AuthSession }
  | { status: 'verification_sent' | 'needs_verification'; email: string };

export interface PendingEmailLinkInfo {
  href: string;
  suggestedEmail?: string;
  role: AuthRole;
  restaurantId?: string;
}

export interface CreateOrderInput {
  restaurantId: string;
  fulfillmentType: FulfillmentType;
  tableNumber?: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  upiRefLast4?: string;
  items: CartItem[];
}

export interface CreateRestaurantInput {
  name: string;
  subtitle?: string;
  venueMode: VenueMode;
  dietaryType?: RestaurantDietaryType;
  address?: string;
  phone?: string;
  ownerName?: string;
  ownerPhone?: string;
  headOfChefName?: string;
  chefName?: string;
  chefSpecialty?: string;
  kitchenHygieneNote?: string;
  estimatedPrepMinutes?: number;
  restaurantEmail?: string;
  adminEmail?: string;
  upiId?: string;
  upiPayeeName?: string;
  username?: string;
  customUrl?: string;
}

export interface AddDishInput {
  name: string;
  category: string;
  description: string;
  price: number;
  costPrice: number;
  prepMinutes: number;
  spiceLevel?: SpiceLevel;
  plateSizes?: PlateSizePricing;
  isVeg: boolean;
  image: string;
  includeDesiGheeOption: boolean;
}

export interface UpdateDishInput {
  name?: string;
  category?: string;
  description?: string;
  price?: number;
  costPrice?: number;
  prepMinutes?: number;
  spiceLevel?: SpiceLevel | null;
  plateSizes?: PlateSizePricing | null;
  isVeg?: boolean;
  isAvailable?: boolean;
  image?: string;
  includeDesiGheeOption?: boolean;
}

function roundMoney(v: number): number {
  return Math.round(v * 100) / 100;
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${base || 'restro'}-${Date.now().toString(36).slice(-4)}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `••••••${digits.slice(-4)}`;
}

async function hashPhoneLast10(phone: string): Promise<string> {
  const digits = phone.replace(/\D/g, '');
  const last10 = digits.slice(-10) || digits;
  const encoded = new TextEncoder().encode(`swad41-phone:${last10}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  if (val && typeof val === 'object' && 'seconds' in val && typeof (val as { seconds: unknown }).seconds === 'number') {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Timestamp) && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function buildReadyMessage(order: Order): string {
  if (order.fulfillmentType === 'dine_in' && order.tableNumber) {
    return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${order.restaurantName} is ready and on its way to Table ${order.tableNumber}!`;
  }
  const dest =
    order.fulfillmentType === 'takeaway' ? 'the takeaway counter' : 'the pickup counter';
  return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${order.restaurantName} is ready! You can pick it up from ${dest}.`;
}

function computeEstimatedMinutes(items: CartItem[], fallback: number): number {
  if (items.length === 0) return fallback;
  const maxItem = items.reduce((max, i) => Math.max(max, i.prepMinutes || 8), 0);
  const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
  const overhead = Math.min(12, Math.max(0, totalQty - 1) * 2);
  return Math.max(4, maxItem + overhead);
}

function sanitizeImageUrl(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (str.startsWith('dishMedia:')) return str.slice(0, 120);
  if (str.startsWith('/assets/') || str.startsWith('/src/assets/')) return str;
  if (str.startsWith('https://')) return str;
  return '/assets/dishes/special.jpg';
}

const MAX_DISH_IMAGE_BYTES = 500 * 1024; // 500 KB strict cap
const ALLOWED_DISH_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function normalizeEmail(raw?: string): string {
  return (raw ?? '').trim().toLowerCase().slice(0, 160);
}

function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email);
}

function sanitizeCustomCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    const cleaned = String(entry ?? '').trim().slice(0, 48);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= 50) break;
  }
  return out;
}

async function withFreshTokenRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
    const msg = err instanceof Error ? err.message : String(err);
    const isPermDenied =
      code === 'permission-denied' || msg.toLowerCase().includes('missing or insufficient permissions');
    if (isPermDenied && auth.currentUser) {
      try {
        await auth.currentUser.reload();
        await auth.currentUser.getIdToken(true);
      } catch {
        // Ignore refresh error and let retry produce real error
      }
      return await operation();
    }
    throw err;
  }
}

function normalizeDietaryType(raw: unknown): RestaurantDietaryType {
  if (raw === 'veg' || raw === 'non_veg' || raw === 'both') return raw;
  return 'both';
}

function buildRestaurantFirestorePayload(r: Restaurant, isNew: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: r.id,
    name: r.name.slice(0, 100),
    subtitle: r.subtitle.slice(0, 160),
    venueMode: r.venueMode === 'street_counter' ? 'street_counter' : 'hybrid',
    dietaryType: normalizeDietaryType(r.dietaryType),
    currencySymbol: (r.currencySymbol || '₹').slice(0, 8),
    taxRate: Math.max(0, Math.min(0.28, Number(r.taxRate) || 0)),
    estimatedPrepMinutes: Math.max(1, Math.min(60, Math.round(Number(r.estimatedPrepMinutes) || 10))),
    address: (r.address || 'New Delhi, India').slice(0, 240),
    phoneNumbers: (r.phoneNumbers || []).slice(0, 5),
    ownerName: (r.ownerName || 'Outlet Owner').slice(0, 100),
    ownerPhone: (r.ownerPhone || '—').slice(0, 32),
    chefName: (r.chefName || 'Head Kitchen Chef').slice(0, 100),
    chefSpecialty: (r.chefSpecialty || 'Fresh Indian Tawa Kitchen').slice(0, 180),
    kitchenHygieneNote: (r.kitchenHygieneNote || 'Open Hygienic Kitchen · Prepared Fresh on Order').slice(0, 180),
    isActive: r.isActive !== false,
    acceptingOrders: r.acceptingOrders !== false,
    menu: stripUndefined(r.menu.slice(0, 200)),
    updatedAt: serverTimestamp(),
  };
  const customCategories = sanitizeCustomCategories(r.customCategories);
  if (customCategories.length > 0) {
    payload.customCategories = customCategories;
  }
  if (r.headOfChefName && r.headOfChefName.trim()) {
    payload.headOfChefName = r.headOfChefName.trim().slice(0, 100);
  }
  const safeUsername = sanitizeUsername(r.username);
  if (safeUsername) {
    payload.username = safeUsername;
  }
  const safeCustomUrl = sanitizeHttpUrl(r.customUrl);
  if (safeCustomUrl) {
    payload.customUrl = safeCustomUrl.slice(0, 240);
  }
  if (typeof r.upiId === 'string' && r.upiId.trim()) {
    payload.upiId = r.upiId.trim().toLowerCase().slice(0, 160);
  }
  if (typeof r.upiPayeeName === 'string' && r.upiPayeeName.trim()) {
    payload.upiPayeeName = r.upiPayeeName.trim().slice(0, 100);
  }
  if (isNew) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

export function useLiveOrders(options?: {
  onNewOrder?: (order: Order) => void;
  onOrderPinged?: (payload: { orderId: string; ping: CustomerPing; order: Order }) => void;
}) {
  const initialSeed = useRef(createSeedPlatformState()).current;

  const [cloudRestaurants, setCloudRestaurants] = useState<Restaurant[] | null>(null);
  const [privateSettingsByRestro, setPrivateSettingsByRestro] = useState<
    Record<string, { restaurantEmail?: string; adminEmail?: string }>
  >({});
  const [adminEmailGrants, setAdminEmailGrants] = useState<AdminEmailGrant[]>([]);
  const [dishMediaByRestro, setDishMediaByRestro] = useState<
    Record<string, Record<string, string>>
  >({});
  const loadedDishMediaRestrosRef = useRef<Set<string>>(new Set());
  const [expensesByRestaurant, setExpensesByRestaurant] = useState<Record<string, DailyExpense[]>>({});
  const [rawOrders, setRawOrders] = useState<Order[]>([]);
  const [orderContactsMap, setOrderContactsMap] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(true);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const serverClockOffsetRef = useRef(0);
  serverClockOffsetRef.current = serverClockOffsetMs;
  const [pendingEmailLinkInfo, setPendingEmailLinkInfo] = useState<PendingEmailLinkInfo | null>(
    null
  );

  // Sync device clock against server UTC time so 90s cancel/kitchen lock timers ignore local clock skew
  useEffect(() => {
    let active = true;
    let inFlight = false;
    let lastSyncedAt = 0;
    let activeController: AbortController | null = null;
    const MIN_RESYNC_INTERVAL_MS = 5 * 60 * 1000;

    const syncClock = async (force = false) => {
      if (!active || inFlight) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (!force && lastSyncedAt > 0 && Date.now() - lastSyncedAt < MIN_RESYNC_INTERVAL_MS) {
        return;
      }

      inFlight = true;
      const controller = new AbortController();
      activeController = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 5000);
      const t0 = Date.now();
      try {
        const res = await fetch('/api/time', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const t1 = Date.now();
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as { serverNowMs?: number } | null;
          if (active && data && typeof data.serverNowMs === 'number' && Number.isFinite(data.serverNowMs)) {
            const estimatedClientNow = Math.round((t0 + t1) / 2);
            const offset = data.serverNowMs - estimatedClientNow;
            serverClockOffsetRef.current = offset;
            setServerClockOffsetMs(offset);
            lastSyncedAt = Date.now();
            return;
          }
        }
        const dateHeader = res.headers.get('date');
        if (active && dateHeader) {
          const serverMs = new Date(dateHeader).getTime();
          if (Number.isFinite(serverMs)) {
            const estimatedClientNow = Math.round((t0 + t1) / 2);
            const offset = serverMs - estimatedClientNow;
            serverClockOffsetRef.current = offset;
            setServerClockOffsetMs(offset);
            lastSyncedAt = Date.now();
          }
        }
      } catch {
        // Keep current local clock offset when server is unreachable or request aborted
      } finally {
        window.clearTimeout(timeoutId);
        if (activeController === controller) {
          activeController = null;
        }
        inFlight = false;
      }
    };

    void syncClock(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncClock(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      if (activeController) {
        activeController.abort();
      }
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Firebase Auth state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [preferredPortal, setPreferredPortal] = useState<{
    role: AuthRole;
    restaurantId?: string;
  } | null>(() => {
    try {
      const raw =
        sessionStorage.getItem(PORTAL_PREF_STORAGE_KEY) ||
        localStorage.getItem(PORTAL_PREF_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as { role: AuthRole; restaurantId?: string }) : null;
    } catch {
      return null;
    }
  });

  const authSessionRef = useRef<AuthSession | null>(authSession);
  authSessionRef.current = authSession;
  const preferredPortalRef = useRef(preferredPortal);
  preferredPortalRef.current = preferredPortal;
  const cloudRestaurantsRef = useRef(cloudRestaurants);
  cloudRestaurantsRef.current = cloudRestaurants;

  const setPortalPreference = useCallback((pref: { role: AuthRole; restaurantId?: string } | null) => {
    setPreferredPortal(pref);
    preferredPortalRef.current = pref;
    try {
      if (pref) {
        const serialized = JSON.stringify(pref);
        sessionStorage.setItem(PORTAL_PREF_STORAGE_KEY, serialized);
        localStorage.setItem(PORTAL_PREF_STORAGE_KEY, serialized);
      } else {
        sessionStorage.removeItem(PORTAL_PREF_STORAGE_KEY);
        localStorage.removeItem(PORTAL_PREF_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const onNewOrderRef = useRef(options?.onNewOrder);
  const onOrderPingedRef = useRef(options?.onOrderPinged);
  onNewOrderRef.current = options?.onNewOrder;
  onOrderPingedRef.current = options?.onOrderPinged;

  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const knownPingCountsRef = useRef<Map<string, number>>(new Map());
  const seededCloudRef = useRef(false);
  const purgedRestaurantIdsRef = useRef<Set<string>>(new Set());

  // Combine cloud restaurants + resolved dishMedia photos + admin-only private settings + expenses
  // Automatically hides any soft-deleted restaurant whose 3-day recovery window has expired.
  const restaurants = useMemo<Restaurant[]>(() => {
    const base =
      cloudRestaurants !== null && (cloudRestaurants.length > 0 || seededCloudRef.current)
        ? cloudRestaurants
        : initialSeed.restaurants;
    const nowMs = Date.now();
    return base
      .filter((r) => !isRestaurantDeleteExpired(r, nowMs))
      .map((r) => {
      const priv = privateSettingsByRestro[r.id];
      const mediaMap = dishMediaByRestro[r.id];
      const resolvedMenu = r.menu.map((item) => {
        if (item.image && item.image.startsWith('dishMedia:')) {
          const mediaId = item.image.slice('dishMedia:'.length);
          const resolvedDataUrl = mediaMap?.[mediaId];
          return {
            ...item,
            image: resolvedDataUrl || '/assets/dishes/special.jpg',
          };
        }
        return item;
      });
      return {
        ...r,
        menu: resolvedMenu,
        restaurantEmail: priv?.restaurantEmail ?? r.restaurantEmail,
        adminEmail: priv?.adminEmail ?? r.adminEmail,
        expenses: expensesByRestaurant[r.id] ?? r.expenses ?? [],
      };
    });
  }, [
    cloudRestaurants,
    dishMediaByRestro,
    privateSettingsByRestro,
    expensesByRestaurant,
    initialSeed.restaurants,
  ]);

  const restaurantsRef = useRef(restaurants);
  restaurantsRef.current = restaurants;

  // Combine live orders with isolated admin-only customer phone numbers
  const orders = useMemo<Order[]>(() => {
    return rawOrders
      .map((ord) => {
        const realPhone = orderContactsMap[ord.id];
        return realPhone ? { ...ord, customerPhone: realPhone } : ord;
      })
      .sort((a, b) => b.tokenNumber - a.tokenNumber);
  }, [rawOrders, orderContactsMap]);

  const ordersRef = useRef(orders);
  ordersRef.current = orders;

  const resolveAdminSessionForUser = useCallback(
    async (
      user: User,
      requestedRole?: AuthRole,
      requestedRestaurantId?: string
    ): Promise<AuthSession | null> => {
      if (!user.emailVerified) {
        try {
          await user.reload();
        } catch {
          // Ignore reload failure
        }
      }
      if (!user.emailVerified) {
        return null;
      }

      const email = normalizeEmail(user.email ?? '');
      const isOwner = isBootstrappedSuperAdmin(email);

      let assignedRole: AuthRole | null = isOwner ? 'super_admin' : null;
      let assignedRestaurantId: string | undefined = undefined;
      let displayName = user.displayName || user.email || 'Admin';

      if (!isOwner) {
        // Ensure Firestore receives a fresh JWT with email_verified: true
        const readGrant = async () => getDoc(doc(db, 'adminEmails', email));
        const readAdminDoc = async () => getDoc(doc(db, 'admins', user.uid));

        // 1. Check email-keyed admin grant set by Super Admin (/adminEmails/{email})
        if (isValidEmail(email)) {
          try {
            let grantSnap;
            try {
              grantSnap = await readGrant();
            } catch {
              // Retry once after forcing a fresh ID token (fixes post-verification stale JWT)
              await user.getIdToken(true);
              grantSnap = await readGrant();
            }
            if (grantSnap.exists()) {
              const data = grantSnap.data() as {
                role?: AuthRole;
                restaurantId?: string;
                displayName?: string;
              };
              if (data.role === 'super_admin' || data.role === 'restro_admin') {
                assignedRole = data.role;
                assignedRestaurantId = data.restaurantId;
                if (data.displayName) displayName = data.displayName;
              }
            }
          } catch (err) {
            console.warn('Could not read email admin grant:', err);
          }
        }

        // 2. Fallback to UID-keyed admin registry (/admins/{uid})
        if (!assignedRole) {
          try {
            let adminSnap;
            try {
              adminSnap = await readAdminDoc();
            } catch {
              await user.getIdToken(true);
              adminSnap = await readAdminDoc();
            }
            if (adminSnap.exists()) {
              const data = adminSnap.data() as {
                role?: AuthRole;
                restaurantId?: string;
                displayName?: string;
              };
              if (data.role === 'super_admin' || data.role === 'restro_admin') {
                assignedRole = data.role;
                assignedRestaurantId = data.restaurantId;
                if (data.displayName) displayName = data.displayName;
              }
            }
          } catch (err) {
            console.warn('Could not read admin profile:', err);
          }
        }

        // 3. Fallback to restaurant private settings (adminEmail / restaurantEmail)
        if (!assignedRole && isValidEmail(email)) {
          const candidateIds = requestedRestaurantId
            ? [
                requestedRestaurantId,
                ...restaurantsRef.current
                  .map((r) => r.id)
                  .filter((id) => id !== requestedRestaurantId),
              ]
            : restaurantsRef.current.map((r) => r.id);

          for (const candidateId of candidateIds) {
            try {
              const privSnap = await getDoc(
                doc(db, 'restaurants', candidateId, 'private', 'settings')
              );
              if (privSnap.exists()) {
                const data = privSnap.data() as {
                  adminEmail?: string;
                  restaurantEmail?: string;
                };
                const matchesPriv =
                  normalizeEmail(data.adminEmail) === email ||
                  normalizeEmail(data.restaurantEmail) === email;
                if (matchesPriv) {
                  assignedRole = 'restro_admin';
                  assignedRestaurantId = candidateId;
                  break;
                }
              }
            } catch {
              // Private settings not accessible for this candidate outlet
            }
          }
        }
      }

      if (!assignedRole) return null;

      // Bootstrapped owner / super_admin can intentionally open a single-restaurant session
      // when signing in via the Restaurant Admin modal, or full Super Admin via /super-admin-login
      if (requestedRole === 'super_admin' && assignedRole !== 'super_admin') {
        return null;
      }

      const effectiveRole: AuthRole =
        requestedRole === 'restro_admin' ? 'restro_admin' : assignedRole;

      const targetRestroId =
        effectiveRole === 'restro_admin'
          ? assignedRestaurantId ??
            requestedRestaurantId ??
            restaurantsRef.current[0]?.id ??
            'swad-41'
          : undefined;

      const targetRestro = targetRestroId
        ? restaurantsRef.current.find((r) => r.id === targetRestroId)
        : undefined;

      return {
        token: user.uid,
        uid: user.uid,
        email: user.email ?? undefined,
        role: effectiveRole,
        restaurantId: targetRestroId,
        displayName:
          effectiveRole === 'super_admin'
            ? `${displayName} (Super Admin)`
            : `${targetRestro?.name ?? 'Restaurant'} Admin`,
      };
    },
    []
  );

  // 1. Track Firebase Auth state & auto-complete Email OTP sign-in links on return
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setAuthSession(null);
        setOrderContactsMap({});
        setExpensesByRestaurant({});
        setPrivateSettingsByRestro({});
        setAdminEmailGrants([]);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        try {
          await user.reload();
          if (user.emailVerified) {
            await user.getIdToken(true);
          }
        } catch {
          // Ignore reload failure
        }
      }

      const pref = preferredPortalRef.current;
      const session = await resolveAdminSessionForUser(user, pref?.role, pref?.restaurantId);
      setAuthSession(session);
      setAuthReady(true);
    });
    return unsub;
  }, [resolveAdminSessionForUser]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentHref = window.location.href;
    if (!isSignInWithEmailLink(auth, currentHref)) return;

    const params = new URLSearchParams(window.location.search);
    const pathname = window.location.pathname.replace(/\/+$/, '');
    const portalParam = params.get('portal');
    const restaurantParam = params.get('restaurant') ?? undefined;
    const slugLoginMatch =
      pathname.match(/^\/restaurant\/([a-zA-Z0-9][a-zA-Z0-9_-]{1,39})\/login$/i) ??
      pathname.match(/^\/([a-zA-Z0-9][a-zA-Z0-9_-]{1,39})\/login$/i);
    let saved: { email?: string; role?: AuthRole; restaurantId?: string } = {};
    try {
      const raw = localStorage.getItem(EMAIL_OTP_STORAGE_KEY);
      if (raw) saved = JSON.parse(raw) as typeof saved;
    } catch {
      // Ignore storage errors
    }

    const role: AuthRole =
      pathname === '/super-admin-login' || portalParam === 'super-admin'
        ? 'super_admin'
        : slugLoginMatch || portalParam === 'restro-admin'
          ? 'restro_admin'
          : saved.role ?? 'restro_admin';
    const matchedFromSlug = slugLoginMatch
      ? restaurantsRef.current.find(
          (r) =>
            r.username?.toLowerCase() === slugLoginMatch[1].toLowerCase() ||
            r.id.toLowerCase() === slugLoginMatch[1].toLowerCase()
        )?.id
      : undefined;
    const restaurantId = restaurantParam || matchedFromSlug || saved.restaurantId;

    if (saved.email && isValidEmail(normalizeEmail(saved.email))) {
      const savedEmail = normalizeEmail(saved.email);
      setPortalPreference({ role, restaurantId });
      signInWithEmailLink(auth, savedEmail, currentHref)
        .then(async (cred) => {
          localStorage.removeItem(EMAIL_OTP_STORAGE_KEY);
          try {
            await cred.user.getIdToken(true);
          } catch {
            // Ignore token refresh errors
          }
          const session = await resolveAdminSessionForUser(cred.user, role, restaurantId);
          if (session) {
            setAuthSession(session);
            authSessionRef.current = session;
          } else {
            await signOut(auth);
          }
          const cleanUrl = new URL(window.location.href);
          ['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl', 'emailOtp'].forEach((k) =>
            cleanUrl.searchParams.delete(k)
          );
          window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search);
        })
        .catch(() => {
          setPendingEmailLinkInfo({
            href: currentHref,
            suggestedEmail: savedEmail,
            role,
            restaurantId,
          });
        });
    } else {
      setPendingEmailLinkInfo({
        href: currentHref,
        role,
        restaurantId,
      });
    }
  }, [resolveAdminSessionForUser, setPortalPreference]);

  // 2. Live Firestore subscription for restaurants & menus (Super Admin sees active & paused)
  const isSuperAdminActive = authSession?.role === 'super_admin';
  useEffect(() => {
    const path = 'restaurants';
    const q = isSuperAdminActive
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('isActive', '==', true), limit(30));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const docs: Restaurant[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id || docSnap.id),
            name: String(d.name || 'Restaurant'),
            subtitle: String(d.subtitle || ''),
            venueMode: d.venueMode === 'street_counter' ? 'street_counter' : 'hybrid',
            dietaryType: normalizeDietaryType(d.dietaryType),
            currencySymbol: String(d.currencySymbol || '₹'),
            taxRate: Number(d.taxRate) || 0,
            estimatedPrepMinutes: Number(d.estimatedPrepMinutes) || 10,
            address: String(d.address || ''),
            phoneNumbers: Array.isArray(d.phoneNumbers) ? d.phoneNumbers.map(String) : [],
            ownerName: String(d.ownerName || 'Outlet Owner'),
            ownerPhone: String(d.ownerPhone || '—'),
            headOfChefName: typeof d.headOfChefName === 'string' ? d.headOfChefName : undefined,
            chefName: String(d.chefName || 'Head Chef'),
            chefSpecialty: String(d.chefSpecialty || ''),
            kitchenHygieneNote: String(d.kitchenHygieneNote || ''),
            username: typeof d.username === 'string' && d.username ? d.username : undefined,
            customUrl:
              typeof d.customUrl === 'string' && d.customUrl
                ? sanitizeHttpUrl(d.customUrl) || undefined
                : undefined,
            upiId: typeof d.upiId === 'string' && d.upiId.trim() ? d.upiId.trim() : undefined,
            upiPayeeName:
              typeof d.upiPayeeName === 'string' && d.upiPayeeName.trim()
                ? d.upiPayeeName.trim()
                : undefined,
            isActive: d.isActive !== false,
            acceptingOrders: d.acceptingOrders !== false,
            deletedAt: typeof d.deletedAt === 'string' && d.deletedAt.trim() ? d.deletedAt.trim() : undefined,
            createdAt: toIsoString(d.createdAt),
            customCategories: sanitizeCustomCategories(d.customCategories),
            menu: Array.isArray(d.menu) ? (d.menu as MenuItem[]) : [],
            expenses: [],
          };
        });
        if (isSuperAdminActive) {
          snapshot.docs.forEach((docSnap) => {
            const rawUrl = docSnap.data()?.customUrl;
            if (typeof rawUrl === 'string' && rawUrl.trim()) {
              const normalized = sanitizeHttpUrl(rawUrl);
              if (normalized && normalized !== rawUrl.trim().replace(/\/+$/, '')) {
                void updateDoc(doc(db, 'restaurants', docSnap.id), {
                  customUrl: normalized.slice(0, 240),
                }).catch(() => {});
              }
            }
          });
        }
        setCloudRestaurants((prev) => {
          // Preserve a restro_admin's own paused restaurant doc if merged via direct listener
          const assignedId =
            authSessionRef.current?.role === 'restro_admin'
              ? authSessionRef.current.restaurantId
              : undefined;
          if (assignedId && !docs.some((d) => d.id === assignedId)) {
            const preserved = prev?.find((p) => p.id === assignedId);
            if (preserved) return [...docs, preserved];
          }
          return docs;
        });
        setIsConnected(true);
        setIsLoading(false);
      },
      (error) => {
        setIsConnected(false);
        setIsLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [isSuperAdminActive]);

  // 2a. Directly subscribe to a Restaurant Admin's assigned outlet so even paused outlets load properly
  const assignedRestroIdForDirectSub =
    authSession?.role === 'restro_admin' ? authSession.restaurantId : undefined;
  useEffect(() => {
    if (!assignedRestroIdForDirectSub) return;
    const ref = doc(db, 'restaurants', assignedRestroIdForDirectSub);
    const unsub = onSnapshot(
      ref,
      (docSnap) => {
        if (!docSnap.exists()) return;
        const d = docSnap.data();
        const mapped: Restaurant = {
          id: String(d.id || docSnap.id),
          name: String(d.name || 'Restaurant'),
          subtitle: String(d.subtitle || ''),
          venueMode: d.venueMode === 'street_counter' ? 'street_counter' : 'hybrid',
          dietaryType: normalizeDietaryType(d.dietaryType),
          currencySymbol: String(d.currencySymbol || '₹'),
          taxRate: Number(d.taxRate) || 0,
          estimatedPrepMinutes: Number(d.estimatedPrepMinutes) || 10,
          address: String(d.address || ''),
          phoneNumbers: Array.isArray(d.phoneNumbers) ? d.phoneNumbers.map(String) : [],
          ownerName: String(d.ownerName || 'Outlet Owner'),
          ownerPhone: String(d.ownerPhone || '—'),
          headOfChefName: typeof d.headOfChefName === 'string' ? d.headOfChefName : undefined,
          chefName: String(d.chefName || 'Head Chef'),
          chefSpecialty: String(d.chefSpecialty || ''),
          kitchenHygieneNote: String(d.kitchenHygieneNote || ''),
          username: typeof d.username === 'string' && d.username ? d.username : undefined,
          customUrl:
            typeof d.customUrl === 'string' && d.customUrl
              ? sanitizeHttpUrl(d.customUrl) || undefined
              : undefined,
          upiId: typeof d.upiId === 'string' && d.upiId.trim() ? d.upiId.trim() : undefined,
          upiPayeeName:
            typeof d.upiPayeeName === 'string' && d.upiPayeeName.trim()
              ? d.upiPayeeName.trim()
              : undefined,
          isActive: d.isActive !== false,
          acceptingOrders: d.acceptingOrders !== false,
          deletedAt: typeof d.deletedAt === 'string' && d.deletedAt.trim() ? d.deletedAt.trim() : undefined,
          createdAt: toIsoString(d.createdAt),
          customCategories: sanitizeCustomCategories(d.customCategories),
          menu: Array.isArray(d.menu) ? (d.menu as MenuItem[]) : [],
          expenses: [],
        };
        setCloudRestaurants((prev) => {
          const list = prev ?? [];
          const exists = list.some((r) => r.id === mapped.id);
          return exists ? list.map((r) => (r.id === mapped.id ? mapped : r)) : [...list, mapped];
        });
      },
      () => {
        // Ignore if doc is not seeded yet
      }
    );
    return unsub;
  }, [assignedRestroIdForDirectSub]);

  // 2b. Load uploaded dish photos (/restaurants/{id}/dishMedia) once per restaurant that references dishMedia:
  const mediaNeededKey = useMemo(() => {
    const source = cloudRestaurants ?? [];
    return source
      .filter((r) => r.menu.some((m) => m.image && m.image.startsWith('dishMedia:')))
      .map((r) => `${r.id}:${r.menu.filter((m) => m.image?.startsWith('dishMedia:')).length}`)
      .join('|');
  }, [cloudRestaurants]);

  useEffect(() => {
    const source = cloudRestaurants ?? [];
    const restrosWithMedia = source.filter((r) =>
      r.menu.some((m) => m.image && m.image.startsWith('dishMedia:'))
    );
    if (restrosWithMedia.length === 0) return;

    let cancelled = false;
    const loadMissing = async () => {
      for (const restro of restrosWithMedia) {
        const neededIds = restro.menu
          .filter((m) => m.image?.startsWith('dishMedia:'))
          .map((m) => m.image.slice('dishMedia:'.length));
        const existingMap = dishMediaByRestro[restro.id] ?? {};
        const missingSome = neededIds.some((id) => !existingMap[id]);
        if (!missingSome && loadedDishMediaRestrosRef.current.has(restro.id)) {
          continue;
        }
        try {
          const snap = await getDocs(
            query(
              collection(db, 'restaurants', restro.id, 'dishMedia'),
              where('restaurantId', '==', restro.id),
              limit(120)
            )
          );
          if (cancelled) return;
          const nextMap: Record<string, string> = {};
          snap.docs.forEach((docSnap) => {
            const d = docSnap.data();
            if (typeof d.dataUrl === 'string' && d.dataUrl.startsWith('data:image/')) {
              nextMap[docSnap.id] = d.dataUrl;
            }
          });
          loadedDishMediaRestrosRef.current.add(restro.id);
          setDishMediaByRestro((prev) => ({
            ...prev,
            [restro.id]: { ...(prev[restro.id] ?? {}), ...nextMap },
          }));
        } catch (err) {
          console.warn('Could not load dish media for', restro.id, err);
        }
      }
    };
    void loadMissing();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaNeededKey]);

  // 3. One-time cloud seeding of initial outlets when bootstrapped owner signs in and /restaurants is empty
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !authSession ||
      seededCloudRef.current ||
      cloudRestaurants === null ||
      cloudRestaurants.length > 0
    ) {
      return;
    }

    const isOwner =
      firebaseUser.emailVerified && isBootstrappedSuperAdmin(firebaseUser.email);
    if (!isOwner && authSession.role !== 'super_admin') return;

    seededCloudRef.current = true;
    const seedOnce = async () => {
      for (const restro of initialSeed.restaurants) {
        const ref = doc(db, 'restaurants', restro.id);
        try {
          const existing = await getDoc(ref);
          if (!existing.exists()) {
            await setDoc(ref, buildRestaurantFirestorePayload(restro, true));
          }
        } catch (err) {
          console.warn('Auto-seed skipped for restaurant:', restro.id, err);
        }
      }
    };
    void seedOnce();
  }, [authReady, firebaseUser, authSession, cloudRestaurants, initialSeed.restaurants]);

  // 3b. Automatically & permanently purge any soft-deleted restaurant whose 3-day grace window has elapsed
  useEffect(() => {
    if (!authReady || authSession?.role !== 'super_admin' || !cloudRestaurants) {
      return;
    }
    const nowMs = Date.now();
    const expired = cloudRestaurants.filter(
      (r) => isRestaurantDeleteExpired(r, nowMs) && !purgedRestaurantIdsRef.current.has(r.id)
    );
    if (expired.length === 0) return;

    const purgeExpired = async () => {
      for (const restro of expired) {
        purgedRestaurantIdsRef.current.add(restro.id);
        try {
          // Clean up subcollections & private settings before deleting the restaurant document
          try {
            await deleteDoc(doc(db, 'restaurants', restro.id, 'private', 'settings'));
          } catch {
            // Private settings doc may not exist
          }
          try {
            const expSnap = await getDocs(
              query(
                collection(db, 'restaurants', restro.id, 'expenses'),
                where('restaurantId', '==', restro.id),
                limit(100)
              )
            );
            for (const expDoc of expSnap.docs) {
              await deleteDoc(expDoc.ref);
            }
          } catch {
            // Ignore expense cleanup failures
          }
          try {
            const mediaSnap = await getDocs(
              query(
                collection(db, 'restaurants', restro.id, 'dishMedia'),
                where('restaurantId', '==', restro.id),
                limit(120)
              )
            );
            for (const mediaDoc of mediaSnap.docs) {
              await deleteDoc(mediaDoc.ref);
            }
          } catch {
            // Ignore dishMedia cleanup failures
          }
          await deleteDoc(doc(db, 'restaurants', restro.id));
        } catch (err) {
          console.warn('Could not auto-purge expired restaurant:', restro.id, err);
        }
      }
    };
    void purgeExpired();
  }, [authReady, authSession?.role, cloudRestaurants]);

  // 4. Live Firestore subscription for ALL real-time orders (PII-free queue, synced across ALL devices & Vercel!)
  useEffect(() => {
    const path = 'orders';
    const q = query(
      collection(db, path),
      where('status', 'in', ['placed', 'preparing', 'ready', 'completed', 'cancelled']),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const nextOrders: Order[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id || docSnap.id),
            restaurantId: String(d.restaurantId || 'swad-41'),
            restaurantName: String(d.restaurantName || 'Swad 41'),
            tokenNumber: Number(d.tokenNumber) || 100,
            status: (d.status as OrderStatus) || 'placed',
            fulfillmentType: (d.fulfillmentType as FulfillmentType) || 'street_queue',
            tableNumber: typeof d.tableNumber === 'string' ? d.tableNumber : undefined,
            customerName: String(d.customerName || 'Guest'),
            customerPhone: String(d.customerPhoneMasked || '••••'),
            phoneHash: typeof d.phoneHash === 'string' ? d.phoneHash : undefined,
            paymentMethod: (d.paymentMethod as PaymentMethod) || 'upi',
            paymentStatus:
              d.paymentStatus === 'pay_at_counter'
                ? 'pay_at_counter'
                : d.paymentStatus === 'pending_verification'
                  ? 'pending_verification'
                  : 'paid',
            upiRefLast4:
              typeof d.upiRefLast4 === 'string' && d.upiRefLast4.trim()
                ? d.upiRefLast4.trim()
                : undefined,
            paymentVerifiedAt:
              typeof d.paymentVerifiedAt === 'string' && d.paymentVerifiedAt.trim()
                ? d.paymentVerifiedAt.trim()
                : undefined,
            items: Array.isArray(d.items) ? (d.items as CartItem[]) : [],
            estimatedMinutes: Number(d.estimatedMinutes) || 10,
            subtotal: Number(d.subtotal) || 0,
            tax: Number(d.tax) || 0,
            total: Number(d.total) || 0,
            estimatedCost: Number(d.estimatedCost) || 0,
            createdAt: toIsoString(d.createdAt),
            preparingAt: typeof d.preparingAt === 'string' ? d.preparingAt : undefined,
            readyAt: typeof d.readyAt === 'string' ? d.readyAt : undefined,
            completedAt: typeof d.completedAt === 'string' ? d.completedAt : undefined,
            cancelledAt: typeof d.cancelledAt === 'string' ? d.cancelledAt : undefined,
            pings: Array.isArray(d.pings) ? (d.pings as CustomerPing[]) : [],
          };
        });

        // Fire real-time sound/toast callbacks for newly created orders & newly sent pings
        if (knownOrderIdsRef.current !== null) {
          for (const ord of nextOrders) {
            if (!knownOrderIdsRef.current.has(ord.id)) {
              onNewOrderRef.current?.(ord);
            }
            const prevPingCount = knownPingCountsRef.current.get(ord.id) ?? 0;
            if (ord.pings.length > prevPingCount && ord.pings[0]) {
              onOrderPingedRef.current?.({
                orderId: ord.id,
                ping: ord.pings[0],
                order: ord,
              });
            }
          }
        }

        knownOrderIdsRef.current = new Set(nextOrders.map((o) => o.id));
        const nextPingMap = new Map<string, number>();
        nextOrders.forEach((o) => nextPingMap.set(o.id, o.pings.length));
        knownPingCountsRef.current = nextPingMap;

        setRawOrders(nextOrders);
        setIsConnected(true);
        setIsLoading(false);
      },
      (error) => {
        setIsConnected(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, []);

  // 5. Admin-only isolated PII listener (/orderContacts) so signed-in admins get real customer phone numbers
  const adminUid = firebaseUser?.uid ?? null;
  const adminRole = authSession?.role ?? null;
  const adminRestaurantId = authSession?.restaurantId ?? null;

  useEffect(() => {
    if (!authReady || !adminUid || !adminRole) {
      setOrderContactsMap({});
      return;
    }

    const path = 'orderContacts';
    const q =
      adminRole === 'restro_admin' && adminRestaurantId
        ? query(
            collection(db, path),
            where('restaurantId', '==', adminRestaurantId),
            limit(250)
          )
        : query(collection(db, path), limit(250));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const nextMap: Record<string, string> = {};
        snapshot.docs.forEach((docSnap) => {
          const d = docSnap.data();
          if (typeof d.customerPhone === 'string') {
            nextMap[docSnap.id] = d.customerPhone;
          }
        });
        setOrderContactsMap(nextMap);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, adminUid, adminRole, adminRestaurantId]);

  // 6. Admin-only daily expenses listener (/restaurants/{id}/expenses)
  const restaurantIdsKey = useMemo(
    () => restaurants.map((r) => r.id).join(','),
    [restaurants]
  );

  useEffect(() => {
    if (!authReady || !adminUid || !adminRole) {
      setExpensesByRestaurant({});
      return;
    }

    const targetIds =
      adminRole === 'restro_admin' && adminRestaurantId
        ? [adminRestaurantId]
        : restaurantIdsKey.split(',').filter(Boolean);

    const unsubs = targetIds.map((restroId) => {
      const path = `restaurants/${restroId}/expenses`;
      const q = query(
        collection(db, 'restaurants', restroId, 'expenses'),
        where('restaurantId', '==', restroId),
        limit(100)
      );
      return onSnapshot(
        q,
        (snapshot) => {
          const list: DailyExpense[] = snapshot.docs
            .map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                restaurantId: String(d.restaurantId || restroId),
                category: (d.category as ExpenseCategory) || 'Raw Ingredients',
                description: String(d.description || ''),
                amount: Number(d.amount) || 0,
                createdAt: toIsoString(d.createdAt),
              };
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setExpensesByRestaurant((prev) => ({ ...prev, [restroId]: list }));
        },
        (error) => {
          console.warn('Expenses listener warning for', path, error);
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, adminUid, adminRole, adminRestaurantId, restaurantIdsKey]);

  // 7. Admin-only isolated restaurant email settings (/restaurants/{id}/private/settings)
  useEffect(() => {
    if (!authReady || !adminUid || !adminRole) {
      setPrivateSettingsByRestro({});
      return;
    }

    const targetIds =
      adminRole === 'restro_admin' && adminRestaurantId
        ? [adminRestaurantId]
        : restaurantIdsKey.split(',').filter(Boolean);

    const unsubs = targetIds.map((restroId) => {
      const ref = doc(db, 'restaurants', restroId, 'private', 'settings');
      return onSnapshot(
        ref,
        (docSnap) => {
          if (docSnap.exists()) {
            const d = docSnap.data();
            setPrivateSettingsByRestro((prev) => ({
              ...prev,
              [restroId]: {
                restaurantEmail:
                  typeof d.restaurantEmail === 'string' && d.restaurantEmail
                    ? d.restaurantEmail
                    : undefined,
                adminEmail:
                  typeof d.adminEmail === 'string' && d.adminEmail ? d.adminEmail : undefined,
              },
            }));
          }
        },
        () => {
          // Ignore if parent restaurant is not persisted yet
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, adminUid, adminRole, adminRestaurantId, restaurantIdsKey]);

  // 8. Admin email grants listener (/adminEmails) — Super Admin sees all; Restro Admin sees own restaurant's team
  useEffect(() => {
    if (!authReady || !adminUid || !adminRole) {
      setAdminEmailGrants([]);
      return;
    }
    const q =
      adminRole === 'super_admin'
        ? query(collection(db, 'adminEmails'), limit(150))
        : adminRestaurantId
          ? query(
              collection(db, 'adminEmails'),
              where('restaurantId', '==', adminRestaurantId),
              where('role', '==', 'restro_admin'),
              limit(50)
            )
          : null;
    if (!q) {
      setAdminEmailGrants([]);
      return;
    }
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const grants: AdminEmailGrant[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            email: String(d.email || docSnap.id),
            role: d.role === 'super_admin' ? 'super_admin' : 'restro_admin',
            restaurantId: typeof d.restaurantId === 'string' ? d.restaurantId : undefined,
            displayName: String(d.displayName || d.email || docSnap.id),
            staffTitle: typeof d.staffTitle === 'string' ? (d.staffTitle as StaffTitle) : undefined,
            createdAt: toIsoString(d.createdAt),
            updatedAt: toIsoString(d.updatedAt),
          };
        });
        setAdminEmailGrants(grants);
      },
      (error) => {
        console.warn('Admin team listener warning:', error);
      }
    );
    return unsub;
  }, [authReady, adminUid, adminRole, adminRestaurantId]);

  // Helper: ensure a seeded restaurant exists in Firestore before updating it (always reads fresh doc)
  const ensureRestaurantPersisted = useCallback(async (restaurantId: string): Promise<Restaurant> => {
    const ref = doc(db, 'restaurants', restaurantId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        id: String(d.id || snap.id),
        name: String(d.name || 'Restaurant'),
        subtitle: String(d.subtitle || ''),
        venueMode: d.venueMode === 'street_counter' ? 'street_counter' : 'hybrid',
        dietaryType: normalizeDietaryType(d.dietaryType),
        currencySymbol: String(d.currencySymbol || '₹'),
        taxRate: Number(d.taxRate) || 0,
        estimatedPrepMinutes: Number(d.estimatedPrepMinutes) || 10,
        address: String(d.address || ''),
        phoneNumbers: Array.isArray(d.phoneNumbers) ? d.phoneNumbers.map(String) : [],
        ownerName: String(d.ownerName || 'Outlet Owner'),
        ownerPhone: String(d.ownerPhone || '—'),
        headOfChefName: typeof d.headOfChefName === 'string' ? d.headOfChefName : undefined,
        chefName: String(d.chefName || 'Head Chef'),
        chefSpecialty: String(d.chefSpecialty || ''),
        kitchenHygieneNote: String(d.kitchenHygieneNote || ''),
        username: typeof d.username === 'string' && d.username ? d.username : undefined,
        customUrl:
          typeof d.customUrl === 'string' && d.customUrl
            ? sanitizeHttpUrl(d.customUrl) || undefined
            : undefined,
        upiId: typeof d.upiId === 'string' && d.upiId.trim() ? d.upiId.trim() : undefined,
        upiPayeeName:
          typeof d.upiPayeeName === 'string' && d.upiPayeeName.trim()
            ? d.upiPayeeName.trim()
            : undefined,
        isActive: d.isActive !== false,
        acceptingOrders: d.acceptingOrders !== false,
        deletedAt: typeof d.deletedAt === 'string' && d.deletedAt.trim() ? d.deletedAt.trim() : undefined,
        createdAt: toIsoString(d.createdAt),
        customCategories: sanitizeCustomCategories(d.customCategories),
        menu: Array.isArray(d.menu) ? (d.menu as MenuItem[]) : [],
        expenses: [],
      };
    }
    const localTarget =
      cloudRestaurantsRef.current?.find((r) => r.id === restaurantId) ??
      initialSeed.restaurants.find((r) => r.id === restaurantId);
    if (!localTarget) {
      throw new Error('Restaurant not found.');
    }
    await withFreshTokenRetry(() =>
      setDoc(ref, buildRestaurantFirestorePayload(localTarget, true))
    );
    return localTarget;
  }, [initialSeed.restaurants]);

  const applyLocalRestaurantPatch = useCallback(
    (restaurantId: string, updater: (prev: Restaurant) => Restaurant) => {
      setCloudRestaurants((prev) => {
        if (!prev || prev.length === 0) return prev;
        return prev.map((r) => (r.id === restaurantId ? updater(r) : r));
      });
    },
    []
  );

  // Helper: upsert/revoke an email admin grant in /adminEmails/{email}
  const syncRestaurantAdminGrant = useCallback(
    async (params: {
      restaurantId: string;
      restaurantName: string;
      newAdminEmail?: string;
      previousAdminEmail?: string;
    }) => {
      const nextEmail = normalizeEmail(params.newAdminEmail);
      const prevEmail = normalizeEmail(params.previousAdminEmail);

      if (nextEmail && isValidEmail(nextEmail) && !isBootstrappedSuperAdmin(nextEmail)) {
        const grantRef = doc(db, 'adminEmails', nextEmail);
        const existingGrant = await getDoc(grantRef);
        if (existingGrant.exists()) {
          const currentRole = existingGrant.data().role as AuthRole | undefined;
          // Preserve super_admin role if already granted super_admin
          if (currentRole !== 'super_admin') {
            await updateDoc(grantRef, {
              role: 'restro_admin',
              restaurantId: params.restaurantId,
              displayName: `${params.restaurantName.slice(0, 80)} Admin`,
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          await setDoc(grantRef, {
            email: nextEmail,
            role: 'restro_admin',
            restaurantId: params.restaurantId,
            displayName: `${params.restaurantName.slice(0, 80)} Admin`,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (
        prevEmail &&
        prevEmail !== nextEmail &&
        isValidEmail(prevEmail) &&
        !isBootstrappedSuperAdmin(prevEmail)
      ) {
        const prevRef = doc(db, 'adminEmails', prevEmail);
        const prevSnap = await getDoc(prevRef);
        if (
          prevSnap.exists() &&
          prevSnap.data().role === 'restro_admin' &&
          prevSnap.data().restaurantId === params.restaurantId
        ) {
          await deleteDoc(prevRef);
        }
      }
    },
    []
  );

  // ── Auth Actions: Email + Password, Email OTP / Sign-In Link, & Google ──
  const buildAuthContinueUrl = (
    role: AuthRole,
    restaurantId?: string,
    originOverride?: string
  ): string => {
    const baseOrigin =
      originOverride ||
      (typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : LIVE_APP_URL);
    if (role === 'super_admin') {
      return `${baseOrigin}/super-admin-login`;
    }
    const targetRestro = restaurantId
      ? restaurantsRef.current.find((r) => r.id === restaurantId)
      : undefined;
    const slug = targetRestro?.username || restaurantId;
    if (slug) {
      return `${baseOrigin}/${encodeURIComponent(slug)}/login`;
    }
    const url = new URL(baseOrigin);
    url.searchParams.set('portal', 'restro-admin');
    return url.toString();
  };

  const isUnauthorizedContinueUriError = (err: unknown): boolean => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    const msg = err instanceof Error ? err.message : String(err ?? '');
    return (
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/invalid-continue-uri' ||
      msg.includes('auth/unauthorized-continue-uri') ||
      msg.includes('auth/invalid-continue-uri')
    );
  };

  const sendVerificationEmailSafely = async (
    user: User,
    role: AuthRole,
    restaurantId?: string
  ): Promise<void> => {
    const primaryUrl = buildAuthContinueUrl(role, restaurantId);
    try {
      await sendEmailVerification(user, { url: primaryUrl });
      return;
    } catch (err) {
      if (!isUnauthorizedContinueUriError(err)) throw err;
    }

    const liveUrl = buildAuthContinueUrl(role, restaurantId, LIVE_APP_URL);
    if (liveUrl !== primaryUrl) {
      try {
        await sendEmailVerification(user, { url: liveUrl });
        return;
      } catch (err) {
        if (!isUnauthorizedContinueUriError(err)) throw err;
      }
    }

    // Final guaranteed fallback using Firebase's always-authorized authDomain
    await sendEmailVerification(user);
  };

  const signInWithEmailPassword = useCallback(
    async (input: {
      email: string;
      password: string;
      role: AuthRole;
      restaurantId?: string;
      isRegister?: boolean;
    }): Promise<EmailPasswordAuthResult> => {
      const email = normalizeEmail(input.email);
      if (!isValidEmail(email)) {
        throw new Error('Please enter a valid email address.');
      }
      if (input.password.length < 6) {
        throw new Error('Password must be at least 6 characters long.');
      }

      setPortalPreference({ role: input.role, restaurantId: input.restaurantId });

      if (input.isRegister) {
        const cred = await createUserWithEmailAndPassword(auth, email, input.password);
        await sendVerificationEmailSafely(cred.user, input.role, input.restaurantId);
        return { status: 'verification_sent', email };
      }

      const cred = await signInWithEmailAndPassword(auth, email, input.password);
      try {
        await cred.user.reload();
        if (cred.user.emailVerified) {
          await cred.user.getIdToken(true);
        }
      } catch {
        // Ignore reload/token refresh failure
      }
      if (!cred.user.emailVerified) {
        try {
          await sendVerificationEmailSafely(cred.user, input.role, input.restaurantId);
        } catch {
          // Avoid rate-limit failure blocking UI notice
        }
        return { status: 'needs_verification', email };
      }

      const session = await resolveAdminSessionForUser(cred.user, input.role, input.restaurantId);
      if (!session) {
        await signOut(auth);
        throw new Error(
          `The email ${email} is not registered for ${
            input.role === 'super_admin' ? 'Super Admin' : 'Restaurant Admin'
          } access. Ask the Super Admin to add this email address in the Super Admin panel.`
        );
      }
      setAuthSession(session);
      authSessionRef.current = session;
      return { status: 'authenticated', session };
    },
    [resolveAdminSessionForUser, setPortalPreference]
  );

  const verifyCurrentEmailAndContinue = useCallback(
    async (input: { role: AuthRole; restaurantId?: string }): Promise<AuthSession> => {
      const current = auth.currentUser;
      if (!current) {
        throw new Error('Please sign in again with your email and password.');
      }
      await current.reload();
      await current.getIdToken(true);
      if (!current.emailVerified) {
        throw new Error(
          'Your email is not verified yet. Open the verification email in your inbox, click the link, then tap Continue.'
        );
      }

      setPortalPreference({ role: input.role, restaurantId: input.restaurantId });
      const session = await resolveAdminSessionForUser(current, input.role, input.restaurantId);
      if (!session) {
        const badEmail = current.email || 'this email';
        await signOut(auth);
        throw new Error(
          `${badEmail} is verified, but not registered for ${
            input.role === 'super_admin' ? 'Super Admin' : 'Restaurant Admin'
          } access. Ask the Super Admin to assign it in the Super Admin panel.`
        );
      }
      setAuthSession(session);
      authSessionRef.current = session;
      return session;
    },
    [resolveAdminSessionForUser, setPortalPreference]
  );

  const resendVerificationEmail = useCallback(async (role: AuthRole, restaurantId?: string) => {
    if (!auth.currentUser) {
      throw new Error('Sign in first to resend the verification email.');
    }
    await sendVerificationEmailSafely(auth.currentUser, role, restaurantId);
  }, []);

  const sendPasswordReset = useCallback(async (emailInput: string) => {
    const email = normalizeEmail(emailInput);
    if (!isValidEmail(email)) {
      throw new Error('Enter your registered email address first.');
    }
    await sendPasswordResetEmail(auth, email);
  }, []);

  const sendEmailOtpLink = useCallback(
    async (input: {
      email: string;
      role: AuthRole;
      restaurantId?: string;
    }): Promise<{ usedFallbackDomain: boolean }> => {
      const email = normalizeEmail(input.email);
      if (!isValidEmail(email)) {
        throw new Error('Please enter a valid registered email address.');
      }

      const primaryContinueUrl = new URL(buildAuthContinueUrl(input.role, input.restaurantId));
      primaryContinueUrl.searchParams.set('emailOtp', '1');

      let usedFallbackDomain = false;
      try {
        await sendSignInLinkToEmail(auth, email, {
          url: primaryContinueUrl.toString(),
          handleCodeInApp: true,
        });
      } catch (err) {
        if (!isUnauthorizedContinueUriError(err)) throw err;

        // Tier 2: Try canonical production domain (https://kasaqr.in) if different from current origin
        const liveContinueUrl = new URL(
          buildAuthContinueUrl(input.role, input.restaurantId, LIVE_APP_URL)
        );
        liveContinueUrl.searchParams.set('emailOtp', '1');

        let sentViaLive = false;
        if (liveContinueUrl.origin !== primaryContinueUrl.origin) {
          try {
            await sendSignInLinkToEmail(auth, email, {
              url: liveContinueUrl.toString(),
              handleCodeInApp: true,
            });
            sentViaLive = true;
            usedFallbackDomain = true;
          } catch (liveErr) {
            if (!isUnauthorizedContinueUriError(liveErr)) throw liveErr;
          }
        }

        // Tier 3: Final guaranteed fallback using Firebase's always-authorized authDomain
        if (!sentViaLive) {
          if (!FIREBASE_AUTH_DOMAIN) throw err;
          const fallbackUrl = new URL(`https://${FIREBASE_AUTH_DOMAIN}/`);
          fallbackUrl.searchParams.set('emailOtp', '1');
          fallbackUrl.searchParams.set('role', input.role);
          if (input.restaurantId) {
            fallbackUrl.searchParams.set('restaurantId', input.restaurantId);
          }
          await sendSignInLinkToEmail(auth, email, {
            url: fallbackUrl.toString(),
            handleCodeInApp: true,
          });
          usedFallbackDomain = true;
        }
      }

      try {
        localStorage.setItem(
          EMAIL_OTP_STORAGE_KEY,
          JSON.stringify({
            email,
            role: input.role,
            restaurantId: input.restaurantId,
          })
        );
      } catch {
        // Ignore storage errors
      }
      setPortalPreference({ role: input.role, restaurantId: input.restaurantId });
      return { usedFallbackDomain };
    },
    [setPortalPreference]
  );

  const completeEmailOtpSignIn = useCallback(
    async (input: {
      email: string;
      codeOrLink: string;
      role: AuthRole;
      restaurantId?: string;
    }): Promise<AuthSession> => {
      const email = normalizeEmail(input.email);
      if (!isValidEmail(email)) {
        throw new Error('Please enter the same registered email address that received the OTP.');
      }

      const rawCode = input.codeOrLink.trim();
      if (!rawCode) {
        throw new Error('Paste the sign-in link or one-time verification code from your email.');
      }

      let emailLinkUrl = rawCode;
      if (!isSignInWithEmailLink(auth, emailLinkUrl)) {
        // Support pasting a Firebase action link, a query string with oobCode, or the bare oobCode token
        let extractedOobCode = rawCode;
        try {
          if (rawCode.includes('oobCode=')) {
            const parsed = new URL(
              rawCode.startsWith('http') ? rawCode : `https://placeholder.local/?${rawCode}`
            );
            extractedOobCode = parsed.searchParams.get('oobCode') || rawCode;
            if (extractedOobCode === rawCode && parsed.searchParams.get('continueUrl')) {
              const nested = new URL(parsed.searchParams.get('continueUrl') || '');
              extractedOobCode = nested.searchParams.get('oobCode') || rawCode;
            }
          }
        } catch {
          extractedOobCode = rawCode;
        }
        const origin =
          typeof window !== 'undefined' && window.location.origin.startsWith('http')
            ? window.location.origin
            : LIVE_APP_URL;
        emailLinkUrl = `${origin}/?mode=signIn&oobCode=${encodeURIComponent(
          extractedOobCode
        )}&apiKey=${encodeURIComponent(FIREBASE_API_KEY)}`;
      }

      setPortalPreference({ role: input.role, restaurantId: input.restaurantId });
      const cred = await signInWithEmailLink(auth, email, emailLinkUrl);
      try {
        await cred.user.getIdToken(true);
      } catch {
        // Ignore token refresh errors
      }
      try {
        localStorage.removeItem(EMAIL_OTP_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      setPendingEmailLinkInfo(null);

      const session = await resolveAdminSessionForUser(cred.user, input.role, input.restaurantId);
      if (!session) {
        await signOut(auth);
        throw new Error(
          `The email ${email} is not registered for ${
            input.role === 'super_admin' ? 'Super Admin' : 'Restaurant Admin'
          } access. Ask the Super Admin to add this email address in the Super Admin panel.`
        );
      }

      setAuthSession(session);
      authSessionRef.current = session;
      return session;
    },
    [resolveAdminSessionForUser, setPortalPreference]
  );

  const clearPendingEmailLink = useCallback(() => {
    setPendingEmailLinkInfo(null);
  }, []);

  const signInWithGoogle = useCallback(
    async (input: { role: AuthRole; restaurantId?: string }): Promise<AuthSession> => {
      setPortalPreference({ role: input.role, restaurantId: input.restaurantId });

      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const session = await resolveAdminSessionForUser(user, input.role, input.restaurantId);
      if (!session) {
        await signOut(auth);
        throw new Error(
          `The account ${user.email || 'selected'} is not authorized for ${
            input.role === 'super_admin' ? 'Super Admin' : 'Restaurant Admin'
          } access. Ask the Super Admin to add this email in the Super Admin panel.`
        );
      }
      setAuthSession(session);
      authSessionRef.current = session;
      return session;
    },
    [resolveAdminSessionForUser, setPortalPreference]
  );

  const logout = useCallback(() => {
    setPortalPreference(null);
    setAuthSession(null);
    authSessionRef.current = null;
    void signOut(auth);
  }, [setPortalPreference]);

  const addAdminEmailGrant = useCallback(
    async (input: {
      email: string;
      role: AuthRole;
      restaurantId?: string;
      displayName?: string;
      staffTitle?: StaffTitle;
    }) => {
      const session = authSessionRef.current;
      if (!session) {
        throw new Error('Admin sign-in required.');
      }
      const isSuper = session.role === 'super_admin';
      const effectiveRole: AuthRole = isSuper ? input.role : 'restro_admin';
      const effectiveRestroId = isSuper ? input.restaurantId : session.restaurantId;

      if (effectiveRole === 'restro_admin' && !effectiveRestroId) {
        throw new Error('Please choose a restaurant outlet for this staff account.');
      }

      const email = normalizeEmail(input.email);
      if (!isValidEmail(email)) {
        throw new Error('Please enter a valid email address.');
      }
      if (isBootstrappedSuperAdmin(email)) {
        if (effectiveRole === 'super_admin') return;
        throw new Error('Platform owner emails are already authorized as Super Admins.');
      }

      if (effectiveRole === 'restro_admin' && effectiveRestroId) {
        await ensureRestaurantPersisted(effectiveRestroId);
      }

      const grantRef = doc(db, 'adminEmails', email);
      const displayName = (input.displayName?.trim() || email.split('@')[0] || 'Kitchen Staff').slice(
        0,
        100
      );
      const validTitles: StaffTitle[] = [
        'Owner',
        'Manager',
        'Head Chef',
        'Kitchen Chef',
        'Cashier',
      ];
      const staffTitle: StaffTitle | undefined =
        effectiveRole === 'restro_admin'
          ? input.staffTitle && validTitles.includes(input.staffTitle)
            ? input.staffTitle
            : 'Kitchen Chef'
          : undefined;

      try {
        // Note: Restro Admin can only read grants for their own restaurant, so wrap getDoc cleanly
        let existsAlready = false;
        try {
          const existing = await getDoc(grantRef);
          existsAlready = existing.exists();
        } catch {
          existsAlready = false;
        }

        if (existsAlready) {
          const updateData: Record<string, unknown> = {
            role: effectiveRole,
            displayName,
            restaurantId:
              effectiveRole === 'restro_admin' && effectiveRestroId
                ? effectiveRestroId
                : deleteField(),
            staffTitle: staffTitle ?? deleteField(),
            updatedAt: serverTimestamp(),
          };
          await updateDoc(grantRef, updateData);
        } else {
          const createData: Record<string, unknown> = {
            email,
            role: effectiveRole,
            displayName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (effectiveRole === 'restro_admin' && effectiveRestroId) {
            createData.restaurantId = effectiveRestroId;
          }
          if (staffTitle) {
            createData.staffTitle = staffTitle;
          }
          await setDoc(grantRef, createData);
        }

        // Only Super Admin updates /restaurants/{id}/private/settings (rules restrict private/settings writes to Super Admin)
        if (isSuper && effectiveRole === 'restro_admin' && effectiveRestroId) {
          const privRef = doc(db, 'restaurants', effectiveRestroId, 'private', 'settings');
          const privSnap = await getDoc(privRef);
          if (privSnap.exists()) {
            const currentAdminEmail = normalizeEmail(privSnap.data().adminEmail as string | undefined);
            if (!currentAdminEmail) {
              await updateDoc(privRef, {
                adminEmail: email,
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            await setDoc(privRef, {
              restaurantId: effectiveRestroId,
              restaurantEmail: '',
              adminEmail: email,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `adminEmails/${email}`);
      }
    },
    [ensureRestaurantPersisted]
  );

  const removeAdminEmailGrant = useCallback(async (emailInput: string) => {
    const session = authSessionRef.current;
    if (!session) {
      throw new Error('Admin sign-in required.');
    }
    const isSuper = session.role === 'super_admin';
    const email = normalizeEmail(emailInput);
    if (!isValidEmail(email)) return;
    if (isBootstrappedSuperAdmin(email)) {
      throw new Error('Protected platform owner emails cannot be removed.');
    }
    if (!isSuper && normalizeEmail(session.email) === email) {
      throw new Error('You cannot remove your own currently signed-in account.');
    }

    try {
      const grantRef = doc(db, 'adminEmails', email);
      const grantSnap = await getDoc(grantRef);
      if (!grantSnap.exists()) return;
      const grantData = grantSnap.data();

      if (!isSuper) {
        if (
          grantData.role !== 'restro_admin' ||
          grantData.restaurantId !== session.restaurantId
        ) {
          throw new Error('You can only remove team members from your own restaurant.');
        }
      }

      const assignedRestroId =
        grantData.role === 'restro_admin'
          ? (grantData.restaurantId as string | undefined)
          : undefined;

      await deleteDoc(grantRef);

      if (isSuper && assignedRestroId) {
        const privRef = doc(db, 'restaurants', assignedRestroId, 'private', 'settings');
        const privSnap = await getDoc(privRef);
        if (
          privSnap.exists() &&
          normalizeEmail(privSnap.data().adminEmail as string | undefined) === email
        ) {
          await updateDoc(privRef, {
            adminEmail: '',
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('own restaurant')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.DELETE, `adminEmails/${email}`);
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    // Auth readiness is managed live by Firebase onAuthStateChanged
  }, []);

  const authStatus: AuthStatus = useMemo(
    () => ({
      restroAdminConfigured: true,
      superAdminConfigured: true,
      usingLocalFallback: false,
    }),
    []
  );

  // ── Customer Order History Lookup by Phone (Privacy-Preserving SHA-256 Hash) ──
  const lookupOrdersByPhone = useCallback(async (phone: string): Promise<Order[]> => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7) {
      throw new Error('Enter at least 7 digits of your phone number.');
    }
    const targetHash = await hashPhoneLast10(digits);
    return ordersRef.current.filter((o) => o.phoneHash === targetHash);
  }, []);

  // ── Order Placement (Public — Atomic Cross-Device Firestore Transaction!) ──
  const createOrder = useCallback(async (input: CreateOrderInput): Promise<Order> => {
    const restaurant =
      restaurantsRef.current.find((r) => r.id === input.restaurantId) ??
      restaurantsRef.current[0];
    if (!restaurant) {
      throw new Error('No active restaurant found.');
    }
    if (restaurant.acceptingOrders === false) {
      throw new Error(
        `${restaurant.name} is currently paused and not accepting new orders right now. Please check back shortly.`
      );
    }

    const customerName = input.customerName.trim().slice(0, 80);
    const customerPhone = normalizeIndianPhoneInput(input.customerPhone).slice(0, 10);
    if (customerName.length < 2) {
      throw new Error('Please enter your name (at least 2 characters).');
    }
    const phoneErr = getIndianPhoneError(customerPhone);
    if (phoneErr) {
      throw new Error(phoneErr);
    }
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new Error('Add at least one dish to place your order.');
    }

    const sanitizedItems: CartItem[] = input.items.slice(0, 50).map((item, idx) => {
      const qty = Math.max(1, Math.min(25, Math.floor(Number(item.quantity) || 1)));
      const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
      const menuRef = restaurant.menu.find((m) => m.id === item.menuItemId);
      const baseCost = menuRef ? menuRef.costPrice : Math.round(unitPrice * 0.4);
      const modifiersExtra = Math.max(0, unitPrice - (menuRef?.price ?? unitPrice));
      const unitCost =
        typeof item.unitCost === 'number' && item.unitCost > 0
          ? item.unitCost
          : roundMoney(baseCost + modifiersExtra * 0.45);
      const prepMinutes = Math.max(1, Math.min(45, Math.floor(Number(item.prepMinutes) || 8)));
      const cleanPromoTag =
        typeof item.promoTag === 'string' && item.promoTag.trim()
          ? item.promoTag.trim().slice(0, 24)
          : undefined;
      const cleanPromoBannerId =
        typeof item.promoBannerId === 'string' && item.promoBannerId.trim()
          ? item.promoBannerId.trim().slice(0, 128)
          : undefined;

      return {
        cartItemId: String(item.cartItemId || `item-${Date.now()}-${idx}`),
        menuItemId: String(item.menuItemId || ''),
        name: String(item.name || 'Menu Item').slice(0, 120),
        basePrice: Math.max(0, Number(item.basePrice) || unitPrice),
        unitPrice,
        unitCost,
        prepMinutes,
        isVeg: typeof item.isVeg === 'boolean' ? item.isVeg : Boolean(menuRef?.isVeg),
        quantity: qty,
        selectedModifiers: Array.isArray(item.selectedModifiers) ? item.selectedModifiers : [],
        specialInstructions: String(item.specialInstructions ?? '').trim().slice(0, 200),
        ...(cleanPromoTag ? { promoTag: cleanPromoTag } : {}),
        ...(cleanPromoBannerId ? { promoBannerId: cleanPromoBannerId } : {}),
      };
    });

    const subtotal = roundMoney(
      sanitizedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
    );
    const estimatedCost = roundMoney(
      sanitizedItems.reduce((sum, item) => sum + item.unitCost * item.quantity, 0)
    );
    const tax = roundMoney(subtotal * restaurant.taxRate);
    const total = roundMoney(subtotal + tax);
    const estimatedMinutes = computeEstimatedMinutes(
      sanitizedItems,
      restaurant.estimatedPrepMinutes
    );
    const phoneHash = await hashPhoneLast10(customerPhone);
    const customerPhoneMasked = maskPhone(customerPhone);
    const tableNumber =
      input.fulfillmentType === 'dine_in' && input.tableNumber?.trim()
        ? input.tableNumber.trim().slice(0, 16)
        : undefined;

    const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const counterRef = doc(db, 'counters', 'global');

    try {
      const resultOrder = await runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        let tokenNumber = 107;
        if (!counterSnap.exists()) {
          tx.set(counterRef, {
            nextToken: 108,
            updatedAt: serverTimestamp(),
          });
        } else {
          const currentNext = Number(counterSnap.data().nextToken) || 107;
          tokenNumber = currentNext;
          tx.update(counterRef, {
            nextToken: currentNext + 1,
            updatedAt: serverTimestamp(),
          });
        }

        const orderId = `ord-${tokenNumber}-${suffix}`;
        const orderRef = doc(db, 'orders', orderId);
        const contactRef = doc(db, 'orderContacts', orderId);

        const hasDirectUpi = Boolean(restaurant.upiId && restaurant.upiId.trim());
        const resolvedPaymentStatus: 'paid' | 'pending_verification' | 'pay_at_counter' =
          input.paymentMethod === 'counter'
            ? 'pay_at_counter'
            : input.paymentMethod === 'upi' && hasDirectUpi
              ? 'pending_verification'
              : 'paid';
        const cleanUpiRef =
          input.paymentMethod === 'upi' && input.upiRefLast4
            ? input.upiRefLast4.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
            : '';

        const orderDoc: Record<string, unknown> = {
          id: orderId,
          restaurantId: restaurant.id,
          restaurantName: restaurant.name.slice(0, 100),
          tokenNumber,
          status: 'placed',
          fulfillmentType: input.fulfillmentType,
          customerName,
          customerPhoneMasked,
          phoneHash,
          paymentMethod: input.paymentMethod,
          paymentStatus: resolvedPaymentStatus,
          items: stripUndefined(sanitizedItems),
          estimatedMinutes,
          subtotal,
          tax,
          total,
          estimatedCost,
          pings: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (tableNumber) {
          orderDoc.tableNumber = tableNumber;
        }
        if (cleanUpiRef) {
          orderDoc.upiRefLast4 = cleanUpiRef;
        }

        tx.set(orderRef, orderDoc);
        tx.set(contactRef, {
          orderId,
          restaurantId: restaurant.id,
          customerPhone,
          createdAt: serverTimestamp(),
        });

        return {
          id: orderId,
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          tokenNumber,
          status: 'placed' as OrderStatus,
          fulfillmentType: input.fulfillmentType,
          tableNumber,
          customerName,
          customerPhone,
          phoneHash,
          paymentMethod: input.paymentMethod,
          paymentStatus: resolvedPaymentStatus,
          upiRefLast4: cleanUpiRef || undefined,
          items: sanitizedItems,
          estimatedMinutes,
          subtotal,
          tax,
          total,
          estimatedCost,
          createdAt: new Date(Date.now() + serverClockOffsetRef.current).toISOString(),
          pings: [],
        };
      });

      return resultOrder;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (code === 'permission-denied' || msg.includes('missing or insufficient permissions')) {
        throw new Error(
          `${restaurant.name} is currently paused and not accepting new orders right now. Please check back shortly.`
        );
      }
      handleFirestoreError(error, OperationType.CREATE, 'orders');
    }
  }, []);

  // ── Customer Self-Cancellation within 90-Second Grace Window ───────────
  const cancelOrder = useCallback(async (orderId: string): Promise<Order> => {
    const existing = ordersRef.current.find((o) => o.id === orderId);
    if (!existing) {
      throw new Error('Order not found.');
    }
    if (existing.status === 'cancelled') {
      return existing;
    }
    if (existing.status !== 'placed') {
      throw new Error('This order is already being prepared and can no longer be cancelled.');
    }

    const syncedNowMs = Date.now() + serverClockOffsetRef.current;
    const elapsedSeconds = Math.floor(
      (syncedNowMs - new Date(existing.createdAt).getTime()) / 1000
    );
    const remainingForCancel = getCancelWindowRemainingSeconds(
      existing.createdAt,
      Date.now(),
      serverClockOffsetRef.current
    );
    if (remainingForCancel <= 0 && elapsedSeconds > ORDER_CANCEL_WINDOW_SECONDS + 3) {
      throw new Error(
        `The ${ORDER_CANCEL_WINDOW_SECONDS}-second cancellation window has ended for this order.`
      );
    }

    const nowIso = new Date(syncedNowMs).toISOString();
    const path = `orders/${orderId}`;
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'cancelled',
        cancelledAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }

    const cancelledOrder: Order = {
      ...existing,
      status: 'cancelled',
      cancelledAt: nowIso,
    };

    setRawOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, status: 'cancelled', cancelledAt: nowIso }
          : o
      )
    );

    return cancelledOrder;
  }, []);

  // ── 1-Click Direct UPI / Counter Payment Verification (KDS & Admin) ───
  const confirmOrderPayment = useCallback(async (orderId: string): Promise<Order> => {
    if (!authSessionRef.current) {
      throw new Error('Please sign in as Restaurant Admin to verify payments.');
    }
    const existing = ordersRef.current.find((o) => o.id === orderId);
    if (!existing) {
      throw new Error('Order not found.');
    }
    if (existing.status === 'cancelled') {
      throw new Error('Cannot confirm payment on a cancelled order.');
    }
    if (existing.paymentStatus === 'paid') {
      return existing;
    }

    const nowIso = new Date().toISOString();
    const path = `orders/${orderId}`;
    try {
      await withFreshTokenRetry(() =>
        updateDoc(doc(db, 'orders', orderId), {
          paymentStatus: 'paid',
          paymentVerifiedAt: nowIso,
          updatedAt: serverTimestamp(),
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }

    const verifiedOrder: Order = {
      ...existing,
      paymentStatus: 'paid',
      paymentVerifiedAt: nowIso,
    };

    setRawOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, paymentStatus: 'paid', paymentVerifiedAt: nowIso }
          : o
      )
    );

    return verifiedOrder;
  }, []);

  // ── Protected Kitchen & Admin Mutations ────────────────────────────────
  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus): Promise<Order> => {
      if (!authSessionRef.current) {
        throw new Error('Please sign in as Restaurant Admin to update kitchen orders.');
      }
      const existing = ordersRef.current.find((o) => o.id === orderId);
      if (!existing) {
        throw new Error('Order not found.');
      }
      if (existing.status === 'cancelled' && authSessionRef.current.role !== 'super_admin') {
        throw new Error('This order was cancelled by the customer.');
      }
      const isAcceptingFromPlaced =
        existing.status === 'placed' &&
        (status === 'preparing' || status === 'ready' || status === 'completed');
      if (isAcceptingFromPlaced) {
        const remainingSeconds = getKitchenAcceptLockSeconds(
          existing.createdAt,
          Date.now(),
          serverClockOffsetRef.current
        );
        if (remainingSeconds > 0) {
          throw new Error(
            `Chef cannot accept this order yet. Wait ${remainingSeconds}s for the ${ORDER_CANCEL_WINDOW_SECONDS}-second customer cancellation window to finish.`
          );
        }
      }

      const nowIso = new Date().toISOString();
      const nextPings = [...existing.pings];
      let pingsChanged = false;
      if (status === 'ready' && existing.status !== 'ready') {
        const autoPing: CustomerPing = {
          id: `ping-${Date.now().toString(36)}`,
          message: buildReadyMessage(existing),
          sentAt: nowIso,
          channel: 'screen',
        };
        nextPings.unshift(autoPing);
        pingsChanged = true;
      }

      const sanitizedPings = stripUndefined(nextPings.slice(0, 25));
      const patch: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (pingsChanged) {
        patch.pings = sanitizedPings;
      }
      if (status === 'preparing' && !existing.preparingAt) {
        patch.preparingAt = nowIso;
      }
      if (status === 'ready' && !existing.readyAt) {
        patch.readyAt = nowIso;
      }
      if (status === 'completed') {
        patch.completedAt = nowIso;
      }
      if (status === 'cancelled') {
        patch.cancelledAt = nowIso;
      }

      const path = `orders/${orderId}`;
      try {
        await withFreshTokenRetry(() => updateDoc(doc(db, 'orders', orderId), patch));
      } catch (error) {
        const msg = error instanceof Error ? error.message.toLowerCase() : '';
        const elapsedApprox = Math.floor(
          (Date.now() + serverClockOffsetRef.current - new Date(existing.createdAt).getTime()) /
            1000
        );
        if (
          isAcceptingFromPlaced &&
          elapsedApprox < ORDER_CANCEL_WINDOW_SECONDS + 15 &&
          msg.includes('missing or insufficient permissions')
        ) {
          throw new Error(
            `Order is still within the ${ORDER_CANCEL_WINDOW_SECONDS}-second customer cancellation window. Wait until the countdown ends before starting preparation.`
          );
        }
        handleFirestoreError(error, OperationType.UPDATE, path);
      }

      const updatedOrder: Order = {
        ...existing,
        status,
        pings: sanitizedPings,
        preparingAt: (patch.preparingAt as string | undefined) ?? existing.preparingAt,
        readyAt: (patch.readyAt as string | undefined) ?? existing.readyAt,
        completedAt: (patch.completedAt as string | undefined) ?? existing.completedAt,
        cancelledAt: (patch.cancelledAt as string | undefined) ?? existing.cancelledAt,
      };

      setRawOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: updatedOrder.status,
                pings: updatedOrder.pings,
                preparingAt: updatedOrder.preparingAt,
                readyAt: updatedOrder.readyAt,
                completedAt: updatedOrder.completedAt,
                cancelledAt: updatedOrder.cancelledAt,
              }
            : o
        )
      );

      return updatedOrder;
    },
    []
  );

  const pingCustomer = useCallback(
    async (
      orderId: string,
      payload?: { message?: string; channel?: 'screen' | 'whatsapp' | 'sms' }
    ): Promise<{ ping: CustomerPing; order: Order }> => {
      if (!authSessionRef.current) {
        throw new Error('Please sign in to ping customers.');
      }
      const existing = ordersRef.current.find((o) => o.id === orderId);
      if (!existing) {
        throw new Error('Order not found.');
      }

      const ping: CustomerPing = {
        id: `ping-${Date.now().toString(36)}`,
        message: payload?.message?.trim().slice(0, 260) || buildReadyMessage(existing),
        sentAt: new Date().toISOString(),
        channel: payload?.channel ?? 'screen',
      };
      const nextPings = stripUndefined([ping, ...existing.pings].slice(0, 25));

      const path = `orders/${orderId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'orders', orderId), {
            pings: nextPings,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }

      setRawOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, pings: nextPings } : o))
      );

      return { ping, order: { ...existing, pings: nextPings } };
    },
    []
  );

  const createRestaurant = useCallback(
    async (input: CreateRestaurantInput): Promise<Restaurant> => {
      if (authSessionRef.current?.role !== 'super_admin') {
        throw new Error('Super Admin access required.');
      }

      const id = slugify(input.name);
      const restaurantEmail = normalizeEmail(input.restaurantEmail);
      const adminEmail = normalizeEmail(input.adminEmail);
      if (restaurantEmail && !isValidEmail(restaurantEmail)) {
        throw new Error('Please enter a valid Restaurant Email address.');
      }
      if (adminEmail && !isValidEmail(adminEmail)) {
        throw new Error('Please enter a valid Restaurant Admin Email address.');
      }

      const rawUsername = input.username?.trim();
      const username = rawUsername ? sanitizeUsername(rawUsername) : undefined;
      if (rawUsername && !username) {
        throw new Error(
          'Username must be 2–40 lowercase letters, numbers, hyphens, or underscores (e.g. swad41nangloi) and cannot be a reserved route.'
        );
      }
      if (username) {
        const duplicate = restaurantsRef.current.find(
          (r) => r.username?.toLowerCase() === username
        );
        if (duplicate) {
          throw new Error(`Username "@${username}" is already assigned to ${duplicate.name}.`);
        }
      }

      const customUrl = getRestaurantPublicUrl(input.customUrl, id, username);

      const cleanUpiId = input.upiId?.trim().toLowerCase().replace(/\s+/g, '') || '';
      if (cleanUpiId && !/^[a-zA-Z0-9._-]{2,128}@[a-zA-Z0-9]{2,64}$/.test(cleanUpiId)) {
        throw new Error('Please enter a valid UPI ID (e.g. panditdhaba@okaxis).');
      }
      const cleanUpiPayeeName = input.upiPayeeName?.trim().slice(0, 100) || '';

      const created: Restaurant = {
        id,
        name: input.name.trim().slice(0, 100),
        subtitle:
          input.subtitle?.trim().slice(0, 160) ||
          'Freshly prepared Indian kitchen · Live QR Ordering',
        venueMode: input.venueMode === 'street_counter' ? 'street_counter' : 'hybrid',
        dietaryType: normalizeDietaryType(input.dietaryType),
        currencySymbol: '₹',
        taxRate: 0,
        estimatedPrepMinutes: input.estimatedPrepMinutes ?? 10,
        address: input.address?.trim().slice(0, 240) || 'New Delhi, India',
        phoneNumbers: input.phone?.trim() ? [input.phone.trim()] : [],
        ownerName: input.ownerName?.trim().slice(0, 100) || 'Outlet Owner',
        ownerPhone: input.ownerPhone?.trim().slice(0, 32) || input.phone?.trim() || '—',
        headOfChefName: input.headOfChefName?.trim().slice(0, 100) || 'Master Chef on Duty',
        chefName: input.chefName?.trim().slice(0, 100) || 'Head Kitchen Chef',
        chefSpecialty:
          input.chefSpecialty?.trim().slice(0, 180) ||
          'Fresh Indian Tawa & Street Kitchen Specialist',
        kitchenHygieneNote:
          input.kitchenHygieneNote?.trim().slice(0, 180) ||
          'Open Hygienic Kitchen · Prepared Fresh on Order',
        username,
        customUrl,
        restaurantEmail: restaurantEmail || undefined,
        adminEmail: adminEmail || undefined,
        upiId: cleanUpiId || undefined,
        upiPayeeName: cleanUpiPayeeName || undefined,
        isActive: true,
        acceptingOrders: true,
        createdAt: new Date().toISOString(),
        menu: [],
        expenses: [],
      };

      const path = `restaurants/${id}`;
      try {
        await setDoc(doc(db, 'restaurants', id), buildRestaurantFirestorePayload(created, true));

        if (restaurantEmail || adminEmail) {
          await setDoc(doc(db, 'restaurants', id, 'private', 'settings'), {
            restaurantId: id,
            restaurantEmail,
            adminEmail,
            updatedAt: serverTimestamp(),
          });
        }

        if (adminEmail) {
          await syncRestaurantAdminGrant({
            restaurantId: id,
            restaurantName: created.name,
            newAdminEmail: adminEmail,
          });
        }
        if (restaurantEmail && restaurantEmail !== adminEmail) {
          await syncRestaurantAdminGrant({
            restaurantId: id,
            restaurantName: created.name,
            newAdminEmail: restaurantEmail,
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }

      return created;
    },
    [syncRestaurantAdminGrant]
  );

  const resolveScopedRestaurantId = useCallback((requestedId: string): string => {
    const session = authSessionRef.current;
    if (session?.role === 'restro_admin' && session.restaurantId) {
      return session.restaurantId;
    }
    return requestedId;
  }, []);

  const updateRestaurant = useCallback(
    async (restaurantId: string, patch: Partial<Restaurant>): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const isSuper = authSessionRef.current.role === 'super_admin';
      const existing = await ensureRestaurantPersisted(targetId);
      const updated: Restaurant = { ...existing, ...patch };
      const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };

      const baseAllowedKeys: (keyof Restaurant)[] = [
        'name',
        'subtitle',
        'venueMode',
        'dietaryType',
        'taxRate',
        'estimatedPrepMinutes',
        'address',
        'phoneNumbers',
        'ownerName',
        'ownerPhone',
        'headOfChefName',
        'chefName',
        'chefSpecialty',
        'kitchenHygieneNote',
        'upiId',
        'upiPayeeName',
        'acceptingOrders',
        'customCategories',
        'menu',
      ];
      const superOnlyKeys: (keyof Restaurant)[] = [
        'currencySymbol',
        'username',
        'customUrl',
        'isActive',
      ];
      const allowedKeys = isSuper ? [...baseAllowedKeys, ...superOnlyKeys] : baseAllowedKeys;

      for (const key of allowedKeys) {
        if (key in patch && patch[key] !== undefined) {
          if (key === 'username') {
            const rawUsername = String(patch.username ?? '').trim();
            if (rawUsername) {
              const safeUser = sanitizeUsername(rawUsername);
              if (!safeUser) {
                throw new Error(
                  'Username must be 2–40 lowercase letters, numbers, hyphens, or underscores (e.g. swad41nangloi).'
                );
              }
              const duplicate = restaurantsRef.current.find(
                (r) => r.id !== targetId && r.username?.toLowerCase() === safeUser
              );
              if (duplicate) {
                throw new Error(`Username "@${safeUser}" is already used by ${duplicate.name}.`);
              }
              updatePayload.username = safeUser;
              updated.username = safeUser;
            } else {
              updatePayload.username = '';
              updated.username = undefined;
            }
          } else if (key === 'customUrl') {
            const rawUrl = String(patch.customUrl ?? '').trim();
            if (rawUrl) {
              const safe = sanitizeHttpUrl(rawUrl);
              if (!safe) {
                throw new Error('Restaurant URL must be a valid domain or https:// link.');
              }
              updatePayload.customUrl = safe.slice(0, 240);
              updated.customUrl = safe.slice(0, 240);
            } else {
              updatePayload.customUrl = '';
              updated.customUrl = undefined;
            }
          } else if (key === 'name') {
            const clean = String(patch.name ?? '').trim().slice(0, 100);
            if (clean) {
              updatePayload.name = clean;
              updated.name = clean;
            }
          } else if (key === 'subtitle') {
            const clean = String(patch.subtitle ?? '').trim().slice(0, 160);
            updatePayload.subtitle = clean;
            updated.subtitle = clean;
          } else if (key === 'ownerName') {
            const clean = String(patch.ownerName ?? '').trim().slice(0, 100) || existing.ownerName || 'Outlet Owner';
            updatePayload.ownerName = clean;
            updated.ownerName = clean;
          } else if (key === 'ownerPhone') {
            const clean = String(patch.ownerPhone ?? '').trim().slice(0, 32);
            updatePayload.ownerPhone = clean;
            updated.ownerPhone = clean;
          } else if (key === 'chefName') {
            const clean = String(patch.chefName ?? '').trim().slice(0, 100) || existing.chefName || 'Head Chef';
            updatePayload.chefName = clean;
            updated.chefName = clean;
          } else if (key === 'headOfChefName') {
            const clean = String(patch.headOfChefName ?? '').trim().slice(0, 100);
            updatePayload.headOfChefName = clean;
            updated.headOfChefName = clean;
          } else if (key === 'chefSpecialty') {
            const clean = String(patch.chefSpecialty ?? '').trim().slice(0, 180);
            updatePayload.chefSpecialty = clean;
            updated.chefSpecialty = clean;
          } else if (key === 'kitchenHygieneNote') {
            const clean = String(patch.kitchenHygieneNote ?? '').trim().slice(0, 180);
            updatePayload.kitchenHygieneNote = clean;
            updated.kitchenHygieneNote = clean;
          } else if (key === 'address') {
            const clean = String(patch.address ?? '').trim().slice(0, 240);
            updatePayload.address = clean;
            updated.address = clean;
          } else if (key === 'acceptingOrders') {
            const val = Boolean(patch.acceptingOrders);
            updatePayload.acceptingOrders = val;
            updated.acceptingOrders = val;
          } else if (key === 'customCategories') {
            const cleanCats = sanitizeCustomCategories(patch.customCategories);
            updatePayload.customCategories = cleanCats;
            updated.customCategories = cleanCats;
          } else if (key === 'menu') {
            const cleanMenu = Array.isArray(patch.menu) ? stripUndefined(patch.menu.slice(0, 200)) : existing.menu;
            updatePayload.menu = cleanMenu;
            updated.menu = cleanMenu;
          } else if (key === 'dietaryType') {
            const val = normalizeDietaryType(patch.dietaryType);
            updatePayload.dietaryType = val;
            updated.dietaryType = val;
          } else if (key === 'upiId') {
            const clean = String(patch.upiId ?? '').trim().toLowerCase().replace(/\s+/g, '').slice(0, 160);
            if (clean && !/^[a-zA-Z0-9._-]{2,128}@[a-zA-Z0-9]{2,64}$/.test(clean)) {
              throw new Error('Please enter a valid UPI ID (e.g. panditdhaba@okaxis).');
            }
            updatePayload.upiId = clean;
            updated.upiId = clean || undefined;
          } else if (key === 'upiPayeeName') {
            const clean = String(patch.upiPayeeName ?? '').trim().slice(0, 100);
            updatePayload.upiPayeeName = clean;
            updated.upiPayeeName = clean || undefined;
          } else {
            updatePayload[key] = stripUndefined(patch[key]);
          }
        }
      }

      const path = `restaurants/${targetId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', targetId), updatePayload)
        );
        applyLocalRestaurantPatch(targetId, (prev) => ({
          ...prev,
          ...patch,
          username: updated.username,
          customUrl: updated.customUrl,
          upiId: updated.upiId,
          upiPayeeName: updated.upiPayeeName,
        }));

        // Super Admin can update isolated PII restaurantEmail & adminEmail + email access grants
        if (isSuper && ('restaurantEmail' in patch || 'adminEmail' in patch)) {
          const nextRestroEmail =
            'restaurantEmail' in patch
              ? normalizeEmail(patch.restaurantEmail)
              : normalizeEmail(existing.restaurantEmail);
          const nextAdminEmail =
            'adminEmail' in patch
              ? normalizeEmail(patch.adminEmail)
              : normalizeEmail(existing.adminEmail);

          if (nextRestroEmail && !isValidEmail(nextRestroEmail)) {
            throw new Error('Please enter a valid Restaurant Email address.');
          }
          if (nextAdminEmail && !isValidEmail(nextAdminEmail)) {
            throw new Error('Please enter a valid Restaurant Admin Email address.');
          }

          const privRef = doc(db, 'restaurants', restaurantId, 'private', 'settings');
          const privSnap = await getDoc(privRef);
          if (privSnap.exists()) {
            await updateDoc(privRef, {
              restaurantEmail: nextRestroEmail,
              adminEmail: nextAdminEmail,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(privRef, {
              restaurantId,
              restaurantEmail: nextRestroEmail,
              adminEmail: nextAdminEmail,
              updatedAt: serverTimestamp(),
            });
          }

          await syncRestaurantAdminGrant({
            restaurantId,
            restaurantName: updated.name,
            newAdminEmail: nextAdminEmail,
            previousAdminEmail:
              existing.adminEmail && normalizeEmail(existing.adminEmail) !== nextRestroEmail
                ? existing.adminEmail
                : undefined,
          });

          if (nextRestroEmail && nextRestroEmail !== nextAdminEmail) {
            await syncRestaurantAdminGrant({
              restaurantId,
              restaurantName: updated.name,
              newAdminEmail: nextRestroEmail,
              previousAdminEmail:
                existing.restaurantEmail &&
                normalizeEmail(existing.restaurantEmail) !== nextAdminEmail
                  ? existing.restaurantEmail
                  : undefined,
            });
          } else if (
            existing.restaurantEmail &&
            normalizeEmail(existing.restaurantEmail) !== nextAdminEmail &&
            normalizeEmail(existing.restaurantEmail) !== nextRestroEmail
          ) {
            await syncRestaurantAdminGrant({
              restaurantId,
              restaurantName: updated.name,
              newAdminEmail: undefined,
              previousAdminEmail: existing.restaurantEmail,
            });
          }

          updated.restaurantEmail = nextRestroEmail || undefined;
          updated.adminEmail = nextAdminEmail || undefined;
        }
      } catch (error) {
        if (error instanceof Error && (error.message.includes('valid') || error.message.includes('http'))) {
          throw error;
        }
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return updated;
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted, syncRestaurantAdminGrant, applyLocalRestaurantPatch]
  );

  // Soft-delete restaurant for 3 days (faded recovery state; auto-vanishes after 3 days)
  const deleteRestaurant = useCallback(
    async (restaurantId: string): Promise<Restaurant> => {
      if (authSessionRef.current?.role !== 'super_admin') {
        throw new Error('Super Admin authentication is required to delete a restaurant.');
      }
      const existing = await ensureRestaurantPersisted(restaurantId);
      const deletedAtIso = new Date().toISOString();
      const path = `restaurants/${restaurantId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', restaurantId), {
            deletedAt: deletedAtIso,
            isActive: false,
            acceptingOrders: false,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(restaurantId, (prev) => ({
        ...prev,
        deletedAt: deletedAtIso,
        isActive: false,
        acceptingOrders: false,
      }));
      return {
        ...existing,
        deletedAt: deletedAtIso,
        isActive: false,
        acceptingOrders: false,
      };
    },
    [ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  // Restore a soft-deleted restaurant within the 3-day grace window
  const restoreRestaurant = useCallback(
    async (restaurantId: string): Promise<Restaurant> => {
      if (authSessionRef.current?.role !== 'super_admin') {
        throw new Error('Super Admin authentication is required to restore a restaurant.');
      }
      const existing = await ensureRestaurantPersisted(restaurantId);
      if (isRestaurantDeleteExpired(existing)) {
        throw new Error('The 3-day restore window for this restaurant has expired.');
      }
      const path = `restaurants/${restaurantId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', restaurantId), {
            deletedAt: deleteField(),
            isActive: true,
            acceptingOrders: true,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(restaurantId, (prev) => ({
        ...prev,
        deletedAt: undefined,
        isActive: true,
        acceptingOrders: true,
      }));
      return {
        ...existing,
        deletedAt: undefined,
        isActive: true,
        acceptingOrders: true,
      };
    },
    [ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  const uploadDishImage = useCallback(
    async (restaurantId: string, file: File): Promise<string> => {
      if (!authSessionRef.current) {
        throw new Error('Please sign in to upload dish photos.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      if (!ALLOWED_DISH_IMAGE_TYPES.has(file.type.toLowerCase())) {
        throw new Error('Please upload a JPG, PNG, WebP, or GIF image file.');
      }
      if (file.size > MAX_DISH_IMAGE_BYTES) {
        throw new Error(
          `Image is ${(file.size / 1024).toFixed(0)} KB. Please upload an image up to 500 KB.`
        );
      }

      const dataUrl = await readFileAsDataUrl(file);
      if (!dataUrl.startsWith('data:image/') || dataUrl.length > 720_000) {
        throw new Error('Encoded image exceeds the 500 KB storage limit. Please choose a smaller image.');
      }

      await ensureRestaurantPersisted(targetId);
      const mediaId = `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const path = `restaurants/${targetId}/dishMedia/${mediaId}`;
      const normalizedMime =
        file.type.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.type.toLowerCase();

      try {
        await withFreshTokenRetry(() =>
          setDoc(doc(db, 'restaurants', targetId, 'dishMedia', mediaId), {
            id: mediaId,
            restaurantId: targetId,
            mimeType: normalizedMime,
            sizeBytes: file.size,
            dataUrl,
            createdAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }

      setDishMediaByRestro((prev) => ({
        ...prev,
        [targetId]: {
          ...(prev[targetId] ?? {}),
          [mediaId]: dataUrl,
        },
      }));

      return `dishMedia:${mediaId}`;
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted]
  );

  const addDish = useCallback(
    async (restaurantId: string, input: AddDishInput): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing = await ensureRestaurantPersisted(targetId);
      const sizeBuild = buildPlateSizeModifier(input.plateSizes, roundMoney(input.price));
      const extraGroups = sizeBuild.modifierGroup ? [sizeBuild.modifierGroup] : [];
      const modifiers = buildStandardModifiers(
        input.spiceLevel,
        input.includeDesiGheeOption,
        extraGroups
      );

      const cleanCategory = input.category.trim().slice(0, 48) || 'Specials';
      const newDish: MenuItem = stripUndefined({
        id: `dish-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: input.name.trim().slice(0, 100),
        category: cleanCategory,
        description:
          input.description.trim().slice(0, 220) ||
          'Freshly prepared to order in our hygienic kitchen.',
        price: roundMoney(sizeBuild.basePrice),
        costPrice: roundMoney(input.costPrice || Math.round(sizeBuild.basePrice * 0.4)),
        priceLabel: sizeBuild.priceLabel,
        prepMinutes: Math.max(1, Math.min(60, Math.round(input.prepMinutes || 10))),
        spiceLevel: input.spiceLevel,
        plateSizes: sizeBuild.plateSizes,
        isVeg: input.isVeg,
        isAvailable: true,
        image: sanitizeImageUrl(input.image),
        modifiers,
      });

      const nextMenu = [newDish, ...existing.menu].slice(0, 200);
      const nextCategories = sanitizeCustomCategories([
        ...(existing.customCategories ?? []),
        cleanCategory,
      ]);
      const path = `restaurants/${targetId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', targetId), {
            menu: stripUndefined(nextMenu),
            customCategories: nextCategories,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(targetId, (prev) => ({
        ...prev,
        menu: nextMenu,
        customCategories: nextCategories,
      }));
      return { ...existing, menu: nextMenu, customCategories: nextCategories };
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  const addBulkDishes = useCallback(
    async (
      restaurantId: string,
      items: AddDishInput[]
    ): Promise<{ restaurant: Restaurant; addedCount: number }> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      if (!Array.isArray(items) || items.length === 0) {
        throw new Error('Select at least one dish to import.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing = await ensureRestaurantPersisted(targetId);
      const nowBase = Date.now().toString(36);

      const builtDishes: MenuItem[] = items
        .filter((inp) => inp.name.trim() && inp.price > 0)
        .map((inp, idx) => {
          const sizeBuild = buildPlateSizeModifier(inp.plateSizes, roundMoney(inp.price));
          const extraGroups = sizeBuild.modifierGroup ? [sizeBuild.modifierGroup] : [];
          const modifiers = buildStandardModifiers(
            inp.spiceLevel,
            inp.includeDesiGheeOption,
            extraGroups
          );
          return stripUndefined({
            id: `dish-${nowBase}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            name: inp.name.trim().slice(0, 100),
            category: inp.category.trim().slice(0, 48) || 'Specials',
            description:
              inp.description.trim().slice(0, 220) ||
              'Freshly prepared to order in our hygienic kitchen.',
            price: roundMoney(sizeBuild.basePrice),
            costPrice: roundMoney(inp.costPrice || Math.round(sizeBuild.basePrice * 0.4)),
            priceLabel: sizeBuild.priceLabel,
            prepMinutes: Math.max(1, Math.min(60, Math.round(inp.prepMinutes || 10))),
            spiceLevel: inp.spiceLevel,
            plateSizes: sizeBuild.plateSizes,
            isVeg: inp.isVeg,
            isAvailable: true,
            image: sanitizeImageUrl(inp.image),
            modifiers,
          });
        });

      const availableSlots = Math.max(0, 200 - existing.menu.length);
      const toAdd = builtDishes.slice(0, Math.max(availableSlots, 0));
      if (toAdd.length === 0) {
        throw new Error('Menu has reached the maximum limit of 200 dishes.');
      }

      const nextMenu = [...toAdd, ...existing.menu].slice(0, 200);
      const nextCategories = sanitizeCustomCategories([
        ...(existing.customCategories ?? []),
        ...toAdd.map((d) => d.category),
      ]);
      const path = `restaurants/${targetId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', targetId), {
            menu: stripUndefined(nextMenu),
            customCategories: nextCategories,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(targetId, (prev) => ({
        ...prev,
        menu: nextMenu,
        customCategories: nextCategories,
      }));
      return {
        restaurant: { ...existing, menu: nextMenu, customCategories: nextCategories },
        addedCount: toAdd.length,
      };
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  const updateDish = useCallback(
    async (
      restaurantId: string,
      itemId: string,
      patch: UpdateDishInput
    ): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing = await ensureRestaurantPersisted(targetId);
      const targetExists = existing.menu.some((item) => item.id === itemId);
      if (!targetExists) {
        throw new Error('This dish was already removed or could not be found. Refreshing list.');
      }

      const nextMenu = existing.menu.map((item) => {
        if (item.id !== itemId) return item;

        const currentModifiers = Array.isArray(item.modifiers) ? item.modifiers : [];
        const nextSpice: SpiceLevel | undefined =
          patch.spiceLevel === null
            ? undefined
            : patch.spiceLevel !== undefined
              ? patch.spiceLevel
              : item.spiceLevel;

        const nextPlateSizes: PlateSizePricing | undefined =
          patch.plateSizes === null
            ? undefined
            : patch.plateSizes !== undefined
              ? patch.plateSizes
              : item.plateSizes;

        const rawPrice =
          typeof patch.price === 'number' && Number.isFinite(patch.price) && patch.price > 0
            ? roundMoney(patch.price)
            : item.price;

        const shouldRebuildModifiers =
          patch.spiceLevel !== undefined ||
          patch.plateSizes !== undefined ||
          patch.includeDesiGheeOption !== undefined;

        let finalPrice = rawPrice;
        let finalPriceLabel =
          typeof patch.price === 'number' && !nextPlateSizes ? undefined : item.priceLabel;
        let finalPlateSizes = nextPlateSizes;
        let finalModifiers = currentModifiers;

        if (shouldRebuildModifiers) {
          const hasGheeCurrently = currentModifiers.some((g) => g.id === 'cooking-medium');
          const includeGhee =
            patch.includeDesiGheeOption !== undefined
              ? patch.includeDesiGheeOption
              : hasGheeCurrently;
          const sizeBuild = buildPlateSizeModifier(nextPlateSizes, rawPrice);
          finalPrice = roundMoney(sizeBuild.basePrice);
          finalPriceLabel = sizeBuild.priceLabel;
          finalPlateSizes = sizeBuild.plateSizes;
          const extraGroups = sizeBuild.modifierGroup ? [sizeBuild.modifierGroup] : [];
          finalModifiers = buildStandardModifiers(nextSpice, includeGhee, extraGroups);
        }

        const merged: MenuItem = {
          ...item,
          name:
            typeof patch.name === 'string' && patch.name.trim()
              ? patch.name.trim().slice(0, 100)
              : item.name,
          category:
            typeof patch.category === 'string' && patch.category.trim()
              ? patch.category.trim().slice(0, 48)
              : item.category,
          description:
            typeof patch.description === 'string'
              ? patch.description.trim().slice(0, 220) || item.description
              : item.description,
          price: finalPrice,
          costPrice:
            typeof patch.costPrice === 'number' &&
            Number.isFinite(patch.costPrice) &&
            patch.costPrice >= 0
              ? roundMoney(patch.costPrice)
              : item.costPrice,
          priceLabel: finalPriceLabel,
          prepMinutes:
            typeof patch.prepMinutes === 'number' && Number.isFinite(patch.prepMinutes) && patch.prepMinutes >= 1
              ? Math.min(60, Math.round(patch.prepMinutes))
              : item.prepMinutes,
          spiceLevel: nextSpice,
          plateSizes: finalPlateSizes,
          isVeg: typeof patch.isVeg === 'boolean' ? patch.isVeg : item.isVeg,
          isAvailable:
            typeof patch.isAvailable === 'boolean' ? patch.isAvailable : item.isAvailable,
          image:
            patch.image && !patch.image.startsWith('data:')
              ? sanitizeImageUrl(patch.image)
              : item.image,
          modifiers: finalModifiers,
        };
        return stripUndefined(merged);
      });

      const updatedCategory =
        typeof patch.category === 'string' && patch.category.trim()
          ? patch.category.trim().slice(0, 48)
          : undefined;
      const updatePayload: Record<string, unknown> = {
        menu: stripUndefined(nextMenu),
        updatedAt: serverTimestamp(),
      };
      let nextCategories = existing.customCategories ?? [];
      if (updatedCategory) {
        nextCategories = sanitizeCustomCategories([...nextCategories, updatedCategory]);
        updatePayload.customCategories = nextCategories;
      }

      const path = `restaurants/${targetId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', targetId), updatePayload)
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(targetId, (prev) => ({
        ...prev,
        menu: nextMenu,
        customCategories: updatedCategory ? nextCategories : prev.customCategories,
      }));
      return {
        ...existing,
        menu: nextMenu,
        customCategories: updatedCategory ? nextCategories : existing.customCategories,
      };
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  const deleteDish = useCallback(
    async (restaurantId: string, itemId: string): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing = await ensureRestaurantPersisted(targetId);
      const nextMenu = existing.menu.filter((m) => m.id !== itemId);
      const path = `restaurants/${targetId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', targetId), {
            menu: stripUndefined(nextMenu),
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(targetId, (prev) => ({
        ...prev,
        menu: nextMenu,
      }));
      return { ...existing, menu: nextMenu };
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  const addMenuCategory = useCallback(
    async (restaurantId: string, categoryName: string): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const clean = categoryName.trim().slice(0, 48);
      if (!clean) {
        throw new Error('Enter a category name.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing = await ensureRestaurantPersisted(targetId);
      const allCurrent = sanitizeCustomCategories([
        ...(existing.customCategories ?? []),
        ...existing.menu.map((m) => m.category),
      ]);
      if (allCurrent.some((c) => c.toLowerCase() === clean.toLowerCase())) {
        throw new Error(`Category "${clean}" already exists.`);
      }
      const nextCategories = sanitizeCustomCategories([...allCurrent, clean]);
      const path = `restaurants/${targetId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', targetId), {
            customCategories: nextCategories,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(targetId, (prev) => ({
        ...prev,
        customCategories: nextCategories,
      }));
      return { ...existing, customCategories: nextCategories };
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  const renameMenuCategory = useCallback(
    async (restaurantId: string, oldName: string, newName: string): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const from = oldName.trim();
      const to = newName.trim().slice(0, 48);
      if (!from || !to) {
        throw new Error('Enter a valid category name.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing = await ensureRestaurantPersisted(targetId);
      const nextMenu = existing.menu.map((item) =>
        item.category.toLowerCase() === from.toLowerCase() ? { ...item, category: to } : item
      );
      const allCurrent = sanitizeCustomCategories([
        ...(existing.customCategories ?? []),
        ...existing.menu.map((m) => m.category),
      ]);
      const nextCategories = sanitizeCustomCategories(
        allCurrent.map((c) => (c.toLowerCase() === from.toLowerCase() ? to : c))
      );
      const path = `restaurants/${targetId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', targetId), {
            customCategories: nextCategories,
            menu: stripUndefined(nextMenu),
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(targetId, (prev) => ({
        ...prev,
        customCategories: nextCategories,
        menu: nextMenu,
      }));
      return { ...existing, customCategories: nextCategories, menu: nextMenu };
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  const deleteMenuCategory = useCallback(
    async (
      restaurantId: string,
      categoryName: string,
      fallbackCategory?: string
    ): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const target = categoryName.trim();
      if (!target) {
        throw new Error('Select a category to remove.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing = await ensureRestaurantPersisted(targetId);
      const allCurrent = sanitizeCustomCategories([
        ...(existing.customCategories ?? []),
        ...existing.menu.map((m) => m.category),
      ]);
      const remaining = allCurrent.filter((c) => c.toLowerCase() !== target.toLowerCase());
      const reassignTo =
        fallbackCategory?.trim().slice(0, 48) ||
        remaining[0] ||
        (target.toLowerCase() === 'specials' ? 'Menu' : 'Specials');

      const affectedCount = existing.menu.filter(
        (m) => m.category.toLowerCase() === target.toLowerCase()
      ).length;
      const nextMenu =
        affectedCount > 0
          ? existing.menu.map((item) =>
              item.category.toLowerCase() === target.toLowerCase()
                ? { ...item, category: reassignTo }
                : item
            )
          : existing.menu;
      const nextCategories =
        affectedCount > 0
          ? sanitizeCustomCategories([...remaining, reassignTo])
          : remaining;

      const path = `restaurants/${targetId}`;
      try {
        await withFreshTokenRetry(() =>
          updateDoc(doc(db, 'restaurants', targetId), {
            customCategories: nextCategories,
            menu: stripUndefined(nextMenu),
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      applyLocalRestaurantPatch(targetId, (prev) => ({
        ...prev,
        customCategories: nextCategories,
        menu: nextMenu,
      }));
      return { ...existing, customCategories: nextCategories, menu: nextMenu };
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted, applyLocalRestaurantPatch]
  );

  const addExpense = useCallback(
    async (
      restaurantId: string,
      input: { category: ExpenseCategory; description: string; amount: number }
    ): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing = await ensureRestaurantPersisted(targetId);
      const expenseId = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const path = `restaurants/${targetId}/expenses/${expenseId}`;
      try {
        await withFreshTokenRetry(() =>
          setDoc(doc(db, 'restaurants', targetId, 'expenses', expenseId), {
            id: expenseId,
            restaurantId: targetId,
            category: input.category,
            description: (input.description.trim() || input.category).slice(0, 160),
            amount: roundMoney(input.amount),
            createdAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
      return existing;
    },
    [resolveScopedRestaurantId, ensureRestaurantPersisted]
  );

  const deleteExpense = useCallback(
    async (restaurantId: string, expenseId: string): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const targetId = resolveScopedRestaurantId(restaurantId);
      const existing =
        restaurantsRef.current.find((r) => r.id === targetId) ?? restaurantsRef.current[0];
      const path = `restaurants/${targetId}/expenses/${expenseId}`;
      try {
        await withFreshTokenRetry(() =>
          deleteDoc(doc(db, 'restaurants', targetId, 'expenses', expenseId))
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
      return existing;
    },
    [resolveScopedRestaurantId]
  );

  return {
    restaurants,
    orders,
    adminEmailGrants,
    pendingEmailLinkInfo,
    isLoading,
    isConnected,
    serverClockOffsetMs,
    isStaticMode: false,
    authSession,
    authStatus,
    authStatusLoaded: authReady,
    refreshAuthStatus,
    signInWithEmailPassword,
    verifyCurrentEmailAndContinue,
    resendVerificationEmail,
    sendPasswordReset,
    sendEmailOtpLink,
    completeEmailOtpSignIn,
    clearPendingEmailLink,
    signInWithGoogle,
    logout,
    addAdminEmailGrant,
    removeAdminEmailGrant,
    lookupOrdersByPhone,
    createOrder,
    cancelOrder,
    confirmOrderPayment,
    updateOrderStatus,
    pingCustomer,
    createRestaurant,
    updateRestaurant,
    deleteRestaurant,
    restoreRestaurant,
    uploadDishImage,
    addDish,
    addBulkDishes,
    updateDish,
    deleteDish,
    addMenuCategory,
    renameMenuCategory,
    deleteMenuCategory,
    addExpense,
    deleteExpense,
  };
}
