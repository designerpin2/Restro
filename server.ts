import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { buildStandardModifiers } from './src/data/menu.ts';
import { createSeedPlatformState } from './src/data/seedData.ts';
import {
  extractMenuFromPamphlet,
  ScanMenuError,
  verifyFirebaseIdToken,
} from './server/scanMenuHandler.ts';
import {
  generateSeoStoryBrief,
  generateSpecialPromoCreative,
  PromoGenError,
  type PromoPaletteKey,
} from './server/generatePromoHandler.ts';
import {
  checkInquiryRateLimit,
  dispatchSuperAdminInquiry,
  validateInquiryPayload,
} from './server/contactHandler.ts';
import type {
  AuthRole,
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
const DATA_FILE = path.join(DATA_DIR, 'swad41-platform-v2.json');
const AUTH_FILE = path.join(DATA_DIR, 'swad41-auth.json');

// Session signing secret: uses env var if set, otherwise ephemeral random secret per boot
const SESSION_SECRET =
  (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) ||
  crypto.randomBytes(32).toString('hex');

interface StoredAuthRecord {
  restroAdminHash?: string;
  superAdminHash?: string;
}

interface TokenPayload {
  role: AuthRole;
  restaurantId?: string;
  displayName: string;
  exp: number;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadAuthRecord(): StoredAuthRecord {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const raw = fs.readFileSync(AUTH_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoredAuthRecord;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load auth record, starting fresh:', err);
  }
  return {};
}

let authRecord: StoredAuthRecord = loadAuthRecord();

function persistAuthRecord(): void {
  try {
    ensureDataDir();
    fs.writeFileSync(AUTH_FILE, JSON.stringify(authRecord, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist auth record:', err);
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function constantTimeEquals(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function getEnvPassword(role: AuthRole): string | null {
  const val =
    role === 'super_admin'
      ? process.env.SUPER_ADMIN_PASSWORD
      : process.env.RESTRO_ADMIN_PASSWORD;
  const trimmed = typeof val === 'string' ? val.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

function isRoleConfigured(role: AuthRole): boolean {
  if (getEnvPassword(role)) return true;
  return role === 'super_admin'
    ? Boolean(authRecord.superAdminHash)
    : Boolean(authRecord.restroAdminHash);
}

function verifyRolePassword(role: AuthRole, candidate: string): boolean {
  const envPass = getEnvPassword(role);
  if (envPass) {
    return constantTimeEquals(candidate, envPass);
  }
  const stored = role === 'super_admin' ? authRecord.superAdminHash : authRecord.restroAdminHash;
  if (!stored) return false;
  return verifyPasswordHash(candidate, stored);
}

function signSessionToken(payload: Omit<TokenPayload, 'exp'>): string {
  const full: TokenPayload = {
    ...payload,
    exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
  };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string | undefined): TokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!constantTimeEquals(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.role !== 'restro_admin' && parsed.role !== 'super_admin') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerSession(req: express.Request): TokenPayload | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return verifySessionToken(header.slice(7).trim());
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `••••••${digits.slice(-4)}`;
}

function sanitizeStateForPublic(state: LiveAppState): LiveAppState {
  return {
    ...state,
    orders: state.orders.map((ord) => ({
      ...ord,
      customerPhone: maskPhone(ord.customerPhone),
    })),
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
  return createSeedPlatformState();
}

let appState: LiveAppState = loadState();

function persistState(): void {
  try {
    ensureDataDir();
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

function sanitizeImageUrl(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (str.startsWith('/assets/')) return str;
  if (str.startsWith('https://')) return str;
  return '/assets/dishes/special.jpg';
}

function requireAdminAccess(
  req: express.Request,
  res: express.Response,
  options: { allowedRoles: AuthRole[]; restaurantId?: string }
): TokenPayload | null {
  const session = extractBearerSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return null;
  }
  if (!options.allowedRoles.includes(session.role)) {
    res.status(403).json({ error: 'Insufficient permissions for this action.' });
    return null;
  }
  if (
    session.role === 'restro_admin' &&
    options.restaurantId &&
    session.restaurantId &&
    session.restaurantId !== options.restaurantId
  ) {
    res.status(403).json({ error: 'You can only manage your assigned restaurant.' });
    return null;
  }
  return session;
}

async function startServer() {
  const app = express();

  // Authoritative server UTC time endpoint so kitchen & customer countdowns ignore device clock skew
  app.get('/api/time', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(200).json({ serverNowMs: Date.now() });
  });

  // Printed menu pamphlet scanner route (allows larger mobile camera photos up to 10 MB)
  app.post('/api/scan-menu', express.json({ limit: '10mb' }), async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseIdToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Please sign in as a verified Restaurant Admin or Super Admin to scan menu pamphlets.' });
        return;
      }

      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        restaurantName?: string;
      };

      const items = await extractMenuFromPamphlet({
        imageBase64: body.imageBase64 ?? '',
        mimeType: body.mimeType ?? '',
        restaurantName: body.restaurantName,
      });

      res.status(200).json({ items });
    } catch (err) {
      if (err instanceof ScanMenuError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Failed to scan menu pamphlet. Please try again.';
      res.status(500).json({ error: message });
    }
  });

  // AI promotional banner creative & SEO story brief generator (free gemini-2.5-flash)
  app.post('/api/generate-promo', express.json({ limit: '1mb' }), async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseIdToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({
          error: 'Please sign in as a verified Restaurant Admin or Super Admin to generate AI promos.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const mode = String(body.mode ?? 'special').toLowerCase();

      if (mode === 'story') {
        const story = await generateSeoStoryBrief({
          topic: String(body.topic ?? ''),
          category: typeof body.category === 'string' ? body.category : undefined,
          keywordsHint: typeof body.keywordsHint === 'string' ? body.keywordsHint : undefined,
        });
        res.status(200).json({ story });
        return;
      }

      const promo = await generateSpecialPromoCreative({
        restaurantName: String(body.restaurantName ?? ''),
        prompt: String(body.prompt ?? ''),
        dishName: typeof body.dishName === 'string' ? body.dishName : undefined,
        price: typeof body.price === 'number' ? body.price : undefined,
        originalPrice: typeof body.originalPrice === 'number' ? body.originalPrice : undefined,
        bannerType:
          body.bannerType === 'chef_recommendation' ||
          body.bannerType === 'combo_offer' ||
          body.bannerType === 'seasonal'
            ? body.bannerType
            : 'daily_special',
        preferredPalette:
          typeof body.preferredPalette === 'string'
            ? (body.preferredPalette as PromoPaletteKey)
            : undefined,
      });

      res.status(200).json({ promo });
    } catch (err) {
      if (err instanceof PromoGenError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Failed to generate AI promo. Please try again.';
      res.status(500).json({ error: message });
    }
  });

  // Homepage onboarding inquiry route — delivers directly to Super Admin email addresses
  app.post('/api/contact', express.json({ limit: '64kb' }), async (req, res) => {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const clientIp = (rawIp || req.ip || 'unknown').split(',')[0].trim();

    if (!checkInquiryRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many setup requests submitted recently. Please wait a few minutes and try again.',
      });
      return;
    }

    try {
      const validated = validateInquiryPayload((req.body ?? {}) as Record<string, unknown>);
      const result = await dispatchSuperAdminInquiry(validated);
      res.status(200).json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to submit setup inquiry right now.';
      res.status(400).json({ error: message });
    }
  });

  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcast(event: ServerWsEvent) {
    const publicEvent: ServerWsEvent =
      event.type === 'order:created' || event.type === 'order:updated'
        ? {
            ...event,
            payload: { ...event.payload, customerPhone: maskPhone(event.payload.customerPhone) },
          }
        : event.type === 'order:pinged'
          ? {
              ...event,
              payload: {
                ...event.payload,
                order: {
                  ...event.payload.order,
                  customerPhone: maskPhone(event.payload.order.customerPhone),
                },
              },
            }
          : event;

    const payload = JSON.stringify(publicEvent);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }

  wss.on('connection', (ws) => {
    const initEvent: ServerWsEvent = {
      type: 'state:init',
      payload: sanitizeStateForPublic(appState),
    };
    ws.send(JSON.stringify(initEvent));
  });

  // ── Auth Status, First-Run Claim, Login & Session Verification ─────────
  app.get('/api/auth/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      restroAdminConfigured: isRoleConfigured('restro_admin'),
      superAdminConfigured: isRoleConfigured('super_admin'),
      usingLocalFallback: false,
    });
  });

  app.post('/api/auth/claim', (req, res) => {
    const body = req.body as {
      role?: AuthRole;
      password?: string;
      restaurantId?: string;
    };

    const role: AuthRole | null =
      body.role === 'restro_admin' || body.role === 'super_admin' ? body.role : null;
    if (!role) {
      res.status(400).json({ error: 'Valid admin role is required.' });
      return;
    }

    if (isRoleConfigured(role)) {
      res.status(409).json({
        error: 'This admin portal already has a password configured. Please sign in instead.',
      });
      return;
    }

    const password = String(body.password ?? '').trim();
    if (password.length < 6) {
      res.status(400).json({ error: 'Choose a password with at least 6 characters.' });
      return;
    }

    if (role === 'super_admin') {
      authRecord.superAdminHash = hashPassword(password);
    } else {
      authRecord.restroAdminHash = hashPassword(password);
    }
    persistAuthRecord();

    const targetRestaurant =
      role === 'restro_admin'
        ? appState.restaurants.find((r) => r.id === body.restaurantId) ?? appState.restaurants[0]
        : undefined;

    const displayName =
      role === 'super_admin'
        ? 'Super Admin'
        : `${targetRestaurant?.name ?? 'Restaurant'} Admin`;

    const token = signSessionToken({
      role,
      restaurantId: targetRestaurant?.id,
      displayName,
    });

    res.status(201).json({
      token,
      role,
      restaurantId: targetRestaurant?.id,
      displayName,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body as {
      role?: AuthRole;
      password?: string;
      restaurantId?: string;
    };

    const role: AuthRole | null =
      body.role === 'restro_admin' || body.role === 'super_admin' ? body.role : null;
    if (!role) {
      res.status(400).json({ error: 'Valid admin role is required.' });
      return;
    }

    if (!isRoleConfigured(role)) {
      res.status(400).json({ error: 'Password not set up yet. Complete first-time setup first.' });
      return;
    }

    const password = String(body.password ?? '').trim();
    if (!password || !verifyRolePassword(role, password)) {
      res.status(401).json({ error: 'Incorrect password. Please try again.' });
      return;
    }

    const targetRestaurant =
      role === 'restro_admin'
        ? appState.restaurants.find((r) => r.id === body.restaurantId) ?? appState.restaurants[0]
        : undefined;

    const displayName =
      role === 'super_admin'
        ? 'Super Admin'
        : `${targetRestaurant?.name ?? 'Restaurant'} Admin`;

    const token = signSessionToken({
      role,
      restaurantId: targetRestaurant?.id,
      displayName,
    });

    res.json({
      token,
      role,
      restaurantId: targetRestaurant?.id,
      displayName,
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const session = extractBearerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    res.json({
      role: session.role,
      restaurantId: session.restaurantId,
      displayName: session.displayName,
    });
  });

  // ── Platform State (masked phones for public, full phones for signed-in admins) ──
  app.get('/api/state', (req, res) => {
    const session = extractBearerSession(req);
    if (session) {
      res.json(appState);
      return;
    }
    res.json(sanitizeStateForPublic(appState));
  });

  // ── Customer Order History Lookup by Phone ─────────────────────────────
  app.get('/api/orders/history', (req, res) => {
    const rawPhone = String(req.query.phone ?? '').replace(/\D/g, '');
    if (rawPhone.length < 7) {
      res.status(400).json({ error: 'Enter at least 7 digits of your phone number.' });
      return;
    }
    const last10 = rawPhone.slice(-10);
    const matching = appState.orders.filter((ord) => {
      const normalized = ord.customerPhone.replace(/\D/g, '');
      return normalized.endsWith(last10) || normalized.includes(rawPhone);
    });
    res.json({ orders: matching });
  });

  // ── Super Admin: Add Restaurants ───────────────────────────────────────
  app.post('/api/restaurants', (req, res) => {
    const session = requireAdminAccess(req, res, { allowedRoles: ['super_admin'] });
    if (!session) return;

    const body = req.body as {
      name?: string;
      subtitle?: string;
      venueMode?: VenueMode;
      address?: string;
      phone?: string;
      ownerName?: string;
      ownerPhone?: string;
      chefName?: string;
      chefSpecialty?: string;
      estimatedPrepMinutes?: number;
      taxRate?: number;
    };

    const name = String(body.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Restaurant name is required.' });
      return;
    }

    const phone = String(body.phone ?? '').trim().slice(0, 20);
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
      phoneNumbers: phone ? [phone] : [],
      ownerName: String(body.ownerName ?? '').trim().slice(0, 80) || 'Outlet Owner',
      ownerPhone: String(body.ownerPhone ?? phone).trim().slice(0, 24) || '—',
      chefName: String(body.chefName ?? '').trim().slice(0, 80) || 'Head Kitchen Chef',
      chefSpecialty:
        String(body.chefSpecialty ?? '').trim().slice(0, 140) ||
        'Fresh Indian Tawa & Street Kitchen Specialist',
      kitchenHygieneNote: 'Open Hygienic Kitchen · Prepared Fresh on Order',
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
    const session = requireAdminAccess(req, res, {
      allowedRoles: ['restro_admin', 'super_admin'],
      restaurantId: req.params.restaurantId,
    });
    if (!session) return;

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
      ownerName:
        typeof body.ownerName === 'string' && body.ownerName.trim()
          ? body.ownerName.trim().slice(0, 80)
          : existing.ownerName,
      ownerPhone:
        typeof body.ownerPhone === 'string' && body.ownerPhone.trim()
          ? body.ownerPhone.trim().slice(0, 24)
          : existing.ownerPhone,
      headOfChefName:
        typeof body.headOfChefName === 'string' && body.headOfChefName.trim()
          ? body.headOfChefName.trim().slice(0, 80)
          : existing.headOfChefName,
      chefName:
        typeof body.chefName === 'string' && body.chefName.trim()
          ? body.chefName.trim().slice(0, 80)
          : existing.chefName,
      chefSpecialty:
        typeof body.chefSpecialty === 'string' && body.chefSpecialty.trim()
          ? body.chefSpecialty.trim().slice(0, 140)
          : existing.chefSpecialty,
      kitchenHygieneNote:
        typeof body.kitchenHygieneNote === 'string' && body.kitchenHygieneNote.trim()
          ? body.kitchenHygieneNote.trim().slice(0, 140)
          : existing.kitchenHygieneNote,
      estimatedPrepMinutes:
        typeof body.estimatedPrepMinutes === 'number' &&
        body.estimatedPrepMinutes >= 2 &&
        body.estimatedPrepMinutes <= 45
          ? Math.round(body.estimatedPrepMinutes)
          : existing.estimatedPrepMinutes,
      isActive: typeof body.isActive === 'boolean' ? body.isActive : existing.isActive,
      acceptingOrders:
        typeof body.acceptingOrders === 'boolean'
          ? body.acceptingOrders
          : existing.acceptingOrders !== false,
    };

    appState.restaurants[idx] = updated;
    persistState();
    broadcast({ type: 'restaurant:updated', payload: updated });
    res.json(updated);
  });

  // ── Restro Admin / Super Admin: Menu Management ────────────────────────
  app.post('/api/restaurants/:restaurantId/menu', (req, res) => {
    const session = requireAdminAccess(req, res, {
      allowedRoles: ['restro_admin', 'super_admin'],
      restaurantId: req.params.restaurantId,
    });
    if (!session) return;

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
      image: sanitizeImageUrl(body.image),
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
    const session = requireAdminAccess(req, res, {
      allowedRoles: ['restro_admin', 'super_admin'],
      restaurantId: req.params.restaurantId,
    });
    if (!session) return;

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
    const session = requireAdminAccess(req, res, {
      allowedRoles: ['restro_admin', 'super_admin'],
      restaurantId: req.params.restaurantId,
    });
    if (!session) return;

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
    const session = requireAdminAccess(req, res, {
      allowedRoles: ['restro_admin', 'super_admin'],
      restaurantId: req.params.restaurantId,
    });
    if (!session) return;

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
    const session = requireAdminAccess(req, res, {
      allowedRoles: ['restro_admin', 'super_admin'],
      restaurantId: req.params.restaurantId,
    });
    if (!session) return;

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

  // ── Public Customer Order Placement ────────────────────────────────────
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
    if (restaurant.acceptingOrders === false) {
      res.status(409).json({
        error: `${restaurant.name} is currently paused and not accepting new orders right now. Please check back shortly.`,
      });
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

    appState.orders = [newOrder, ...appState.orders].slice(0, 500);
    persistState();
    broadcast({ type: 'order:created', payload: newOrder });

    res.status(201).json(newOrder);
  });

  // ── Protected Kitchen Status & Customer Ping ───────────────────────────
  app.patch('/api/orders/:id/status', (req, res) => {
    const index = appState.orders.findIndex((o) => o.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const existing = appState.orders[index];
    const session = requireAdminAccess(req, res, {
      allowedRoles: ['restro_admin', 'super_admin'],
      restaurantId: existing.restaurantId,
    });
    if (!session) return;

    const { status } = req.body as { status?: OrderStatus };
    const validStatuses: OrderStatus[] = ['placed', 'preparing', 'ready', 'completed', 'cancelled'];
    if (!status || !validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    if (
      existing.status === 'placed' &&
      (status === 'preparing' || status === 'ready' || status === 'completed')
    ) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(existing.createdAt).getTime()) / 1000
      );
      if (elapsedSeconds < 90) {
        const remaining = 90 - elapsedSeconds;
        res.status(409).json({
          error: `Chef cannot accept this order yet. Wait ${remaining}s for the 90-second customer cancellation window to finish.`,
        });
        return;
      }
    }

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
    const index = appState.orders.findIndex((o) => o.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const existing = appState.orders[index];
    const session = requireAdminAccess(req, res, {
      allowedRoles: ['restro_admin', 'super_admin'],
      restaurantId: existing.restaurantId,
    });
    if (!session) return;

    const body = req.body as { message?: string; channel?: 'screen' | 'whatsapp' | 'sms' };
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
