import { useCallback, useEffect, useRef, useState } from 'react';
import { SWAD41_MENU_ITEMS } from '../data/menu';
import type {
  CartItem,
  CustomerPing,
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

const FALLBACK_RESTAURANT: Restaurant = {
  id: 'swad-41',
  name: 'Swad 41',
  subtitle: 'Taste That Stays With You · Pure Eggs. Pure Goodness.',
  venueMode: 'hybrid',
  currencySymbol: '₹',
  taxRate: 0,
  estimatedPrepMinutes: 10,
  address:
    'E2/1A, Mangal Bazar Chowk, Near Lucky Garden, Shiv Ram Park, Nangloi, New Delhi - 110041',
  phoneNumbers: ['8368256768', '9891864766', '7428502065'],
  isActive: true,
  createdAt: new Date().toISOString(),
  menu: SWAD41_MENU_ITEMS,
  expenses: [],
};

interface CreateOrderInput {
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

export function useLiveOrders(options?: {
  onNewOrder?: (order: Order) => void;
  onOrderPinged?: (payload: { orderId: string; ping: CustomerPing; order: Order }) => void;
}) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([FALLBACK_RESTAURANT]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);

  const onNewOrderRef = useRef(options?.onNewOrder);
  const onOrderPingedRef = useRef(options?.onOrderPinged);
  onNewOrderRef.current = options?.onNewOrder;
  onOrderPingedRef.current = options?.onOrderPinged;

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

  const fetchInitialState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = (await res.json()) as LiveAppState;
      if (Array.isArray(data.restaurants) && data.restaurants.length > 0) {
        setRestaurants(data.restaurants);
      }
      if (Array.isArray(data.orders)) {
        setOrders(data.orders);
      }
    } catch {
      // Retry via WebSocket
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialState();

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        reconnectTimer = window.setTimeout(connect, 2500);
        return;
      }

      ws.onopen = () => {
        if (!unmounted) {
          setIsConnected(true);
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data as string) as ServerWsEvent;
          if (parsed.type === 'state:init') {
            if (parsed.payload.restaurants.length > 0) {
              setRestaurants(parsed.payload.restaurants);
            }
            setOrders(parsed.payload.orders);
            setIsLoading(false);
          } else if (parsed.type === 'order:created') {
            upsertOrder(parsed.payload);
            onNewOrderRef.current?.(parsed.payload);
          } else if (parsed.type === 'order:updated') {
            upsertOrder(parsed.payload);
          } else if (parsed.type === 'order:pinged') {
            upsertOrder(parsed.payload.order);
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
        if (!unmounted) {
          setIsConnected(false);
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      ws?.close();
    };
  }, [fetchInitialState, upsertOrder, upsertRestaurant]);

  const createOrder = useCallback(
    async (input: CreateOrderInput): Promise<Order> => {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not place your order.');
      }
      const created = (await res.json()) as Order;
      upsertOrder(created);
      return created;
    },
    [upsertOrder]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus): Promise<Order> => {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        throw new Error('Could not update order status.');
      }
      const updated = (await res.json()) as Order;
      upsertOrder(updated);
      return updated;
    },
    [upsertOrder]
  );

  const pingCustomer = useCallback(
    async (
      orderId: string,
      payload?: { message?: string; channel?: 'screen' | 'whatsapp' | 'sms' }
    ): Promise<{ ping: CustomerPing; order: Order }> => {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/ping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload ?? {}),
      });
      if (!res.ok) {
        throw new Error('Could not send customer ping.');
      }
      const data = (await res.json()) as { ping: CustomerPing; order: Order };
      upsertOrder(data.order);
      return data;
    },
    [upsertOrder]
  );

  const createRestaurant = useCallback(
    async (input: CreateRestaurantInput): Promise<Restaurant> => {
      const res = await fetch('/api/restaurants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
    [upsertRestaurant]
  );

  const updateRestaurant = useCallback(
    async (restaurantId: string, patch: Partial<Restaurant>): Promise<Restaurant> => {
      const res = await fetch(`/api/restaurants/${encodeURIComponent(restaurantId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        throw new Error('Could not save restaurant settings.');
      }
      const updated = (await res.json()) as Restaurant;
      upsertRestaurant(updated);
      return updated;
    },
    [upsertRestaurant]
  );

  const addDish = useCallback(
    async (restaurantId: string, input: AddDishInput): Promise<Restaurant> => {
      const res = await fetch(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
    [upsertRestaurant]
  );

  const updateDish = useCallback(
    async (
      restaurantId: string,
      itemId: string,
      patch: Partial<MenuItem>
    ): Promise<Restaurant> => {
      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(restaurantId)}/menu/${encodeURIComponent(itemId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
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
    [upsertRestaurant]
  );

  const deleteDish = useCallback(
    async (restaurantId: string, itemId: string): Promise<Restaurant> => {
      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(restaurantId)}/menu/${encodeURIComponent(itemId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        throw new Error('Could not delete dish.');
      }
      const updated = (await res.json()) as Restaurant;
      upsertRestaurant(updated);
      return updated;
    },
    [upsertRestaurant]
  );

  const addExpense = useCallback(
    async (
      restaurantId: string,
      input: { category: ExpenseCategory; description: string; amount: number }
    ): Promise<Restaurant> => {
      const res = await fetch(`/api/restaurants/${encodeURIComponent(restaurantId)}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
    [upsertRestaurant]
  );

  const deleteExpense = useCallback(
    async (restaurantId: string, expenseId: string): Promise<Restaurant> => {
      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(restaurantId)}/expenses/${encodeURIComponent(
          expenseId
        )}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        throw new Error('Could not remove expense.');
      }
      const updated = (await res.json()) as Restaurant;
      upsertRestaurant(updated);
      return updated;
    },
    [upsertRestaurant]
  );

  return {
    restaurants,
    orders,
    isLoading,
    isConnected,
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
