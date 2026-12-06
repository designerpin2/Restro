import { useCallback, useEffect, useRef, useState } from 'react';
import { buildStandardModifiers } from '../data/menu';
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
  LiveAppState,
  MenuItem,
  Order,
  OrderStatus,
  PaymentMethod,
  Restaurant,
  ServerWsEvent,
  SpiceLevel,
  VenueMode,
} from '../types/order';

const STATIC_STATE_KEY = 'swad41_vercel_state_v2';
const STATIC_AUTH_KEY = 'swad41_vercel_auth_v1';
const BROADCAST_CHANNEL_NAME = 'swad41-live-sync';

interface LocalAuthRecord {
  restroAdminHash?: string;
  superAdminHash?: string;
}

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
  spiceLevel: SpiceLevel;
  isVeg: boolean;
  image: string;
  includeDesiGheeOption: boolean;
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

function loadStaticState(): LiveAppState {
  try {
    const raw = localStorage.getItem(STATIC_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LiveAppState;
      if (parsed && Array.isArray(parsed.restaurants) && parsed.restaurants.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const seeded = createSeedPlatformState();
  saveStaticState(seeded);
  return seeded;
}

function saveStaticState(state: LiveAppState): void {
  try {
    localStorage.setItem(STATIC_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

function loadStaticAuthRecord(): LocalAuthRecord {
  try {
    const raw = localStorage.getItem(STATIC_AUTH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalAuthRecord;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore
  }
  return {};
}

function saveStaticAuthRecord(record: LocalAuthRecord): void {
  try {
    localStorage.setItem(STATIC_AUTH_KEY, JSON.stringify(record));
  } catch {
    // Ignore
  }
}

async function hashLocalPassword(password: string, existingSalt?: string): Promise<string> {
  const saltBytes = existingSalt
    ? existingSalt
    : Array.from(crypto.getRandomValues(new Uint8Array(12)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
  const encoded = new TextEncoder().encode(`${saltBytes}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${saltBytes}:${hex}`;
}

async function verifyLocalPassword(password: string, stored: string): Promise<boolean> {
  const [salt] = stored.split(':');
  if (!salt) return false;
  const candidate = await hashLocalPassword(password, salt);
  return candidate === stored;
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

export function useLiveOrders(options?: {
  onNewOrder?: (order: Order) => void;
  onOrderPinged?: (payload: { orderId: string; ping: CustomerPing; order: Order }) => void;
}) {
  const initialSeed = useRef<LiveAppState>(createSeedPlatformState()).current;

  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialSeed.restaurants);
  const [orders, setOrders] = useState<Order[]>(initialSeed.orders);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [isStaticMode, setIsStaticMode] = useState(false);

  // Auth session is ALWAYS held strictly in React JS memory (never localStorage/sessionStorage)
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [authStatusLoaded, setAuthStatusLoaded] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    restroAdminConfigured: false,
    superAdminConfigured: false,
    usingLocalFallback: false,
  });

  const authSessionRef = useRef<AuthSession | null>(authSession);
  authSessionRef.current = authSession;
  const isStaticModeRef = useRef(isStaticMode);
  isStaticModeRef.current = isStaticMode;

  const onNewOrderRef = useRef(options?.onNewOrder);
  const onOrderPingedRef = useRef(options?.onOrderPinged);
  onNewOrderRef.current = options?.onNewOrder;
  onOrderPingedRef.current = options?.onOrderPinged;

  const bcRef = useRef<BroadcastChannel | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authSessionRef.current?.token) {
      headers.Authorization = `Bearer ${authSessionRef.current.token}`;
    }
    return headers;
  }, []);

  const applyPublicOrAdminOrders = useCallback((rawOrders: Order[], signedIn: boolean): Order[] => {
    if (signedIn) return rawOrders;
    return rawOrders.map((o) => ({
      ...o,
      customerPhone: maskPhone(o.customerPhone),
    }));
  }, []);

  const upsertOrder = useCallback((incoming: Order) => {
    setOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === incoming.id);
      if (idx === -1) {
        return [incoming, ...prev];
      }
      const next = [...prev];
      next[idx] = incoming;
      return next;
    });
  }, []);

  const upsertRestaurant = useCallback((incoming: Restaurant) => {
    setRestaurants((prev) => {
      const idx = prev.findIndex((r) => r.id === incoming.id);
      if (idx === -1) {
        return [...prev, incoming];
      }
      const next = [...prev];
      next[idx] = incoming;
      return next;
    });
  }, []);

  const activateStaticFallback = useCallback(() => {
    isStaticModeRef.current = true;
    setIsStaticMode(true);
    setIsConnected(true);
    const localState = loadStaticState();
    setRestaurants(localState.restaurants);
    setOrders(applyPublicOrAdminOrders(localState.orders, Boolean(authSessionRef.current)));
    const rec = loadStaticAuthRecord();
    setAuthStatus({
      restroAdminConfigured: Boolean(rec.restroAdminHash),
      superAdminConfigured: Boolean(rec.superAdminHash),
      usingLocalFallback: true,
    });
    setAuthStatusLoaded(true);
    setIsLoading(false);
  }, [applyPublicOrAdminOrders]);

  const refreshAuthStatus = useCallback(async () => {
    if (isStaticModeRef.current) {
      const rec = loadStaticAuthRecord();
      setAuthStatus({
        restroAdminConfigured: Boolean(rec.restroAdminHash),
        superAdminConfigured: Boolean(rec.superAdminHash),
        usingLocalFallback: true,
      });
      setAuthStatusLoaded(true);
      return;
    }
    try {
      const authRes = await fetch('/api/auth/status', { cache: 'no-store' });
      if (!authRes.ok || !isJsonResponse(authRes)) {
        activateStaticFallback();
        return;
      }
      const statusData = (await authRes.json()) as AuthStatus;
      setAuthStatus(statusData);
      setAuthStatusLoaded(true);
    } catch {
      activateStaticFallback();
    }
  }, [activateStaticFallback]);

  const mutateStaticState = useCallback(
    (updater: (current: LiveAppState) => { nextState: LiveAppState; event?: ServerWsEvent }) => {
      const current = loadStaticState();
      const { nextState, event } = updater(current);
      saveStaticState(nextState);
      setRestaurants(nextState.restaurants);
      setOrders(applyPublicOrAdminOrders(nextState.orders, Boolean(authSessionRef.current)));
      if (event && bcRef.current) {
        try {
          bcRef.current.postMessage(event);
        } catch {
          // Ignore BroadcastChannel errors
        }
      }
      return nextState;
    },
    [applyPublicOrAdminOrders]
  );

  const fetchServerState = useCallback(
    async (explicitToken?: string) => {
      if (isStaticModeRef.current) {
        const localState = loadStaticState();
        setRestaurants(localState.restaurants);
        setOrders(
          applyPublicOrAdminOrders(localState.orders, Boolean(explicitToken || authSessionRef.current))
        );
        return;
      }

      try {
        const headers: Record<string, string> = {};
        const token = explicitToken ?? authSessionRef.current?.token;
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const [stateRes, authRes] = await Promise.all([
          fetch('/api/state', { headers, cache: 'no-store' }),
          fetch('/api/auth/status', { cache: 'no-store' }),
        ]);

        if (!stateRes.ok || !isJsonResponse(stateRes) || !authRes.ok || !isJsonResponse(authRes)) {
          activateStaticFallback();
          return;
        }

        const data = (await stateRes.json()) as LiveAppState;
        const statusData = (await authRes.json()) as AuthStatus;

        if (Array.isArray(data.restaurants) && data.restaurants.length > 0) {
          setRestaurants(data.restaurants);
        }
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
        setAuthStatus(statusData);
        setAuthStatusLoaded(true);
        setIsLoading(false);
      } catch {
        activateStaticFallback();
      }
    },
    [activateStaticFallback, applyPublicOrAdminOrders]
  );

  useEffect(() => {
    fetchServerState();

    // Cross-tab BroadcastChannel for Vercel static live sync
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        bcRef.current = bc;
        bc.onmessage = (ev: MessageEvent<ServerWsEvent>) => {
          if (!isStaticModeRef.current) return;
          const parsed = ev.data;
          const local = loadStaticState();
          setRestaurants(local.restaurants);
          setOrders(applyPublicOrAdminOrders(local.orders, Boolean(authSessionRef.current)));
          if (parsed?.type === 'order:created') {
            onNewOrderRef.current?.(parsed.payload);
          } else if (parsed?.type === 'order:pinged') {
            onOrderPingedRef.current?.(parsed.payload);
          }
        };
      } catch {
        // BroadcastChannel unsupported
      }
    }

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;
    let wsFailures = 0;

    const connect = () => {
      if (unmounted || isStaticModeRef.current) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        return;
      }

      ws.onopen = () => {
        wsFailures = 0;
        if (!unmounted) setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data as string) as ServerWsEvent;
          if (parsed.type === 'state:init') {
            if (authSessionRef.current) {
              // Keep full unmasked orders for signed-in admins
              fetchServerState();
              return;
            }
            if (parsed.payload.restaurants.length > 0) {
              setRestaurants(parsed.payload.restaurants);
            }
            setOrders(parsed.payload.orders);
            setIsLoading(false);
          } else if (parsed.type === 'order:created') {
            if (authSessionRef.current) {
              fetchServerState();
            } else {
              upsertOrder(parsed.payload);
            }
            onNewOrderRef.current?.(parsed.payload);
          } else if (parsed.type === 'order:updated') {
            if (authSessionRef.current) {
              fetchServerState();
            } else {
              upsertOrder(parsed.payload);
            }
          } else if (parsed.type === 'order:pinged') {
            if (authSessionRef.current) {
              fetchServerState();
            } else {
              upsertOrder(parsed.payload.order);
            }
            onOrderPingedRef.current?.(parsed.payload);
          } else if (
            parsed.type === 'restaurant:created' ||
            parsed.type === 'restaurant:updated'
          ) {
            upsertRestaurant(parsed.payload);
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        if (!unmounted && !isStaticModeRef.current) {
          setIsConnected(false);
          wsFailures += 1;
          if (wsFailures <= 5) {
            reconnectTimer = window.setTimeout(connect, 2500);
          }
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
      bcRef.current?.close();
      bcRef.current = null;
    };
  }, [applyPublicOrAdminOrders, fetchServerState, upsertOrder, upsertRestaurant]);

  // ── Auth Actions ───────────────────────────────────────────────────────
  const claimAdmin = useCallback(
    async (input: {
      role: AuthRole;
      password: string;
      restaurantId?: string;
    }): Promise<AuthSession> => {
      const password = input.password.trim();
      if (password.length < 6) {
        throw new Error('Choose a password with at least 6 characters.');
      }

      if (isStaticModeRef.current) {
        const rec = loadStaticAuthRecord();
        if (input.role === 'super_admin' && rec.superAdminHash) {
          throw new Error('Super Admin password is already set. Please sign in.');
        }
        if (input.role === 'restro_admin' && rec.restroAdminHash) {
          throw new Error('Restaurant Admin password is already set. Please sign in.');
        }
        const hashed = await hashLocalPassword(password);
        if (input.role === 'super_admin') {
          rec.superAdminHash = hashed;
        } else {
          rec.restroAdminHash = hashed;
        }
        saveStaticAuthRecord(rec);

        const localState = loadStaticState();
        const targetRestro =
          input.role === 'restro_admin'
            ? localState.restaurants.find((r) => r.id === input.restaurantId) ??
              localState.restaurants[0]
            : undefined;
        const session: AuthSession = {
          token: `local-${Date.now().toString(36)}`,
          role: input.role,
          restaurantId: targetRestro?.id,
          displayName:
            input.role === 'super_admin'
              ? 'Super Admin'
              : `${targetRestro?.name ?? 'Restaurant'} Admin`,
        };
        authSessionRef.current = session;
        setAuthSession(session);
        setAuthStatus({
          restroAdminConfigured: Boolean(rec.restroAdminHash),
          superAdminConfigured: Boolean(rec.superAdminHash),
          usingLocalFallback: true,
        });
        setOrders(localState.orders);
        return session;
      }

      const res = await fetch('/api/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!isJsonResponse(res)) {
        activateStaticFallback();
        return claimAdmin(input);
      }
      const data = (await res.json()) as AuthSession & { error?: string };
      if (!res.ok) {
        if (res.status === 409) {
          setAuthStatus((prev) => ({
            ...prev,
            restroAdminConfigured:
              input.role === 'restro_admin' ? true : prev.restroAdminConfigured,
            superAdminConfigured:
              input.role === 'super_admin' ? true : prev.superAdminConfigured,
          }));
        }
        throw new Error(data.error || 'Could not set admin password.');
      }
      authSessionRef.current = data;
      setAuthSession(data);
      setAuthStatus((prev) => ({
        ...prev,
        restroAdminConfigured:
          input.role === 'restro_admin' ? true : prev.restroAdminConfigured,
        superAdminConfigured:
          input.role === 'super_admin' ? true : prev.superAdminConfigured,
      }));
      await fetchServerState(data.token);
      return data;
    },
    [activateStaticFallback, fetchServerState]
  );

  const loginAdmin = useCallback(
    async (input: {
      role: AuthRole;
      password: string;
      restaurantId?: string;
    }): Promise<AuthSession> => {
      if (isStaticModeRef.current) {
        const rec = loadStaticAuthRecord();
        const stored =
          input.role === 'super_admin' ? rec.superAdminHash : rec.restroAdminHash;
        if (!stored) {
          throw new Error('Password not configured yet. Complete first-time setup.');
        }
        const ok = await verifyLocalPassword(input.password.trim(), stored);
        if (!ok) {
          throw new Error('Incorrect password. Please try again.');
        }
        const localState = loadStaticState();
        const targetRestro =
          input.role === 'restro_admin'
            ? localState.restaurants.find((r) => r.id === input.restaurantId) ??
              localState.restaurants[0]
            : undefined;
        const session: AuthSession = {
          token: `local-${Date.now().toString(36)}`,
          role: input.role,
          restaurantId: targetRestro?.id,
          displayName:
            input.role === 'super_admin'
              ? 'Super Admin'
              : `${targetRestro?.name ?? 'Restaurant'} Admin`,
        };
        authSessionRef.current = session;
        setAuthSession(session);
        setOrders(localState.orders);
        return session;
      }

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!isJsonResponse(res)) {
        activateStaticFallback();
        return loginAdmin(input);
      }
      const data = (await res.json()) as AuthSession & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Incorrect password.');
      }
      authSessionRef.current = data;
      setAuthSession(data);
      await fetchServerState(data.token);
      return data;
    },
    [activateStaticFallback, fetchServerState]
  );

  const logout = useCallback(() => {
    authSessionRef.current = null;
    setAuthSession(null);
    if (isStaticModeRef.current) {
      const localState = loadStaticState();
      setOrders(applyPublicOrAdminOrders(localState.orders, false));
    } else {
      fetchServerState('');
    }
  }, [applyPublicOrAdminOrders, fetchServerState]);

  // ── Customer Order History Lookup ──────────────────────────────────────
  const lookupOrdersByPhone = useCallback(async (phone: string): Promise<Order[]> => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7) {
      throw new Error('Enter at least 7 digits of your phone number.');
    }
    const last10 = digits.slice(-10);

    if (isStaticModeRef.current) {
      const localState = loadStaticState();
      return localState.orders.filter((o) => {
        const normalized = o.customerPhone.replace(/\D/g, '');
        return normalized.endsWith(last10) || normalized.includes(digits);
      });
    }

    try {
      const res = await fetch(`/api/orders/history?phone=${encodeURIComponent(digits)}`);
      if (!isJsonResponse(res)) {
        activateStaticFallback();
        const localState = loadStaticState();
        return localState.orders.filter((o) => o.customerPhone.replace(/\D/g, '').endsWith(last10));
      }
      const data = (await res.json()) as { orders?: Order[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not look up order history.');
      }
      return data.orders ?? [];
    } catch (err) {
      if (err instanceof Error && err.message.includes('digits')) throw err;
      const localState = loadStaticState();
      return localState.orders.filter((o) => o.customerPhone.replace(/\D/g, '').endsWith(last10));
    }
  }, [activateStaticFallback]);

  // ── Order Placement (Public — works on Node AND static Vercel!) ────────
  const createOrderLocal = useCallback(
    (input: CreateOrderInput): Order => {
      let createdOrder!: Order;
      mutateStaticState((current) => {
        const restaurant =
          current.restaurants.find((r) => r.id === input.restaurantId) ?? current.restaurants[0];
        const subtotal = roundMoney(
          input.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0)
        );
        const estimatedCost = roundMoney(
          input.items.reduce(
            (s, i) => s + (i.unitCost || Math.round(i.unitPrice * 0.4)) * i.quantity,
            0
          )
        );
        const tax = roundMoney(subtotal * restaurant.taxRate);
        const total = roundMoney(subtotal + tax);
        const tokenNumber = current.nextTokenNumber;

        createdOrder = {
          id: `ord-${tokenNumber}-${Date.now().toString(36)}`,
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          tokenNumber,
          status: 'placed',
          fulfillmentType: input.fulfillmentType,
          tableNumber: input.fulfillmentType === 'dine_in' ? input.tableNumber : undefined,
          customerName: input.customerName.trim().slice(0, 80),
          customerPhone: input.customerPhone.trim().slice(0, 24),
          paymentMethod: input.paymentMethod,
          paymentStatus: input.paymentMethod === 'counter' ? 'pay_at_counter' : 'paid',
          items: input.items,
          estimatedMinutes: computeEstimatedMinutes(input.items, restaurant.estimatedPrepMinutes),
          subtotal,
          tax,
          total,
          estimatedCost,
          createdAt: new Date().toISOString(),
          pings: [],
        };

        return {
          nextState: {
            ...current,
            orders: [createdOrder, ...current.orders].slice(0, 500),
            nextTokenNumber: tokenNumber + 1,
          },
          event: { type: 'order:created', payload: createdOrder },
        };
      });

      // Keep unmasked copy in current session for the placing customer
      upsertOrder(createdOrder);
      onNewOrderRef.current?.(createdOrder);
      return createdOrder;
    },
    [mutateStaticState, upsertOrder]
  );

  const createOrder = useCallback(
    async (input: CreateOrderInput): Promise<Order> => {
      if (isStaticModeRef.current) {
        return createOrderLocal(input);
      }

      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (!isJsonResponse(res) || res.status === 404 || res.status === 405) {
          activateStaticFallback();
          return createOrderLocal(input);
        }
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Could not place your order.');
        }
        const created = (await res.json()) as Order;
        upsertOrder(created);
        return created;
      } catch (err) {
        if (err instanceof TypeError) {
          activateStaticFallback();
          return createOrderLocal(input);
        }
        throw err;
      }
    },
    [activateStaticFallback, createOrderLocal, upsertOrder]
  );

  // ── Protected Kitchen & Admin Mutations ────────────────────────────────
  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus): Promise<Order> => {
      if (isStaticModeRef.current) {
        if (!authSessionRef.current) {
          throw new Error('Please log in as Restaurant Admin to update kitchen orders.');
        }
        let updatedOrder!: Order;
        mutateStaticState((current) => {
          const idx = current.orders.findIndex((o) => o.id === orderId);
          if (idx === -1) throw new Error('Order not found.');
          const existing = current.orders[idx];
          const nowIso = new Date().toISOString();
          updatedOrder = {
            ...existing,
            status,
            preparingAt: status === 'preparing' ? existing.preparingAt ?? nowIso : existing.preparingAt,
            readyAt: status === 'ready' ? existing.readyAt ?? nowIso : existing.readyAt,
            completedAt: status === 'completed' ? nowIso : existing.completedAt,
          };
          let autoPing: CustomerPing | null = null;
          if (status === 'ready' && existing.status !== 'ready') {
            autoPing = {
              id: `ping-${Date.now().toString(36)}`,
              message: buildReadyMessage(updatedOrder),
              sentAt: nowIso,
              channel: 'screen',
            };
            updatedOrder.pings = [autoPing, ...updatedOrder.pings];
          }
          const nextOrders = [...current.orders];
          nextOrders[idx] = updatedOrder;
          return {
            nextState: { ...current, orders: nextOrders },
            event: autoPing
              ? {
                  type: 'order:pinged',
                  payload: { orderId: updatedOrder.id, ping: autoPing, order: updatedOrder },
                }
              : { type: 'order:updated', payload: updatedOrder },
          };
        });
        return updatedOrder;
      }

      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not update order status.');
      }
      const updated = (await res.json()) as Order;
      upsertOrder(updated);
      return updated;
    },
    [authHeaders, mutateStaticState, upsertOrder]
  );

  const pingCustomer = useCallback(
    async (
      orderId: string,
      payload?: { message?: string; channel?: 'screen' | 'whatsapp' | 'sms' }
    ): Promise<{ ping: CustomerPing; order: Order }> => {
      if (isStaticModeRef.current) {
        if (!authSessionRef.current) {
          throw new Error('Please log in to ping customers.');
        }
        let result!: { ping: CustomerPing; order: Order };
        mutateStaticState((current) => {
          const idx = current.orders.findIndex((o) => o.id === orderId);
          if (idx === -1) throw new Error('Order not found.');
          const existing = current.orders[idx];
          const ping: CustomerPing = {
            id: `ping-${Date.now().toString(36)}`,
            message: payload?.message?.trim() || buildReadyMessage(existing),
            sentAt: new Date().toISOString(),
            channel: payload?.channel ?? 'screen',
          };
          const updated: Order = { ...existing, pings: [ping, ...existing.pings] };
          const nextOrders = [...current.orders];
          nextOrders[idx] = updated;
          result = { ping, order: updated };
          return {
            nextState: { ...current, orders: nextOrders },
            event: { type: 'order:pinged', payload: { orderId: updated.id, ping, order: updated } },
          };
        });
        onOrderPingedRef.current?.({ orderId, ping: result.ping, order: result.order });
        return result;
      }

      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/ping`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload ?? {}),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not send customer ping.');
      }
      const data = (await res.json()) as { ping: CustomerPing; order: Order };
      upsertOrder(data.order);
      return data;
    },
    [authHeaders, mutateStaticState, upsertOrder]
  );

  const createRestaurant = useCallback(
    async (input: CreateRestaurantInput): Promise<Restaurant> => {
      if (isStaticModeRef.current) {
        if (authSessionRef.current?.role !== 'super_admin') {
          throw new Error('Super Admin access required.');
        }
        let created!: Restaurant;
        mutateStaticState((current) => {
          created = {
            id: slugify(input.name),
            name: input.name.trim(),
            subtitle:
              input.subtitle?.trim() || 'Freshly prepared Indian kitchen · Live QR Ordering',
            venueMode: input.venueMode,
            currencySymbol: '₹',
            taxRate: 0,
            estimatedPrepMinutes: input.estimatedPrepMinutes ?? 10,
            address: input.address?.trim() || 'New Delhi, India',
            phoneNumbers: input.phone?.trim() ? [input.phone.trim()] : [],
            ownerName: input.ownerName?.trim() || 'Outlet Owner',
            ownerPhone: input.ownerPhone?.trim() || input.phone?.trim() || '—',
            chefName: input.chefName?.trim() || 'Head Kitchen Chef',
            chefSpecialty:
              input.chefSpecialty?.trim() || 'Fresh Indian Tawa & Street Kitchen Specialist',
            kitchenHygieneNote: 'Open Hygienic Kitchen · Prepared Fresh on Order',
            isActive: true,
            createdAt: new Date().toISOString(),
            menu: [],
            expenses: [],
          };
          return {
            nextState: { ...current, restaurants: [...current.restaurants, created] },
            event: { type: 'restaurant:created', payload: created },
          };
        });
        return created;
      }

      const res = await fetch('/api/restaurants', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not create restaurant.');
      }
      const created = (await res.json()) as Restaurant;
      upsertRestaurant(created);
      return created;
    },
    [authHeaders, mutateStaticState, upsertRestaurant]
  );

  const updateRestaurant = useCallback(
    async (restaurantId: string, patch: Partial<Restaurant>): Promise<Restaurant> => {
      if (isStaticModeRef.current) {
        if (!authSessionRef.current) throw new Error('Authentication required.');
        let updated!: Restaurant;
        mutateStaticState((current) => {
          const idx = current.restaurants.findIndex((r) => r.id === restaurantId);
          if (idx === -1) throw new Error('Restaurant not found.');
          updated = { ...current.restaurants[idx], ...patch };
          const nextRestaurants = [...current.restaurants];
          nextRestaurants[idx] = updated;
          return {
            nextState: { ...current, restaurants: nextRestaurants },
            event: { type: 'restaurant:updated', payload: updated },
          };
        });
        return updated;
      }

      const res = await fetch(`/api/restaurants/${encodeURIComponent(restaurantId)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not save restaurant settings.');
      }
      const updated = (await res.json()) as Restaurant;
      upsertRestaurant(updated);
      return updated;
    },
    [authHeaders, mutateStaticState, upsertRestaurant]
  );

  const addDish = useCallback(
    async (restaurantId: string, input: AddDishInput): Promise<Restaurant> => {
      if (isStaticModeRef.current) {
        if (!authSessionRef.current) throw new Error('Authentication required.');
        let updated!: Restaurant;
        mutateStaticState((current) => {
          const idx = current.restaurants.findIndex((r) => r.id === restaurantId);
          if (idx === -1) throw new Error('Restaurant not found.');
          const newDish: MenuItem = {
            id: `dish-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            name: input.name.trim(),
            category: input.category.trim() || 'Specials',
            description: input.description.trim() || 'Freshly prepared to order.',
            price: roundMoney(input.price),
            costPrice: roundMoney(input.costPrice || Math.round(input.price * 0.4)),
            prepMinutes: Math.max(1, Math.round(input.prepMinutes || 10)),
            spiceLevel: input.spiceLevel,
            isVeg: input.isVeg,
            isAvailable: true,
            image: input.image || '/assets/dishes/special.jpg',
            modifiers: buildStandardModifiers(input.spiceLevel, input.includeDesiGheeOption),
          };
          updated = {
            ...current.restaurants[idx],
            menu: [newDish, ...current.restaurants[idx].menu],
          };
          const nextRestaurants = [...current.restaurants];
          nextRestaurants[idx] = updated;
          return {
            nextState: { ...current, restaurants: nextRestaurants },
            event: { type: 'restaurant:updated', payload: updated },
          };
        });
        return updated;
      }

      const res = await fetch(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not add dish.');
      }
      const data = (await res.json()) as { dish: MenuItem; restaurant: Restaurant };
      upsertRestaurant(data.restaurant);
      return data.restaurant;
    },
    [authHeaders, mutateStaticState, upsertRestaurant]
  );

  const updateDish = useCallback(
    async (
      restaurantId: string,
      itemId: string,
      patch: Partial<MenuItem>
    ): Promise<Restaurant> => {
      if (isStaticModeRef.current) {
        if (!authSessionRef.current) throw new Error('Authentication required.');
        let updated!: Restaurant;
        mutateStaticState((current) => {
          const idx = current.restaurants.findIndex((r) => r.id === restaurantId);
          if (idx === -1) throw new Error('Restaurant not found.');
          const restro = current.restaurants[idx];
          const nextMenu = restro.menu.map((m) => (m.id === itemId ? { ...m, ...patch } : m));
          updated = { ...restro, menu: nextMenu };
          const nextRestaurants = [...current.restaurants];
          nextRestaurants[idx] = updated;
          return {
            nextState: { ...current, restaurants: nextRestaurants },
            event: { type: 'restaurant:updated', payload: updated },
          };
        });
        return updated;
      }

      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(restaurantId)}/menu/${encodeURIComponent(itemId)}`,
        {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify(patch),
        }
      );
      if (!res.ok) {
        throw new Error('Could not update dish.');
      }
      const data = (await res.json()) as { dish: MenuItem; restaurant: Restaurant };
      upsertRestaurant(data.restaurant);
      return data.restaurant;
    },
    [authHeaders, mutateStaticState, upsertRestaurant]
  );

  const deleteDish = useCallback(
    async (restaurantId: string, itemId: string): Promise<Restaurant> => {
      if (isStaticModeRef.current) {
        if (!authSessionRef.current) throw new Error('Authentication required.');
        let updated!: Restaurant;
        mutateStaticState((current) => {
          const idx = current.restaurants.findIndex((r) => r.id === restaurantId);
          if (idx === -1) throw new Error('Restaurant not found.');
          const restro = current.restaurants[idx];
          updated = { ...restro, menu: restro.menu.filter((m) => m.id !== itemId) };
          const nextRestaurants = [...current.restaurants];
          nextRestaurants[idx] = updated;
          return {
            nextState: { ...current, restaurants: nextRestaurants },
            event: { type: 'restaurant:updated', payload: updated },
          };
        });
        return updated;
      }

      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(restaurantId)}/menu/${encodeURIComponent(itemId)}`,
        { method: 'DELETE', headers: authHeaders() }
      );
      if (!res.ok) {
        throw new Error('Could not delete dish.');
      }
      const updated = (await res.json()) as Restaurant;
      upsertRestaurant(updated);
      return updated;
    },
    [authHeaders, mutateStaticState, upsertRestaurant]
  );

  const addExpense = useCallback(
    async (
      restaurantId: string,
      input: { category: ExpenseCategory; description: string; amount: number }
    ): Promise<Restaurant> => {
      if (isStaticModeRef.current) {
        if (!authSessionRef.current) throw new Error('Authentication required.');
        let updated!: Restaurant;
        mutateStaticState((current) => {
          const idx = current.restaurants.findIndex((r) => r.id === restaurantId);
          if (idx === -1) throw new Error('Restaurant not found.');
          const expense: DailyExpense = {
            id: `exp-${Date.now().toString(36)}`,
            restaurantId,
            category: input.category,
            description: input.description.trim() || input.category,
            amount: roundMoney(input.amount),
            createdAt: new Date().toISOString(),
          };
          updated = {
            ...current.restaurants[idx],
            expenses: [expense, ...current.restaurants[idx].expenses],
          };
          const nextRestaurants = [...current.restaurants];
          nextRestaurants[idx] = updated;
          return {
            nextState: { ...current, restaurants: nextRestaurants },
            event: { type: 'restaurant:updated', payload: updated },
          };
        });
        return updated;
      }

      const res = await fetch(`/api/restaurants/${encodeURIComponent(restaurantId)}/expenses`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not add expense.');
      }
      const data = (await res.json()) as { restaurant: Restaurant };
      upsertRestaurant(data.restaurant);
      return data.restaurant;
    },
    [authHeaders, mutateStaticState, upsertRestaurant]
  );

  const deleteExpense = useCallback(
    async (restaurantId: string, expenseId: string): Promise<Restaurant> => {
      if (isStaticModeRef.current) {
        if (!authSessionRef.current) throw new Error('Authentication required.');
        let updated!: Restaurant;
        mutateStaticState((current) => {
          const idx = current.restaurants.findIndex((r) => r.id === restaurantId);
          if (idx === -1) throw new Error('Restaurant not found.');
          const restro = current.restaurants[idx];
          updated = {
            ...restro,
            expenses: restro.expenses.filter((e) => e.id !== expenseId),
          };
          const nextRestaurants = [...current.restaurants];
          nextRestaurants[idx] = updated;
          return {
            nextState: { ...current, restaurants: nextRestaurants },
            event: { type: 'restaurant:updated', payload: updated },
          };
        });
        return updated;
      }

      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(restaurantId)}/expenses/${encodeURIComponent(
          expenseId
        )}`,
        { method: 'DELETE', headers: authHeaders() }
      );
      if (!res.ok) {
        throw new Error('Could not remove expense.');
      }
      const updated = (await res.json()) as Restaurant;
      upsertRestaurant(updated);
      return updated;
    },
    [authHeaders, mutateStaticState, upsertRestaurant]
  );

  return {
    restaurants,
    orders,
    isLoading,
    isConnected,
    isStaticMode,
    authSession,
    authStatus,
    authStatusLoaded,
    refreshAuthStatus,
    claimAdmin,
    loginAdmin,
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
