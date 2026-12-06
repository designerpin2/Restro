import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CartItem,
  CustomerPing,
  FulfillmentType,
  LiveAppState,
  Order,
  OrderStatus,
  PaymentMethod,
  ServerWsEvent,
  VenueSettings,
} from '../types/order';

const FALLBACK_SETTINGS: VenueSettings = {
  venueName: 'Swad 41',
  venueSubtitle: 'Taste That Stays With You · Pure Eggs. Pure Goodness.',
  venueMode: 'hybrid',
  currencySymbol: '₹',
  taxRate: 0,
  estimatedPrepMinutes: 10,
  address: 'E2/1A, Mangal Bazar Chowk, Near Lucky Garden, Shiv Ram Park, Nangloi, New Delhi - 110041',
  phoneNumbers: ['8368256768', '9891864766', '7428502065'],
};

interface CreateOrderInput {
  fulfillmentType: FulfillmentType;
  tableNumber?: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  items: CartItem[];
}

export function useLiveOrders(options?: {
  onNewOrder?: (order: Order) => void;
  onOrderPinged?: (payload: { orderId: string; ping: CustomerPing; order: Order }) => void;
}) {
  const [settings, setSettings] = useState<VenueSettings>(FALLBACK_SETTINGS);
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

  const fetchInitialState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = (await res.json()) as LiveAppState;
      setSettings(data.settings);
      setOrders(data.orders);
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
            setSettings(parsed.payload.settings);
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
          } else if (parsed.type === 'settings:updated') {
            setSettings(parsed.payload);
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
  }, [fetchInitialState, upsertOrder]);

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

  const updateSettings = useCallback(async (patch: Partial<VenueSettings>) => {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      throw new Error('Could not save venue settings.');
    }
    const updated = (await res.json()) as VenueSettings;
    setSettings(updated);
    return updated;
  }, []);

  return {
    settings,
    orders,
    isLoading,
    isConnected,
    createOrder,
    updateOrderStatus,
    pingCustomer,
    updateSettings,
  };
}
