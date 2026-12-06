import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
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
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { buildPlateSizeModifier, buildStandardModifiers } from '../data/menu';
import { createSeedPlatformState } from '../data/seedData';
import type {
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
  SpiceLevel,
  VenueMode,
} from '../types/order';

export interface CreateOrderInput {
  restaurantId: string;
  fulfillmentType: FulfillmentType;
  tableNumber?: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  items: CartItem[];
}

export interface CreateRestaurantInput {
  name: string;
  subtitle?: string;
  venueMode: VenueMode;
  address?: string;
  phone?: string;
  ownerName?: string;
  ownerPhone?: string;
  chefName?: string;
  chefSpecialty?: string;
  estimatedPrepMinutes?: number;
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
  if (str.startsWith('/assets/') || str.startsWith('/src/assets/')) return str;
  if (str.startsWith('https://')) return str;
  return '/assets/dishes/special.jpg';
}

function buildRestaurantFirestorePayload(r: Restaurant, isNew: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: r.id,
    name: r.name.slice(0, 100),
    subtitle: r.subtitle.slice(0, 160),
    venueMode: r.venueMode === 'street_counter' ? 'street_counter' : 'hybrid',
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
    menu: stripUndefined(r.menu.slice(0, 120)),
    updatedAt: serverTimestamp(),
  };
  if (r.headOfChefName && r.headOfChefName.trim()) {
    payload.headOfChefName = r.headOfChefName.trim().slice(0, 100);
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
  const [expensesByRestaurant, setExpensesByRestaurant] = useState<Record<string, DailyExpense[]>>({});
  const [rawOrders, setRawOrders] = useState<Order[]>([]);
  const [orderContactsMap, setOrderContactsMap] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(true);

  // Firebase Auth state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [preferredPortal, setPreferredPortal] = useState<{
    role: AuthRole;
    restaurantId?: string;
  } | null>(null);

  const authSessionRef = useRef<AuthSession | null>(authSession);
  authSessionRef.current = authSession;
  const preferredPortalRef = useRef(preferredPortal);
  preferredPortalRef.current = preferredPortal;
  const cloudRestaurantsRef = useRef(cloudRestaurants);
  cloudRestaurantsRef.current = cloudRestaurants;

  const onNewOrderRef = useRef(options?.onNewOrder);
  const onOrderPingedRef = useRef(options?.onOrderPinged);
  onNewOrderRef.current = options?.onNewOrder;
  onOrderPingedRef.current = options?.onOrderPinged;

  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const knownPingCountsRef = useRef<Map<string, number>>(new Map());
  const seededCloudRef = useRef(false);

  // Combine cloud restaurants (or initial seed fallback before first admin seed) + admin expenses
  const restaurants = useMemo<Restaurant[]>(() => {
    const base =
      cloudRestaurants && cloudRestaurants.length > 0
        ? cloudRestaurants
        : initialSeed.restaurants;
    return base.map((r) => ({
      ...r,
      expenses: expensesByRestaurant[r.id] ?? r.expenses ?? [],
    }));
  }, [cloudRestaurants, expensesByRestaurant, initialSeed.restaurants]);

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
        return null;
      }

      const email = (user.email ?? '').toLowerCase();
      const isOwner = email === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase();

      let assignedRole: AuthRole | null = isOwner ? 'super_admin' : null;
      let assignedRestaurantId: string | undefined = undefined;
      let displayName = user.displayName || user.email || 'Admin';

      if (!isOwner) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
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
          return null;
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

  // 1. Track Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setAuthSession(null);
        setOrderContactsMap({});
        setExpensesByRestaurant({});
        setAuthReady(true);
        return;
      }

      const pref = preferredPortalRef.current;
      const session = await resolveAdminSessionForUser(user, pref?.role, pref?.restaurantId);
      setAuthSession(session);
      setAuthReady(true);
    });
    return unsub;
  }, [resolveAdminSessionForUser]);

  // 2. Live Firestore subscription for active restaurants & menus (works for public QR guests + admins)
  useEffect(() => {
    const path = 'restaurants';
    const q = query(collection(db, path), where('isActive', '==', true), limit(30));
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
            isActive: d.isActive !== false,
            createdAt: toIsoString(d.createdAt),
            menu: Array.isArray(d.menu) ? (d.menu as MenuItem[]) : [],
            expenses: [],
          };
        });
        setCloudRestaurants(docs);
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
  }, []);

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
      firebaseUser.emailVerified &&
      (firebaseUser.email ?? '').toLowerCase() === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase();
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

  // 4. Live Firestore subscription for ALL real-time orders (PII-free queue, synced across ALL devices & Vercel!)
  useEffect(() => {
    const path = 'orders';
    const q = query(
      collection(db, path),
      where('status', 'in', ['placed', 'preparing', 'ready', 'completed']),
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
            paymentStatus: d.paymentStatus === 'pay_at_counter' ? 'pay_at_counter' : 'paid',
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

  // Helper: ensure a seeded restaurant exists in Firestore before updating it
  const ensureRestaurantPersisted = useCallback(async (restaurantId: string): Promise<Restaurant> => {
    const ref = doc(db, 'restaurants', restaurantId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = restaurantsRef.current.find((r) => r.id === restaurantId);
      if (existing) return existing;
    }
    const localTarget =
      restaurantsRef.current.find((r) => r.id === restaurantId) ??
      initialSeed.restaurants.find((r) => r.id === restaurantId);
    if (!localTarget) {
      throw new Error('Restaurant not found.');
    }
    await setDoc(ref, buildRestaurantFirestorePayload(localTarget, true));
    return localTarget;
  }, [initialSeed.restaurants]);

  // ── Auth Actions (Google Sign-In via Firebase Auth) ────────────────────
  const signInWithGoogle = useCallback(
    async (input: { role: AuthRole; restaurantId?: string }): Promise<AuthSession> => {
      setPreferredPortal({ role: input.role, restaurantId: input.restaurantId });
      preferredPortalRef.current = { role: input.role, restaurantId: input.restaurantId };

      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const session = await resolveAdminSessionForUser(user, input.role, input.restaurantId);
      if (!session) {
        await signOut(auth);
        throw new Error(
          `The account ${user.email || 'selected'} is not authorized for ${
            input.role === 'super_admin' ? 'Super Admin' : 'Restaurant Admin'
          } access. Please sign in with the authorized owner account.`
        );
      }
      setAuthSession(session);
      authSessionRef.current = session;
      return session;
    },
    [resolveAdminSessionForUser]
  );

  const logout = useCallback(() => {
    setPreferredPortal(null);
    preferredPortalRef.current = null;
    setAuthSession(null);
    authSessionRef.current = null;
    void signOut(auth);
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

    const customerName = input.customerName.trim().slice(0, 80);
    const customerPhone = input.customerPhone.trim().slice(0, 24);
    if (!customerName) {
      throw new Error('Please enter your name.');
    }
    if (customerPhone.replace(/\D/g, '').length < 7) {
      throw new Error('Please enter a valid mobile number so the kitchen can ping you.');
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
          paymentStatus: input.paymentMethod === 'counter' ? 'pay_at_counter' : 'paid',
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
          paymentStatus: input.paymentMethod === 'counter' ? ('pay_at_counter' as const) : ('paid' as const),
          items: sanitizedItems,
          estimatedMinutes,
          subtotal,
          tax,
          total,
          estimatedCost,
          createdAt: new Date().toISOString(),
          pings: [],
        };
      });

      return resultOrder;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'orders');
    }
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

      const nowIso = new Date().toISOString();
      const nextPings = [...existing.pings];
      if (status === 'ready' && existing.status !== 'ready') {
        const autoPing: CustomerPing = {
          id: `ping-${Date.now().toString(36)}`,
          message: buildReadyMessage(existing),
          sentAt: nowIso,
          channel: 'screen',
        };
        nextPings.unshift(autoPing);
      }

      const patch: Record<string, unknown> = {
        status,
        pings: nextPings.slice(0, 25),
        updatedAt: serverTimestamp(),
      };
      if (status === 'preparing' && !existing.preparingAt) {
        patch.preparingAt = nowIso;
      }
      if (status === 'ready' && !existing.readyAt) {
        patch.readyAt = nowIso;
      }
      if (status === 'completed') {
        patch.completedAt = nowIso;
      }

      const path = `orders/${orderId}`;
      try {
        await updateDoc(doc(db, 'orders', orderId), patch);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }

      return {
        ...existing,
        status,
        pings: nextPings.slice(0, 25),
        preparingAt: (patch.preparingAt as string | undefined) ?? existing.preparingAt,
        readyAt: (patch.readyAt as string | undefined) ?? existing.readyAt,
        completedAt: (patch.completedAt as string | undefined) ?? existing.completedAt,
      };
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
      const nextPings = [ping, ...existing.pings].slice(0, 25);

      const path = `orders/${orderId}`;
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          pings: nextPings,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }

      return { ping, order: { ...existing, pings: nextPings } };
    },
    []
  );

  const createRestaurant = useCallback(async (input: CreateRestaurantInput): Promise<Restaurant> => {
    if (authSessionRef.current?.role !== 'super_admin') {
      throw new Error('Super Admin access required.');
    }

    const id = slugify(input.name);
    const created: Restaurant = {
      id,
      name: input.name.trim().slice(0, 100),
      subtitle:
        input.subtitle?.trim().slice(0, 160) ||
        'Freshly prepared Indian kitchen · Live QR Ordering',
      venueMode: input.venueMode === 'street_counter' ? 'street_counter' : 'hybrid',
      currencySymbol: '₹',
      taxRate: 0,
      estimatedPrepMinutes: input.estimatedPrepMinutes ?? 10,
      address: input.address?.trim().slice(0, 240) || 'New Delhi, India',
      phoneNumbers: input.phone?.trim() ? [input.phone.trim()] : [],
      ownerName: input.ownerName?.trim().slice(0, 100) || 'Outlet Owner',
      ownerPhone: input.ownerPhone?.trim().slice(0, 32) || input.phone?.trim() || '—',
      headOfChefName: 'Master Chef on Duty',
      chefName: input.chefName?.trim().slice(0, 100) || 'Head Kitchen Chef',
      chefSpecialty:
        input.chefSpecialty?.trim().slice(0, 180) ||
        'Fresh Indian Tawa & Street Kitchen Specialist',
      kitchenHygieneNote: 'Open Hygienic Kitchen · Prepared Fresh on Order',
      isActive: true,
      createdAt: new Date().toISOString(),
      menu: [],
      expenses: [],
    };

    const path = `restaurants/${id}`;
    try {
      await setDoc(doc(db, 'restaurants', id), buildRestaurantFirestorePayload(created, true));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    return created;
  }, []);

  const updateRestaurant = useCallback(
    async (restaurantId: string, patch: Partial<Restaurant>): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const existing = await ensureRestaurantPersisted(restaurantId);
      const updated: Restaurant = { ...existing, ...patch };
      const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };

      const allowedKeys: (keyof Restaurant)[] = [
        'name',
        'subtitle',
        'venueMode',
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
        'isActive',
        'menu',
      ];
      for (const key of allowedKeys) {
        if (key in patch && patch[key] !== undefined) {
          updatePayload[key] = stripUndefined(patch[key]);
        }
      }

      const path = `restaurants/${restaurantId}`;
      try {
        await updateDoc(doc(db, 'restaurants', restaurantId), updatePayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return updated;
    },
    [ensureRestaurantPersisted]
  );

  const addDish = useCallback(
    async (restaurantId: string, input: AddDishInput): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const existing = await ensureRestaurantPersisted(restaurantId);
      const sizeBuild = buildPlateSizeModifier(input.plateSizes, roundMoney(input.price));
      const extraGroups = sizeBuild.modifierGroup ? [sizeBuild.modifierGroup] : [];
      const modifiers = buildStandardModifiers(
        input.spiceLevel,
        input.includeDesiGheeOption,
        extraGroups
      );

      const newDish: MenuItem = stripUndefined({
        id: `dish-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: input.name.trim().slice(0, 100),
        category: input.category.trim().slice(0, 48) || 'Specials',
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

      const nextMenu = [newDish, ...existing.menu].slice(0, 120);
      const path = `restaurants/${restaurantId}`;
      try {
        await updateDoc(doc(db, 'restaurants', restaurantId), {
          menu: stripUndefined(nextMenu),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return { ...existing, menu: nextMenu };
    },
    [ensureRestaurantPersisted]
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
      const existing = await ensureRestaurantPersisted(restaurantId);
      const nextMenu = existing.menu.map((item) => {
        if (item.id !== itemId) return item;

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
          typeof patch.price === 'number' && patch.price > 0
            ? roundMoney(patch.price)
            : item.price;

        const shouldRebuildModifiers =
          patch.spiceLevel !== undefined ||
          patch.plateSizes !== undefined ||
          patch.includeDesiGheeOption !== undefined;

        let finalPrice = rawPrice;
        let finalPriceLabel = item.priceLabel;
        let finalPlateSizes = nextPlateSizes;
        let finalModifiers = item.modifiers;

        if (shouldRebuildModifiers) {
          const hasGheeCurrently = item.modifiers.some((g) => g.id === 'cooking-medium');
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
            typeof patch.costPrice === 'number' && patch.costPrice >= 0
              ? roundMoney(patch.costPrice)
              : item.costPrice,
          priceLabel: finalPriceLabel,
          prepMinutes:
            typeof patch.prepMinutes === 'number' && patch.prepMinutes >= 1
              ? Math.min(60, Math.round(patch.prepMinutes))
              : item.prepMinutes,
          spiceLevel: nextSpice,
          plateSizes: finalPlateSizes,
          isVeg: typeof patch.isVeg === 'boolean' ? patch.isVeg : item.isVeg,
          isAvailable:
            typeof patch.isAvailable === 'boolean' ? patch.isAvailable : item.isAvailable,
          image: patch.image ? sanitizeImageUrl(patch.image) : item.image,
          modifiers: finalModifiers,
        };
        return stripUndefined(merged);
      });

      const path = `restaurants/${restaurantId}`;
      try {
        await updateDoc(doc(db, 'restaurants', restaurantId), {
          menu: stripUndefined(nextMenu),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return { ...existing, menu: nextMenu };
    },
    [ensureRestaurantPersisted]
  );

  const deleteDish = useCallback(
    async (restaurantId: string, itemId: string): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const existing = await ensureRestaurantPersisted(restaurantId);
      const nextMenu = existing.menu.filter((m) => m.id !== itemId);
      const path = `restaurants/${restaurantId}`;
      try {
        await updateDoc(doc(db, 'restaurants', restaurantId), {
          menu: stripUndefined(nextMenu),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return { ...existing, menu: nextMenu };
    },
    [ensureRestaurantPersisted]
  );

  const addExpense = useCallback(
    async (
      restaurantId: string,
      input: { category: ExpenseCategory; description: string; amount: number }
    ): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const existing = await ensureRestaurantPersisted(restaurantId);
      const expenseId = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const path = `restaurants/${restaurantId}/expenses/${expenseId}`;
      try {
        await setDoc(doc(db, 'restaurants', restaurantId, 'expenses', expenseId), {
          id: expenseId,
          restaurantId,
          category: input.category,
          description: (input.description.trim() || input.category).slice(0, 160),
          amount: roundMoney(input.amount),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
      return existing;
    },
    [ensureRestaurantPersisted]
  );

  const deleteExpense = useCallback(
    async (restaurantId: string, expenseId: string): Promise<Restaurant> => {
      if (!authSessionRef.current) {
        throw new Error('Authentication required.');
      }
      const existing =
        restaurantsRef.current.find((r) => r.id === restaurantId) ?? restaurantsRef.current[0];
      const path = `restaurants/${restaurantId}/expenses/${expenseId}`;
      try {
        await deleteDoc(doc(db, 'restaurants', restaurantId, 'expenses', expenseId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
      return existing;
    },
    []
  );

  return {
    restaurants,
    orders,
    isLoading,
    isConnected,
    isStaticMode: false,
    authSession,
    authStatus,
    authStatusLoaded: authReady,
    refreshAuthStatus,
    signInWithGoogle,
    logout,
    lookupOrdersByPhone,
    createOrder,
    updateOrderStatus,
    pingCustomer,
    createRestaurant,
    updateRestaurant,
    addDish,
    updateDish,
    deleteDish,
    addExpense,
    deleteExpense,
  };
}
