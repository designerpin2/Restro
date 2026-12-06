import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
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
} from './src/types/order.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'swad41-state.json');

const DEFAULT_SETTINGS: VenueSettings = {
  venueName: 'Swad 41',
  venueSubtitle: 'Taste That Stays With You · Pure Eggs. Pure Goodness.',
  venueMode: 'hybrid',
  currencySymbol: '₹',
  taxRate: 0,
  estimatedPrepMinutes: 10,
  address: 'E2/1A, Mangal Bazar Chowk, Near Lucky Garden, Shiv Ram Park, Nangloi, New Delhi - 110041',
  phoneNumbers: ['8368256768', '9891864766', '7428502065'],
};

function createSeedOrders(): Order[] {
  const now = Date.now();
  return [
    {
      id: 'ord-seed-101',
      tokenNumber: 101,
      status: 'preparing',
      fulfillmentType: 'dine_in',
      tableNumber: '3',
      customerName: 'Rahul Sharma',
      customerPhone: '+91 98110 45231',
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      items: [
        {
          cartItemId: 'seed-item-1',
          menuItemId: 'butter-kulcha-omelette',
          name: 'Butter Kulcha Omelette',
          basePrice: 140,
          unitPrice: 160,
          prepMinutes: 9,
          quantity: 1,
          selectedModifiers: [
            {
              groupId: 'cooking-medium',
              groupName: 'Cooking Style',
              optionId: 'desi-ghee',
              optionLabel: 'Prepared in Pure Desi Ghee',
              priceDelta: 20,
            },
            {
              groupId: 'spice-level',
              groupName: 'Spicy Level',
              optionId: 'medium',
              optionLabel: 'Medium Spicy',
              priceDelta: 0,
            },
          ],
          specialInstructions: 'Extra crispy kulcha',
        },
        {
          cartItemId: 'seed-item-2',
          menuItemId: 'butter-masala-bhurji',
          name: 'Butter Masala Bhurji',
          basePrice: 110,
          unitPrice: 120,
          prepMinutes: 8,
          quantity: 1,
          selectedModifiers: [
            {
              groupId: 'addons',
              groupName: 'Extra Add-ons',
              optionId: 'bread-2pcs',
              optionLabel: 'Bread (2 pcs)',
              priceDelta: 10,
            },
          ],
          specialInstructions: '',
        },
      ],
      estimatedMinutes: 11,
      subtotal: 280,
      tax: 0,
      total: 280,
      createdAt: new Date(now - 5 * 60 * 1000).toISOString(),
      preparingAt: new Date(now - 3 * 60 * 1000).toISOString(),
      pings: [],
    },
    {
      id: 'ord-seed-102',
      tokenNumber: 102,
      status: 'placed',
      fulfillmentType: 'street_queue',
      customerName: 'Ananya Verma',
      customerPhone: '+91 98712 33094',
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      items: [
        {
          cartItemId: 'seed-item-3',
          menuItemId: 'double-egg-noodle-roll',
          name: 'Double Egg Noodle Roll',
          basePrice: 70,
          unitPrice: 70,
          prepMinutes: 8,
          quantity: 2,
          selectedModifiers: [
            {
              groupId: 'spice-level',
              groupName: 'Spicy Level',
              optionId: 'spicy',
              optionLabel: 'Extra Spicy',
              priceDelta: 0,
            },
          ],
          specialInstructions: 'Pack mint mayo separately',
        },
        {
          cartItemId: 'seed-item-4',
          menuItemId: 'addon-mint-mayonese',
          name: 'Mint Mayonnaise',
          basePrice: 20,
          unitPrice: 20,
          prepMinutes: 1,
          quantity: 1,
          selectedModifiers: [],
          specialInstructions: '',
        },
      ],
      estimatedMinutes: 12,
      subtotal: 160,
      tax: 0,
      total: 160,
      createdAt: new Date(now - 2 * 60 * 1000).toISOString(),
      pings: [],
    },
  ];
}

function loadState(): LiveAppState {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as LiveAppState;
      if (parsed && Array.isArray(parsed.orders) && parsed.settings) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load saved Swad 41 state, initializing defaults:', err);
  }
  return {
    settings: { ...DEFAULT_SETTINGS },
    orders: createSeedOrders(),
    nextTokenNumber: 103,
  };
}

let appState: LiveAppState = loadState();

function persistState(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(appState, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist state:', err);
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatPickupDestination(order: Order): string {
  if (order.fulfillmentType === 'dine_in' && order.tableNumber) {
    return `Table ${order.tableNumber}`;
  }
  if (order.fulfillmentType === 'takeaway') {
    return 'the takeaway counter';
  }
  return 'the pickup counter';
}

function buildReadyMessage(order: Order, venueName: string): string {
  if (order.fulfillmentType === 'dine_in' && order.tableNumber) {
    return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${venueName} is ready and on its way to Table ${order.tableNumber}!`;
  }
  return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${venueName} is ready! You can pick it up from ${formatPickupDestination(order)}.`;
}

function computeEstimatedMinutes(items: CartItem[], fallback: number): number {
  if (items.length === 0) return fallback;
  const maxItem = items.reduce((max, i) => Math.max(max, i.prepMinutes || 8), 0);
  const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
  const overhead = Math.min(12, Math.max(0, totalQty - 1) * 2);
  return Math.max(4, maxItem + overhead);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcast(event: ServerWsEvent) {
    const payload = JSON.stringify(event);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }

  wss.on('connection', (ws) => {
    const initEvent: ServerWsEvent = {
      type: 'state:init',
      payload: appState,
    };
    ws.send(JSON.stringify(initEvent));
  });

  app.get('/api/state', (_req, res) => {
    res.json(appState);
  });

  app.get('/api/orders/:id', (req, res) => {
    const order = appState.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    res.json(order);
  });

  app.post('/api/orders', (req, res) => {
    const body = req.body as {
      fulfillmentType?: FulfillmentType;
      tableNumber?: string;
      customerName?: string;
      customerPhone?: string;
      paymentMethod?: PaymentMethod;
      items?: CartItem[];
    };

    const customerName = String(body.customerName ?? '').trim();
    const customerPhone = String(body.customerPhone ?? '').trim();
    const fulfillmentType: FulfillmentType =
      body.fulfillmentType === 'dine_in' ||
      body.fulfillmentType === 'takeaway' ||
      body.fulfillmentType === 'street_queue'
        ? body.fulfillmentType
        : 'street_queue';
    const paymentMethod: PaymentMethod =
      body.paymentMethod === 'upi' ||
      body.paymentMethod === 'card' ||
      body.paymentMethod === 'counter'
        ? body.paymentMethod
        : 'upi';

    if (!customerName) {
      res.status(400).json({ error: 'Customer name is required.' });
      return;
    }
    if (!customerPhone || customerPhone.replace(/\D/g, '').length < 7) {
      res.status(400).json({ error: 'A valid phone number is required so the kitchen can ping you.' });
      return;
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({ error: 'At least one item is required.' });
      return;
    }

    const tableNumber =
      fulfillmentType === 'dine_in' ? String(body.tableNumber ?? '').trim().slice(0, 12) : undefined;
    if (fulfillmentType === 'dine_in' && !tableNumber) {
      res.status(400).json({ error: 'Table number is required for dine-in orders.' });
      return;
    }

    const sanitizedItems: CartItem[] = body.items.map((item, idx) => {
      const qty = Math.max(1, Math.min(25, Math.floor(Number(item.quantity) || 1)));
      const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
      const prepMinutes = Math.max(1, Math.min(45, Math.floor(Number(item.prepMinutes) || 8)));
      return {
        cartItemId: String(item.cartItemId || `item-${Date.now()}-${idx}`),
        menuItemId: String(item.menuItemId || ''),
        name: String(item.name || 'Menu Item').slice(0, 120),
        basePrice: Math.max(0, Number(item.basePrice) || unitPrice),
        unitPrice,
        prepMinutes,
        quantity: qty,
        selectedModifiers: Array.isArray(item.selectedModifiers) ? item.selectedModifiers : [],
        specialInstructions: String(item.specialInstructions ?? '').trim().slice(0, 200),
      };
    });

    const subtotal = roundMoney(
      sanitizedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
    );
    const tax = roundMoney(subtotal * appState.settings.taxRate);
    const total = roundMoney(subtotal + tax);
    const estimatedMinutes = computeEstimatedMinutes(
      sanitizedItems,
      appState.settings.estimatedPrepMinutes
    );

    const tokenNumber = appState.nextTokenNumber;
    appState.nextTokenNumber += 1;

    const newOrder: Order = {
      id: `ord-${tokenNumber}-${Date.now().toString(36)}`,
      tokenNumber,
      status: 'placed',
      fulfillmentType,
      tableNumber,
      customerName: customerName.slice(0, 80),
      customerPhone: customerPhone.slice(0, 24),
      paymentMethod,
      paymentStatus: paymentMethod === 'counter' ? 'pay_at_counter' : 'paid',
      items: sanitizedItems,
      estimatedMinutes,
      subtotal,
      tax,
      total,
      createdAt: new Date().toISOString(),
      pings: [],
    };

    appState.orders = [newOrder, ...appState.orders].slice(0, 100);
    persistState();
    broadcast({ type: 'order:created', payload: newOrder });

    res.status(201).json(newOrder);
  });

  app.patch('/api/orders/:id/status', (req, res) => {
    const { status } = req.body as { status?: OrderStatus };
    const validStatuses: OrderStatus[] = ['placed', 'preparing', 'ready', 'completed'];
    if (!status || !validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    const index = appState.orders.findIndex((o) => o.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const existing = appState.orders[index];
    const nowIso = new Date().toISOString();
    const updated: Order = {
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
        message: buildReadyMessage(updated, appState.settings.venueName),
        sentAt: nowIso,
        channel: 'screen',
      };
      updated.pings = [autoPing, ...updated.pings];
    }

    appState.orders[index] = updated;
    persistState();

    broadcast({ type: 'order:updated', payload: updated });
    if (autoPing) {
      broadcast({
        type: 'order:pinged',
        payload: { orderId: updated.id, ping: autoPing, order: updated },
      });
    }

    res.json(updated);
  });

  app.post('/api/orders/:id/ping', (req, res) => {
    const body = req.body as { message?: string; channel?: 'screen' | 'whatsapp' | 'sms' };
    const index = appState.orders.findIndex((o) => o.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const existing = appState.orders[index];
    const message =
      String(body.message ?? '').trim().slice(0, 260) ||
      buildReadyMessage(existing, appState.settings.venueName);
    const channel =
      body.channel === 'whatsapp' || body.channel === 'sms' ? body.channel : 'screen';

    const ping: CustomerPing = {
      id: `ping-${Date.now().toString(36)}`,
      message,
      sentAt: new Date().toISOString(),
      channel,
    };

    const updated: Order = {
      ...existing,
      pings: [ping, ...existing.pings],
    };

    appState.orders[index] = updated;
    persistState();

    broadcast({
      type: 'order:pinged',
      payload: { orderId: updated.id, ping, order: updated },
    });

    res.json({ ping, order: updated });
  });

  app.patch('/api/settings', (req, res) => {
    const body = req.body as Partial<VenueSettings>;
    const updatedSettings: VenueSettings = {
      ...appState.settings,
      venueName:
        typeof body.venueName === 'string' && body.venueName.trim()
          ? body.venueName.trim().slice(0, 80)
          : appState.settings.venueName,
      venueSubtitle:
        typeof body.venueSubtitle === 'string' && body.venueSubtitle.trim()
          ? body.venueSubtitle.trim().slice(0, 120)
          : appState.settings.venueSubtitle,
      venueMode:
        body.venueMode === 'hybrid' || body.venueMode === 'street_counter'
          ? body.venueMode
          : appState.settings.venueMode,
      estimatedPrepMinutes:
        typeof body.estimatedPrepMinutes === 'number' &&
        body.estimatedPrepMinutes >= 2 &&
        body.estimatedPrepMinutes <= 45
          ? Math.round(body.estimatedPrepMinutes)
          : appState.settings.estimatedPrepMinutes,
    };

    appState.settings = updatedSettings;
    persistState();
    broadcast({ type: 'settings:updated', payload: updatedSettings });
    res.json(updatedSettings);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Swad 41 QR Ordering Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
