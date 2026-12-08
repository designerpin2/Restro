import fs from 'fs';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface ScannedMenuDish {
  name: string;
  category: string;
  description: string;
  price: number;
  plateSizes?: {
    quarter?: number;
    half?: number;
    full?: number;
  };
  isVeg: boolean;
  spiceLevel?: 'Non-Spicy' | 'Mild' | 'Medium' | 'Spicy';
  prepMinutes: number;
}

export class ScanMenuError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ScanMenuError';
    this.statusCode = statusCode;
  }
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const MAX_BASE64_LENGTH = 8_500_000; // ~6 MB decoded

let cachedFirebaseApiKey: string | null = null;

function getFirebaseApiKey(): string {
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  const envKey =
    process.env.VITE_FIREBASE_API_KEY?.trim() || process.env.FIREBASE_API_KEY?.trim();
  if (envKey) {
    cachedFirebaseApiKey = envKey;
    return envKey;
  }
  try {
    const configPath = new URL('../firebase-applet-config.json', import.meta.url);
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    if (parsed.apiKey) {
      cachedFirebaseApiKey = parsed.apiKey;
      return parsed.apiKey;
    }
  } catch {
    // Ignore read error and fall back to empty
  }
  return '';
}

export async function verifyFirebaseIdToken(
  authHeader: string | undefined
): Promise<{ email: string; emailVerified: boolean } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192) return null;

  const firebaseApiKey = getFirebaseApiKey();
  if (!firebaseApiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        firebaseApiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    if (!user?.email || !user.emailVerified) return null;
    return { email: user.email.toLowerCase(), emailVerified: true };
  } catch {
    return null;
  }
}

function normalizeSpice(raw: unknown): 'Non-Spicy' | 'Mild' | 'Medium' | 'Spicy' | undefined {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'non-spicy' || s === 'none' || s === 'sweet') return 'Non-Spicy';
  if (s === 'mild') return 'Mild';
  if (s === 'medium') return 'Medium';
  if (s === 'spicy' || s === 'hot' || s === 'extra spicy') return 'Spicy';
  return undefined;
}

function parsePriceNumber(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  }
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  const match = str.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  if (candidate.startsWith('{') || candidate.startsWith('[')) {
    return candidate;
  }
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

function getUpstreamErrorInfo(err: unknown): {
  status: number;
  message: string;
  isRetryable: boolean;
} {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const lower = rawMessage.toLowerCase();
  const statusFromErr =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 0;

  if (
    statusFromErr === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid')
  ) {
    return {
      status: 503,
      message:
        'AI menu scanner API key is invalid or not permitted. Please check GEMINI_API_KEY in Settings > Secrets.',
      isRetryable: false,
    };
  }

  if (statusFromErr === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'AI menu scanner hit a temporary rate/quota limit. Please wait a few seconds and tap Retry Scan, or check your API key quota in Settings > Secrets.',
      isRetryable: true,
    };
  }

  if (
    statusFromErr === 503 ||
    statusFromErr === 500 ||
    statusFromErr === 502 ||
    statusFromErr === 504 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('timeout') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset')
  ) {
    return {
      status: 503,
      message:
        'The AI menu scanner is temporarily busy due to high demand. Please wait a moment and tap Retry Scan.',
      isRetryable: true,
    };
  }

  return {
    status: 502,
    message: 'AI menu scanner could not process the request right now. Please tap Retry Scan.',
    isRetryable: false,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function extractMenuFromPamphlet(input: {
  imageBase64: string;
  mimeType: string;
  restaurantName?: string;
}): Promise<ScannedMenuDish[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ScanMenuError(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets (or your hosting environment variables) to enable AI menu scanning.',
      503
    );
  }

  const normalizedMime = String(input.mimeType ?? '').toLowerCase().trim() || 'image/jpeg';
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new ScanMenuError(
      'Unsupported image format. Please capture or upload a JPG, PNG, or WebP photo of your menu.',
      400
    );
  }

  const cleanedBase64 = String(input.imageBase64 ?? '')
    .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
    .trim();

  if (!cleanedBase64 || cleanedBase64.length < 100) {
    throw new ScanMenuError(
      'The selected menu image appears empty or corrupted. Please choose another photo.',
      400
    );
  }
  if (cleanedBase64.length > MAX_BASE64_LENGTH) {
    throw new ScanMenuError(
      'Menu image is too large. Please try a smaller photo or crop closer to the menu.',
      413
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const restroLabel = (input.restaurantName || 'this Indian restaurant').slice(0, 80);

  const prompt = `You are digitizing a restaurant menu image (printed pamphlet, menu card, rate board, wall menu, or handwritten menu) for ${restroLabel}.
Extract EVERY visible food or drink menu item accurately, even if the photo is taken at a slight angle, under warm indoor lighting, or has multiple columns.
Rules:
1. Capture the dish name, section/category heading (e.g., Starters, Omelette, Egg Rolls, Main Course, Snacks, Breads, Rice, Beverages, Combos, Specials), and selling price in INR (numbers only, no ₹/Rs symbols).
2. If an item shows multiple plate sizes (Quarter / Half / Full, e.g., "80 / 150", "H: 90 F: 160", "Small/Large"), populate quarterPrice, halfPrice, and/or fullPrice and set price to the lowest available price. Otherwise omit or set size prices to 0 and set price to the single listed price.
3. If a dish name is clearly visible on the menu but its price is cropped out or unreadable, still include the item with price: 0 so the owner can fill in the price.
4. Set isVeg to false for dishes containing egg, omelette, bhurji, half fry, chicken, mutton, fish, prawn, keema, seekh, or non-veg meats; set isVeg to true for vegetarian dishes (paneer, veg, dal, roti, naan, chai, coffee, shakes, sweets).
5. Provide a concise 1-line appetizing description (max 120 chars), a spiceLevel (Non-Spicy, Mild, Medium, or Spicy), and a realistic prepMinutes integer between 4 and 25.
6. Ignore phone numbers, addresses, GST numbers, Instagram handles, and decorative banners that are not purchasable items.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: 'Dish name as shown on the menu.' },
            category: { type: Type.STRING, description: 'Menu section/category name.' },
            description: { type: Type.STRING, description: 'Short 1-line dish description.' },
            price: { type: Type.NUMBER, description: 'Base selling price in INR (0 if unreadable).' },
            quarterPrice: {
              type: Type.NUMBER,
              description: 'Optional Quarter plate price in INR (0 if not applicable).',
            },
            halfPrice: {
              type: Type.NUMBER,
              description: 'Optional Half plate price in INR (0 if not applicable).',
            },
            fullPrice: {
              type: Type.NUMBER,
              description: 'Optional Full plate price in INR (0 if not applicable).',
            },
            isVeg: { type: Type.BOOLEAN, description: 'True if vegetarian, false if egg/non-veg.' },
            spiceLevel: {
              type: Type.STRING,
              description: 'One of: Non-Spicy, Mild, Medium, Spicy.',
            },
            prepMinutes: {
              type: Type.INTEGER,
              description: 'Estimated cook time in minutes (4-25).',
            },
          },
          required: ['name', 'category', 'price', 'isVeg'],
        },
      },
    },
    required: ['items'],
  };

  const safeMimeType =
    normalizedMime === 'image/jpg'
      ? 'image/jpeg'
      : normalizedMime === 'image/heic' || normalizedMime === 'image/heif'
        ? 'image/jpeg'
        : normalizedMime;

  const modelAttempts: {
    model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
    thinkingLevel?: ThinkingLevel;
  }[] = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite' },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite' },
  ];

  let responseText = '';
  let lastUpstreamErr: { status: number; message: string } | null = null;

  for (let attemptIdx = 0; attemptIdx < modelAttempts.length; attemptIdx++) {
    const attempt = modelAttempts[attemptIdx];
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMimeType,
                data: cleanedBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema,
          ...(attempt.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
            : {}),
        },
      });
      responseText = (response.text ?? '').trim();
      if (responseText) {
        lastUpstreamErr = null;
        break;
      }
    } catch (err) {
      const info = getUpstreamErrorInfo(err);
      lastUpstreamErr = { status: info.status, message: info.message };
      if (!info.isRetryable) {
        throw new ScanMenuError(info.message, info.status);
      }
      if (attemptIdx < modelAttempts.length - 1) {
        await sleep(600 * (attemptIdx + 1));
      }
    }
  }

  if (!responseText) {
    if (lastUpstreamErr) {
      throw new ScanMenuError(lastUpstreamErr.message, lastUpstreamErr.status);
    }
    throw new ScanMenuError(
      'The AI menu scanner returned an empty response. Please tap Retry Scan.',
      502
    );
  }

  type RawItem = {
    name?: unknown;
    category?: unknown;
    description?: unknown;
    price?: unknown;
    quarterPrice?: unknown;
    halfPrice?: unknown;
    fullPrice?: unknown;
    isVeg?: unknown;
    spiceLevel?: unknown;
    prepMinutes?: unknown;
  };

  let rawItems: RawItem[] = [];
  try {
    const jsonStr = extractJsonText(responseText);
    const parsed = JSON.parse(jsonStr) as { items?: RawItem[] } | RawItem[];
    rawItems = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];
  } catch {
    throw new ScanMenuError(
      'The AI response could not be formatted cleanly. Please tap Retry Scan to try again.',
      502
    );
  }

  const results: ScannedMenuDish[] = [];

  for (const row of rawItems.slice(0, 120)) {
    const name = String(row.name ?? '').trim().slice(0, 100);
    if (!name) continue;

    const q = parsePriceNumber(row.quarterPrice);
    const h = parsePriceNumber(row.halfPrice);
    const f = parsePriceNumber(row.fullPrice);
    const plateSizes: { quarter?: number; half?: number; full?: number } = {};
    if (q > 0) plateSizes.quarter = q;
    if (h > 0) plateSizes.half = h;
    if (f > 0) plateSizes.full = f;

    const hasSizes = Object.keys(plateSizes).length > 0;
    const rawPrice = parsePriceNumber(row.price);
    const minSizePrice = hasSizes
      ? Math.min(...Object.values(plateSizes).filter((v): v is number => typeof v === 'number'))
      : 0;
    const price = rawPrice > 0 ? rawPrice : minSizePrice > 0 ? minSizePrice : 0;

    const prepRaw = Number(row.prepMinutes);
    const prepMinutes =
      Number.isFinite(prepRaw) && prepRaw >= 1
        ? Math.min(45, Math.max(3, Math.round(prepRaw)))
        : 10;

    results.push({
      name,
      category: String(row.category ?? 'Specials').trim().slice(0, 48) || 'Specials',
      description:
        String(row.description ?? '').trim().slice(0, 200) ||
        'Freshly prepared to order in our hygienic kitchen.',
      price,
      plateSizes: hasSizes ? plateSizes : undefined,
      isVeg: Boolean(row.isVeg),
      spiceLevel: normalizeSpice(row.spiceLevel),
      prepMinutes,
    });
  }

  if (results.length === 0) {
    throw new ScanMenuError(
      'No menu items were found in this image. Make sure the photo clearly shows dish names and prices on your menu card, then try again.',
      422
    );
  }

  return results;
}
