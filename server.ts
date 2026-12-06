import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  SECOND_RESTAURANT_MENU_ITEMS,
  SWAD41_MENU_ITEMS,
  buildStandardModifiers,
} from './src/data/menu.ts';
import type {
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
} from './src/types/order.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'swad41-platform.json');

function createSeedState(): LiveAppState {
  const now = Date.now();
  const swadId = 'swad-41';
  const streetId = 'delhi-tawa-express';

  const restaurants: Restaurant[] = [
    {
      id: swadId,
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
      createdAt: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
      menu: SWAD41_MENU_ITEMS,
      expenses: [
        {
          id: 'exp-swad-1',
          restaurantId: swadId,
          category: 'Raw Ingredients',
          description: 'Farm eggs crate, Amul butter, paneer & vegetables',
          amount: 1450,
          createdAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
        },
        {
          id: 'exp-swad-2',
          restaurantId: swadId,
          category: 'Gas & Utilities',
          description: 'Commercial LPG cylinder share & electricity',
          amount: 420,
          createdAt: new Date(now - 4 * 60 * 60 * 1000).toISOString(),
        },
        {
          id: 'exp-swad-3',
          restaurantId: swadId,
          category: 'Packaging',
          description: 'Foil rolls, takeaway boxes & paper bags',
          amount: 280,
          createdAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
        },
      ],
    },
    {
      id: streetId,
      name: 'Delhi Tawa Express',
      subtitle: 'Fast Street Rolls, Pav Bhaji & Burgers · Counter Queue',
      venueMode: 'street_counter',
      currencySymbol: '₹',
      taxRate: 0,
      estimatedPrepMinutes: 9,
      address: 'Shop 14, Main Market Road, Rajouri Garden, New Delhi - 110027',
      phoneNumbers: ['9811044221'],
      isActive: true,
      createdAt: new Date(now - 12 * 60 * 60 * 1000).toISOString(),
      menu: SECOND_RESTAURANT_MENU_ITEMS,
      expenses: [
        {
          id: 'exp-street-1',
          restaurantId: streetId,
          category: 'Raw Ingredients',
          description: 'Fresh pav, paneer, chicken & chutneys',
          amount: 950,
          createdAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
        },
      ],
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-seed-101',
      restaurantId: swadId,
      restaurantName: 'Swad 41',
      tokenNumber: 101,
      status: 'completed',
      fulfillmentType: 'dine_in',
      tableNumber: '2',
      customerName: 'Vikram Singh',
      customerPhone: '+91 98102 61234',
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      items: [
        {
          cartItemId: 'seed-101-1',
          menuItemId: 'paneer-tikka-masala-omelette',
          name: 'Paneer Tikka Masala Omelette',
          basePrice: 220,
          unitPrice: 240,
          unitCost: 98,
          prepMinutes: 12,
          isVeg: false,
          quantity: 2,
          selectedModifiers: [
            {
              groupId: 'cooking-medium',
              groupName: 'Cooking Style',
              optionId: 'desi-ghee',
              optionLabel: 'Prepared in Pure Desi Ghee',
              priceDelta: 20,
            },
          ],
          specialInstructions: '',
        },
        {
          cartItemId: 'seed-101-2',
          menuItemId: 'double-cheese-kulcha-omelette',
          name: 'Double Cheese Kulcha Omelette',
          basePrice: 249,
          unitPrice: 249,
          unitCost: 102,
          prepMinutes: 12,
          isVeg: false,
          quantity: 2,
          selectedModifiers: [],
          specialInstructions: '',
        },
      ],
      estimatedMinutes: 16,
      subtotal: 978,
      tax: 0,
      total: 978,
      estimatedCost: 400,
      createdAt: new Date(now - 95 * 60 * 1000).toISOString(),
      preparingAt: new Date(now - 92 * 60 * 1000).toISOString(),
      readyAt: new Date(now - 80 * 60 * 1000).toISOString(),
      completedAt: new Date(now - 78 * 60 * 1000).toISOString(),
      pings: [],
    },
    {
      id: 'ord-seed-102',
      restaurantId: swadId,
      restaurantName: 'Swad 41',
      tokenNumber: 102,
      status: 'completed',
      fulfillmentType: 'takeaway',
      customerName: 'Neha Gupta',
      customerPhone: '+91 98114 78910',
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      items: [
        {
          cartItemId: 'seed-102-1',
          menuItemId: 'jumbo-cheesy-omelette',
          name: 'Jumbo Cheesy Omelette',
          basePrice: 150,
          unitPrice: 150,
          unitCost: 60,
          prepMinutes: 9,
          isVeg: false,
          quantity: 3,
          selectedModifiers: [],
          specialInstructions: '',
        },
        {
          cartItemId: 'seed-102-2',
          menuItemId: 'creamy-masala-soya-chaap-egg-roll',
          name: 'Creamy Masala Soya Chaap Egg Roll',
          basePrice: 130,
          unitPrice: 130,
          unitCost: 54,
          prepMinutes: 11,
          isVeg: false,
          quantity: 2,
          selectedModifiers: [],
          specialInstructions: '',
        },
        {
          cartItemId: 'seed-102-3',
          menuItemId: 'addon-bread-2pcs',
          name: 'Bread (2 pcs)',
          basePrice: 10,
          unitPrice: 10,
          unitCost: 4,
          prepMinutes: 2,
          isVeg: true,
          quantity: 4,
          selectedModifiers: [],
          specialInstructions: '',
        },
      ],
      estimatedMinutes: 15,
      subtotal: 750,
      tax: 0,
      total: 750,
      estimatedCost: 304,
      createdAt: new Date(now - 45 * 60 * 1000).toISOString(),
      preparingAt: new Date(now - 42 * 60 * 1000).toISOString(),
      readyAt: new Date(now - 31 * 60 * 1000).toISOString(),
      completedAt: new Date(now - 29 * 60 * 1000).toISOString(),
      pings: [],
    },
    {
      id: 'ord-seed-103',
      restaurantId: swadId,
      restaurantName: 'Swad 41',
      tokenNumber: 103,
      status: 'preparing',
      fulfillmentType: 'dine_in',
      tableNumber: '3',
      customerName: 'Rahul Sharma',
      customerPhone: '+91 98110 45231',
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      items: [
        {
          cartItemId: 'seed-103-1',
          menuItemId: 'butter-kulcha-omelette',
          name: 'Butter Kulcha Omelette',
          basePrice: 140,
          unitPrice: 160,
          unitCost: 64,
          prepMinutes: 9,
          isVeg: false,
          quantity: 2,
          selectedModifiers: [
            {
              groupId: 'cooking-medium',
              groupName: 'Cooking Style',
              optionId: 'desi-ghee',
              optionLabel: 'Prepared in Pure Desi Ghee',
              priceDelta: 20,
            },
          ],
          specialInstructions: 'Extra crispy kulcha',
        },
        {
          cartItemId: 'seed-103-2',
          menuItemId: 'butter-masala-bhurji',
          name: 'Butter Masala Bhurji',
          basePrice: 110,
          unitPrice: 110,
          unitCost: 42,
          prepMinutes: 8,
          isVeg: false,
          quantity: 1,
          selectedModifiers: [],
          specialInstructions: '',
        },
      ],
      estimatedMinutes: 11,
      subtotal: 430,
      tax: 0,
      total: 430,
      estimatedCost: 170,
      createdAt: new Date(now - 5 * 60 * 1000).toISOString(),
      preparingAt: new Date(now - 3 * 60 * 1000).toISOString(),
      pings: [],
    },
    {
      id: 'ord-seed-104',
      restaurantId: swadId,
      restaurantName: 'Swad 41',
      tokenNumber: 104,
      status: 'placed',
      fulfillmentType: 'street_queue',
      customerName: 'Ananya Verma',
      customerPhone: '+91 98712 33094',
      paymentMethod: 'counter',
      paymentStatus: 'pay_at_counter',
      items: [
        {
          cartItemId: 'seed-104-1',
          menuItemId: 'double-egg-noodle-roll',
          name: 'Double Egg Noodle Roll',
          basePrice: 70,
          unitPrice: 70,
          unitCost: 28,
          prepMinutes: 8,
          isVeg: false,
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
          cartItemId: 'seed-104-2',
          menuItemId: 'addon-mint-mayonese',
          name: 'Mint Mayonnaise',
          basePrice: 20,
          unitPrice: 20,
          unitCost: 6,
          prepMinutes: 1,
          isVeg: true,
          quantity: 1,
          selectedModifiers: [],
          specialInstructions: '',
        },
      ],
      estimatedMinutes: 10,
      subtotal: 160,
      tax: 0,
      total: 160,
      estimatedCost: 62,
      createdAt: new Date(now - 2 * 60 * 1000).toISOString(),
      pings: [],
    },
    {
      id: 'ord-seed-105',
      restaurantId: streetId,
      restaurantName: 'Delhi Tawa Express',
      tokenNumber: 105,
      status: 'preparing',
      fulfillmentType: 'street_queue',
      customerName: 'Karan Malhotra',
      customerPhone: '+91 98991 22015',
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      items: [
        {
          cartItemId: 'seed-105-1',
          menuItemId: 'paneer-tikka-kathi-roll',
          name: 'Paneer Tikka Kathi Roll',
          basePrice: 150,
          unitPrice: 150,
          unitCost: 58,
          prepMinutes: 8,
          isVeg: true,
          quantity: 2,
          selectedModifiers: [],
          specialInstructions: '',
        },
        {
          cartItemId: 'seed-105-2',
          menuItemId: 'butter-pav-bhaji',
          name: 'Mumbai Butter Pav Bhaji',
          basePrice: 130,
          unitPrice: 130,
          unitCost: 48,
          prepMinutes: 9,
          isVeg: true,
          quantity: 1,
          selectedModifiers: [],
          specialInstructions: 'Extra butter',
        },
      ],
      estimatedMinutes: 11,
      subtotal: 430,
      tax: 0,
      total: 430,
      estimatedCost: 164,
      createdAt: new Date(now - 6 * 60 * 1000).toISOString(),
      preparingAt: new Date(now - 4 * 60 * 1000).toISOString(),
      pings: [],
    },
  ];

  return {
    restaurants,
    orders,
    nextTokenNumber: 106,
  };
}

function loadState(): LiveAppState {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as LiveAppState;
      if (parsed && Array.isArray(parsed.restaurants) && parsed.restaurants.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load saved platform state, initializing defaults:', err);
  }
  return createSeedState();
}

let appState: LiveAppState = loadState();

function persistState(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(appState, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist platform state:', err);
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${base || 'restro'}-${Date.now().toString(36).slice(-4)}`;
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

function buildReadyMessage(order: Order): string {
  if (order.fulfillmentType === 'dine_in' && order.tableNumber) {
    return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${order.restaurantName} is ready and on its way to Table ${order.tableNumber}!`;
  }
  return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${order.restaurantName} is ready! You can pick it up from ${formatPickupDestination(order)}.`;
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

  // ── Platform State ─────────────────────────────────────────────────────
  app.get('/api/state', (_req, res) => {
    res.json(appState);
  });

  // ── Super Admin: Add & Manage Restaurants ──────────────────────────────
  app.post('/api/restaurants', (req, res) => {
    const body = req.body as {
      name?: string;
      subtitle?: string;
      venueMode?: VenueMode;
      address?: string;
      phone?: string;
      estimatedPrepMinutes?: number;
      taxRate?: number;
    };

    const name = String(body.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Restaurant name is required.' });
      return;
    }

    const newRestaurant: Restaurant = {
      id: slugify(name),
      name: name.slice(0, 80),
      subtitle:
        String(body.subtitle ?? '').trim().slice(0, 120) ||
        'Freshly prepared Indian kitchen · Live QR Ordering',
      venueMode: body.venueMode === 'street_counter' ? 'street_counter' : 'hybrid',
      currencySymbol: '₹',
      taxRate:
        typeof body.taxRate === 'number' && body.taxRate >= 0 && body.taxRate <= 0.28
          ? body.taxRate
          : 0,
      estimatedPrepMinutes:
        typeof body.estimatedPrepMinutes === 'number' &&
        body.estimatedPrepMinutes >= 2 &&
        body.estimatedPrepMinutes <= 45
          ? Math.round(body.estimatedPrepMinutes)
          : 10,
      address: String(body.address ?? '').trim().slice(0, 180) || 'New Delhi, India',
      phoneNumbers: body.phone ? [String(body.phone).trim().slice(0, 20)] : [],
      isActive: true,
      createdAt: new Date().toISOString(),
      menu: [],
      expenses: [],
    };

    appState.restaurants = [...appState.restaurants, newRestaurant];
    persistState();
    broadcast({ type: 'restaurant:created', payload: newRestaurant });
    res.status(201).json(newRestaurant);
  });

  app.patch('/api/restaurants/:restaurantId', (req, res) => {
    const idx = appState.restaurants.findIndex((r) => r.id === req.params.restaurantId);
    if (idx === -1) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }
    const existing = appState.restaurants[idx];
    const body = req.body as Partial<Restaurant>;

    const updated: Restaurant = {
      ...existing,
      name:
        typeof body.name === 'string' && body.name.trim()
          ? body.name.trim().slice(0, 80)
          : existing.name,
      subtitle:
        typeof body.subtitle === 'string' && body.subtitle.trim()
          ? body.subtitle.trim().slice(0, 120)
          : existing.subtitle,
      venueMode:
        body.venueMode === 'hybrid' || body.venueMode === 'street_counter'
          ? body.venueMode
          : existing.venueMode,
      address:
        typeof body.address === 'string' ? body.address.trim().slice(0, 180) : existing.address,
      estimatedPrepMinutes:
        typeof body.estimatedPrepMinutes === 'number' &&
        body.estimatedPrepMinutes >= 2 &&
        body.estimatedPrepMinutes <= 45
          ? Math.round(body.estimatedPrepMinutes)
          : existing.estimatedPrepMinutes,
      isActive: typeof body.isActive === 'boolean' ? body.isActive : existing.isActive,
    };

    appState.restaurants[idx] = updated;
    persistState();
    broadcast({ type: 'restaurant:updated', payload: updated });
    res.json(updated);
  });

  // ── Restro Admin / Super Admin: Menu Management ────────────────────────
  app.post('/api/restaurants/:restaurantId/menu', (req, res) => {
    const idx = appState.restaurants.findIndex((r) => r.id === req.params.restaurantId);
    if (idx === -1) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }

    const body = req.body as {
      name?: string;
      category?: string;
      description?: string;
      price?: number;
      costPrice?: number;
      prepMinutes?: number;
      spiceLevel?: SpiceLevel;
      isVeg?: boolean;
      image?: string;
      includeDesiGheeOption?: boolean;
    };

    const name = String(body.name ?? '').trim();
    const price = Number(body.price);
    if (!name) {
      res.status(400).json({ error: 'Dish name is required.' });
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Valid selling price in ₹ is required.' });
      return;
    }

    const rawCost = Number(body.costPrice);
    const costPrice =
      Number.isFinite(rawCost) && rawCost >= 0 ? roundMoney(rawCost) : Math.round(price * 0.4);
    const spiceLevel: SpiceLevel =
      body.spiceLevel === 'Non-Spicy' ||
      body.spiceLevel === 'Mild' ||
      body.spiceLevel === 'Medium' ||
      body.spiceLevel === 'Spicy'
        ? body.spiceLevel
        : 'Medium';
    const prepMinutes = Math.max(1, Math.min(60, Math.round(Number(body.prepMinutes) || 10)));

    const newDish: MenuItem = {
      id: `dish-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: name.slice(0, 100),
      category: String(body.category ?? '').trim().slice(0, 48) || 'Specials',
      description:
        String(body.description ?? '').trim().slice(0, 220) ||
        'Freshly prepared to order in our hygienic kitchen.',
      price: roundMoney(price),
      costPrice,
      prepMinutes,
      spiceLevel,
      isVeg: Boolean(body.isVeg),
      isAvailable: true,
      image: String(body.image ?? '').trim() || '/assets/dishes/special.jpg',
      modifiers: buildStandardModifiers(spiceLevel, Boolean(body.includeDesiGheeOption)),
    };

    const existing = appState.restaurants[idx];
    const updated: Restaurant = {
      ...existing,
      menu: [newDish, ...existing.menu],
    };

    appState.restaurants[idx] = updated;
    persistState();
    broadcast({ type: 'restaurant:updated', payload: updated });
    res.status(201).json({ dish: newDish, restaurant: updated });
  });

  app.patch('/api/restaurants/:restaurantId/menu/:itemId', (req, res) => {
    const rIdx = appState.restaurants.findIndex((r) => r.id === req.params.restaurantId);
    if (rIdx === -1) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }

    const restaurant = appState.restaurants[rIdx];
    const itemIdx = restaurant.menu.findIndex((m) => m.id === req.params.itemId);
    if (itemIdx === -1) {
      res.status(404).json({ error: 'Dish not found.' });
      return;
    }

    const body = req.body as Partial<MenuItem>;
    const current = restaurant.menu[itemIdx];
    const updatedDish: MenuItem = {
      ...current,
      name:
        typeof body.name === 'string' && body.name.trim()
          ? body.name.trim().slice(0, 100)
          : current.name,
      price:
        typeof body.price === 'number' && body.price > 0 ? roundMoney(body.price) : current.price,
      costPrice:
        typeof body.costPrice === 'number' && body.costPrice >= 0
          ? roundMoney(body.costPrice)
          : current.costPrice,
      isVeg: typeof body.isVeg === 'boolean' ? body.isVeg : current.isVeg,
      isAvailable:
        typeof body.isAvailable === 'boolean' ? body.isAvailable : current.isAvailable,
      prepMinutes:
        typeof body.prepMinutes === 'number' && body.prepMinutes >= 1
          ? Math.round(body.prepMinutes)
          : current.prepMinutes,
    };

    const nextMenu = [...restaurant.menu];
    nextMenu[itemIdx] = updatedDish;
    const updatedRestaurant: Restaurant = { ...restaurant, menu: nextMenu };

    appState.restaurants[rIdx] = updatedRestaurant;
    persistState();
    broadcast({ type: 'restaurant:updated', payload: updatedRestaurant });
    res.json({ dish: updatedDish, restaurant: updatedRestaurant });
  });

  app.delete('/api/restaurants/:restaurantId/menu/:itemId', (req, res) => {
    const rIdx = appState.restaurants.findIndex((r) => r.id === req.params.restaurantId);
    if (rIdx === -1) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }
    const restaurant = appState.restaurants[rIdx];
    const updatedRestaurant: Restaurant = {
      ...restaurant,
      menu: restaurant.menu.filter((m) => m.id !== req.params.itemId),
    };
    appState.restaurants[rIdx] = updatedRestaurant;
    persistState();
    broadcast({ type: 'restaurant:updated', payload: updatedRestaurant });
    res.json(updatedRestaurant);
  });

  // ── Restro Admin: Daily Expenses for P&L ───────────────────────────────
  app.post('/api/restaurants/:restaurantId/expenses', (req, res) => {
    const rIdx = appState.restaurants.findIndex((r) => r.id === req.params.restaurantId);
    if (rIdx === -1) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }

    const body = req.body as {
      category?: ExpenseCategory;
      description?: string;
      amount?: number;
    };

    const amount = Number(body.amount);
    const description = String(body.description ?? '').trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Enter a valid expense amount in ₹.' });
      return;
    }

    const validCategories: ExpenseCategory[] = [
      'Raw Ingredients',
      'Staff Wages',
      'Gas & Utilities',
      'Packaging',
      'Rent & Misc',
    ];
    const category: ExpenseCategory =
      body.category && validCategories.includes(body.category)
        ? body.category
        : 'Raw Ingredients';

    const expense: DailyExpense = {
      id: `exp-${Date.now().toString(36)}`,
      restaurantId: req.params.restaurantId,
      category,
      description: description.slice(0, 140) || category,
      amount: roundMoney(amount),
      createdAt: new Date().toISOString(),
    };

    const restaurant = appState.restaurants[rIdx];
    const updatedRestaurant: Restaurant = {
      ...restaurant,
      expenses: [expense, ...restaurant.expenses],
    };

    appState.restaurants[rIdx] = updatedRestaurant;
    persistState();
    broadcast({ type: 'restaurant:updated', payload: updatedRestaurant });
    res.status(201).json({ expense, restaurant: updatedRestaurant });
  });

  app.delete('/api/restaurants/:restaurantId/expenses/:expenseId', (req, res) => {
    const rIdx = appState.restaurants.findIndex((r) => r.id === req.params.restaurantId);
    if (rIdx === -1) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }
    const restaurant = appState.restaurants[rIdx];
    const updatedRestaurant: Restaurant = {
      ...restaurant,
      expenses: restaurant.expenses.filter((e) => e.id !== req.params.expenseId),
    };
    appState.restaurants[rIdx] = updatedRestaurant;
    persistState();
    broadcast({ type: 'restaurant:updated', payload: updatedRestaurant });
    res.json(updatedRestaurant);
  });

  // ── Orders & Live Kitchen Sync ─────────────────────────────────────────
  app.post('/api/orders', (req, res) => {
    const body = req.body as {
      restaurantId?: string;
      fulfillmentType?: FulfillmentType;
      tableNumber?: string;
      customerName?: string;
      customerPhone?: string;
      paymentMethod?: PaymentMethod;
      items?: CartItem[];
    };

    const restaurant =
      appState.restaurants.find((r) => r.id === body.restaurantId) ?? appState.restaurants[0];
    if (!restaurant) {
      res.status(400).json({ error: 'No active restaurant found.' });
      return;
    }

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

    const tokenNumber = appState.nextTokenNumber;
    appState.nextTokenNumber += 1;

    const newOrder: Order = {
      id: `ord-${tokenNumber}-${Date.now().toString(36)}`,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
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
      estimatedCost,
      createdAt: new Date().toISOString(),
      pings: [],
    };

    appState.orders = [newOrder, ...appState.orders].slice(0, 250);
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
        message: buildReadyMessage(updated),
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
      String(body.message ?? '').trim().slice(0, 260) || buildReadyMessage(existing);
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
    console.log(`Swad 41 Multi-Restaurant QR Platform running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
