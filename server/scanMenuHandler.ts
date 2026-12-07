import { GoogleGenAI, Type } from '@google/genai';
import firebaseConfig from '../firebase-applet-config.json';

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

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 8_500_000; // ~6 MB decoded

export async function verifyFirebaseIdToken(
  authHeader: string | undefined
): Promise<{ email: string; emailVerified: boolean } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        firebaseConfig.apiKey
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
  if (s === 'non-spicy' || s === 'none') return 'Non-Spicy';
  if (s === 'mild') return 'Mild';
  if (s === 'medium') return 'Medium';
  if (s === 'spicy' || s === 'hot' || s === 'extra spicy') return 'Spicy';
  return undefined;
}

export async function extractMenuFromPamphlet(input: {
  imageBase64: string;
  mimeType: string;
  restaurantName?: string;
}): Promise<ScannedMenuDish[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in your environment settings to enable AI menu pamphlet scanning.'
    );
  }

  const mimeType = String(input.mimeType ?? '').toLowerCase().trim();
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error('Please upload a JPG, PNG, or WebP photo of your printed menu pamphlet.');
  }

  const cleanedBase64 = String(input.imageBase64 ?? '')
    .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
    .trim();

  if (!cleanedBase64 || cleanedBase64.length < 100) {
    throw new Error('The uploaded menu image appears empty. Please try another photo.');
  }
  if (cleanedBase64.length > MAX_BASE64_LENGTH) {
    throw new Error('Menu pamphlet photo is too large. Please upload an image under 6 MB.');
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

  const prompt = `You are digitizing a printed restaurant menu pamphlet for ${restroLabel}.
Extract EVERY single menu item visible in the image accurately without skipping items.
Rules:
1. Capture the exact dish name, category/section heading (e.g. Omelette, Egg Rolls, Starters, Main Course, Breads, Rice, Beverages, etc.), and selling price in INR (numbers only, no currency symbols).
2. If an item shows multiple plate sizes (like Quarter / Half / Full, e.g. "80 / 150" or "Half 90 Full 160"), populate quarterPrice, halfPrice, and/or fullPrice and set price to the lowest available price. Otherwise omit size prices and set price to the single listed price.
3. Set isVeg to false for dishes containing egg, omelette, bhurji, half fry, chicken, mutton, fish, prawn, keema, or non-veg meats; set isVeg to true for vegetarian dishes (paneer, veg, dal, roti, bread, beverages, sweets).
4. Provide a concise 1-line appetizing description (max 140 chars), an appropriate spiceLevel (Non-Spicy, Mild, Medium, or Spicy), and a realistic prepMinutes estimate between 4 and 25.
5. Ignore restaurant phone numbers, addresses, taglines, or decorative headers that are not purchasable menu items.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
            data: cleanedBase64,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING, description: 'Dish name as printed on the menu.' },
                category: { type: Type.STRING, description: 'Menu section/category name.' },
                description: { type: Type.STRING, description: 'Short 1-line dish description.' },
                price: { type: Type.NUMBER, description: 'Base selling price in INR.' },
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
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  let parsed: {
    items?: {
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
    }[];
  };

  try {
    parsed = JSON.parse(rawText) as typeof parsed;
  } catch {
    throw new Error('Could not parse the scanned menu cleanly. Try a clearer, well-lit photo.');
  }

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const results: ScannedMenuDish[] = [];

  for (const row of rawItems.slice(0, 100)) {
    const name = String(row.name ?? '').trim().slice(0, 100);
    if (!name) continue;

    const q = Number(row.quarterPrice);
    const h = Number(row.halfPrice);
    const f = Number(row.fullPrice);
    const plateSizes: { quarter?: number; half?: number; full?: number } = {};
    if (Number.isFinite(q) && q > 0) plateSizes.quarter = Math.round(q);
    if (Number.isFinite(h) && h > 0) plateSizes.half = Math.round(h);
    if (Number.isFinite(f) && f > 0) plateSizes.full = Math.round(f);

    const hasSizes = Object.keys(plateSizes).length > 0;
    const rawPrice = Number(row.price);
    const minSizePrice = hasSizes
      ? Math.min(...Object.values(plateSizes).filter((v): v is number => typeof v === 'number'))
      : 0;
    const price =
      Number.isFinite(rawPrice) && rawPrice > 0
        ? Math.round(rawPrice)
        : minSizePrice > 0
          ? minSizePrice
          : 0;
    if (price <= 0) continue;

    const prepRaw = Number(row.prepMinutes);
    const prepMinutes =
      Number.isFinite(prepRaw) && prepRaw >= 1 ? Math.min(45, Math.max(3, Math.round(prepRaw))) : 10;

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
    throw new Error(
      'No dishes with prices were detected in that photo. Please upload a sharper photo of your menu pamphlet.'
    );
  }

  return results;
}
