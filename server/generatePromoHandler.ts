import { GoogleGenAI, Type } from '@google/genai';

export type PromoPaletteKey =
  | 'saffron_fire'
  | 'emerald_spice'
  | 'midnight_gold'
  | 'terracotta_warm'
  | 'royal_plum';

export interface GenerateSpecialPromoInput {
  restaurantName: string;
  prompt: string;
  dishName?: string;
  price?: number;
  originalPrice?: number;
  bannerType?: 'daily_special' | 'chef_recommendation' | 'combo_offer' | 'seasonal';
  preferredPalette?: PromoPaletteKey;
}

export interface GeneratedSpecialPromo {
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  tagline: string;
  accentNote: string;
  palette: PromoPaletteKey;
}

export interface GenerateStoryBriefInput {
  topic: string;
  category?: string;
  keywordsHint?: string;
}

export interface GeneratedStoryBrief {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  readTimeMinutes: number;
  coverTagline: string;
  palette: PromoPaletteKey;
}

export class PromoGenError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'PromoGenError';
    this.statusCode = statusCode;
  }
}

const VALID_PALETTES = new Set<PromoPaletteKey>([
  'saffron_fire',
  'emerald_spice',
  'midnight_gold',
  'terracotta_warm',
  'royal_plum',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new PromoGenError(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in environment settings to use AI Promo Generation.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizePalette(raw: unknown, fallback: PromoPaletteKey = 'saffron_fire'): PromoPaletteKey {
  const candidate = String(raw ?? '').trim().toLowerCase() as PromoPaletteKey;
  return VALID_PALETTES.has(candidate) ? candidate : fallback;
}

function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

export async function generateSpecialPromoCreative(
  input: GenerateSpecialPromoInput
): Promise<GeneratedSpecialPromo> {
  const restaurantName = String(input.restaurantName ?? '').trim().slice(0, 90) || 'Our Kitchen';
  const prompt = String(input.prompt ?? '').trim().slice(0, 400);
  const dishName = String(input.dishName ?? '').trim().slice(0, 90);
  const bannerType = input.bannerType ?? 'daily_special';

  if (!prompt && !dishName) {
    throw new PromoGenError('Please describe your special offer or pick a dish to promote.', 400);
  }

  const ai = getGeminiClient();

  const typeLabel =
    bannerType === 'chef_recommendation'
      ? "Chef's Recommendation"
      : bannerType === 'combo_offer'
        ? 'Combo Offer'
        : bannerType === 'seasonal'
          ? 'Seasonal Special'
          : 'Daily Special';

  const priceLine =
    typeof input.price === 'number' && input.price > 0
      ? `Special price: ₹${Math.round(input.price)}${
          typeof input.originalPrice === 'number' && input.originalPrice > input.price
            ? ` (regular price ₹${Math.round(input.originalPrice)})`
            : ''
        }.`
      : '';

  const userPrompt = [
    `Create appetizing, high-converting promotional hero banner copy for an Indian restaurant/cafe QR menu.`,
    `Restaurant: ${restaurantName}`,
    `Promo Type: ${typeLabel}`,
    dishName ? `Featured Dish: ${dishName}` : '',
    priceLine,
    prompt ? `Admin's Promo Idea: ${prompt}` : '',
    `Rules:`,
    `- Keep badge crisp (2-3 words max, e.g. "Chef's Pick", "Today's Special", "Hot Combo").`,
    `- Keep title punchy and mouth-watering (3-7 words, max 60 characters).`,
    `- Keep subtitle warm, vivid, and concise (max 110 characters).`,
    `- Keep ctaLabel action-oriented (2-3 words, e.g. "Order Now", "Try Today", "Add Special").`,
    `- Keep tagline short for the visual artwork footer (3-6 words, max 42 chars).`,
    `- Keep accentNote a crisp 2-4 word highlight pill (e.g. "Fresh Off Tawa", "Pure Desi Ghee", "Limited Today").`,
    `- Pick the best matching visual palette from: saffron_fire, emerald_spice, midnight_gold, terracotta_warm, royal_plum.`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: userPrompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          badge: { type: Type.STRING },
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          ctaLabel: { type: Type.STRING },
          tagline: { type: Type.STRING },
          accentNote: { type: Type.STRING },
          palette: {
            type: Type.STRING,
            enum: [
              'saffron_fire',
              'emerald_spice',
              'midnight_gold',
              'terracotta_warm',
              'royal_plum',
            ],
          },
        },
        required: ['badge', 'title', 'subtitle', 'ctaLabel', 'tagline', 'accentNote', 'palette'],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new PromoGenError('AI returned an empty creative response. Please try again.', 502);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new PromoGenError('Could not parse AI promo creative. Please retry.', 502);
  }

  return {
    badge: String(parsed.badge ?? typeLabel).trim().slice(0, 36) || typeLabel,
    title: String(parsed.title ?? (dishName || prompt)).trim().slice(0, 86) || 'Chef Special Today',
    subtitle:
      String(parsed.subtitle ?? 'Freshly prepared in small batches for dine-in and quick pickup.')
        .trim()
        .slice(0, 170),
    ctaLabel: String(parsed.ctaLabel ?? 'Order Now').trim().slice(0, 30) || 'Order Now',
    tagline: String(parsed.tagline ?? 'Prepared Fresh To Order').trim().slice(0, 56),
    accentNote: String(parsed.accentNote ?? 'Limited Today').trim().slice(0, 36),
    palette: normalizePalette(parsed.palette, input.preferredPalette ?? 'saffron_fire'),
  };
}

export async function generateSeoStoryBrief(
  input: GenerateStoryBriefInput
): Promise<GeneratedStoryBrief> {
  const topic = String(input.topic ?? '').trim().slice(0, 300);
  const category = String(input.category ?? '').trim().slice(0, 50) || 'QR Ordering Guides';
  const keywordsHint = String(input.keywordsHint ?? '').trim().slice(0, 240);

  if (topic.length < 4) {
    throw new PromoGenError('Please enter a blog topic or headline idea (at least 4 characters).', 400);
  }

  const ai = getGeminiClient();

  const userPrompt = [
    `Write a high-value, practical, human-sounding SEO blog article for KasaQR (https://kasaqr.in), a commission-free QR menu ordering & Kitchen Display System (KDS) built for Indian restaurants, cafes, dhabas, and street counters.`,
    `Topic / Idea: ${topic}`,
    `Preferred Category: ${category}`,
    keywordsHint ? `Target SEO Keywords: ${keywordsHint}` : '',
    `Formatting rules:`,
    `- Write clean markdown using ## section headings, short readable paragraphs, and concise bullet lists (- item).`,
    `- Keep total length around 500–850 words of practical, original restaurant operator advice tailored to India (INR ₹ examples, UPI checkout, table QR standees, zero commission).`,
    `- Provide a clean URL slug (lowercase letters, numbers, hyphens only).`,
    `- Provide an SEO title (<= 65 chars), meta description (<= 155 chars), and 5–8 relevant SEO keywords.`,
    `- Provide a short 4-6 word coverTagline for the article's cover graphic and pick a palette from: saffron_fire, emerald_spice, midnight_gold, terracotta_warm, royal_plum.`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: userPrompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          slug: { type: Type.STRING },
          excerpt: { type: Type.STRING },
          content: { type: Type.STRING },
          category: { type: Type.STRING },
          seoTitle: { type: Type.STRING },
          seoDescription: { type: Type.STRING },
          seoKeywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          readTimeMinutes: { type: Type.NUMBER },
          coverTagline: { type: Type.STRING },
          palette: {
            type: Type.STRING,
            enum: [
              'saffron_fire',
              'emerald_spice',
              'midnight_gold',
              'terracotta_warm',
              'royal_plum',
            ],
          },
        },
        required: [
          'title',
          'slug',
          'excerpt',
          'content',
          'category',
          'seoTitle',
          'seoDescription',
          'seoKeywords',
          'readTimeMinutes',
          'coverTagline',
          'palette',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new PromoGenError('AI returned an empty story draft. Please try again.', 502);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new PromoGenError('Could not parse AI story draft. Please try again.', 502);
  }

  const title = String(parsed.title ?? topic).trim().slice(0, 150) || topic.slice(0, 150);
  const slug = sanitizeSlug(String(parsed.slug ?? title)) || sanitizeSlug(topic) || 'kasaqr-story';
  const rawKeywords = Array.isArray(parsed.seoKeywords) ? parsed.seoKeywords : [];
  const seoKeywords = rawKeywords
    .map((k) => String(k ?? '').trim())
    .filter(Boolean)
    .slice(0, 12);
  const wordCount = String(parsed.content ?? '').split(/\s+/).filter(Boolean).length;
  const computedReadTime = Math.max(1, Math.min(30, Math.round(wordCount / 200) || 4));

  return {
    title,
    slug,
    excerpt: String(parsed.excerpt ?? '').trim().slice(0, 380) || title,
    content: String(parsed.content ?? '').trim().slice(0, 24000),
    category: String(parsed.category ?? category).trim().slice(0, 56) || category,
    seoTitle: String(parsed.seoTitle ?? title).trim().slice(0, 150),
    seoDescription: String(parsed.seoDescription ?? parsed.excerpt ?? '').trim().slice(0, 300),
    seoKeywords,
    readTimeMinutes:
      typeof parsed.readTimeMinutes === 'number' && parsed.readTimeMinutes >= 1
        ? Math.min(30, Math.round(parsed.readTimeMinutes))
        : computedReadTime,
    coverTagline: String(parsed.coverTagline ?? 'KasaQR Restaurant Playbook').trim().slice(0, 60),
    palette: normalizePalette(parsed.palette, 'emerald_spice'),
  };
}
