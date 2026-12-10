import {
  generateSeoStoryBrief,
  generateSpecialPromoCreative,
  PromoGenError,
  type PromoPaletteKey,
} from '../server/generatePromoHandler.js';
import { verifyFirebaseIdToken } from '../server/scanMenuHandler.js';

export const config = {
  maxDuration: 45,
};

interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: string | Record<string, unknown>;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const verified = await verifyFirebaseIdToken(authHeader);
  if (!verified) {
    res.status(401).json({
      error: 'Verified Restaurant Admin or Super Admin sign-in is required to generate AI promos.',
    });
    return;
  }

  try {
    let body: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body) as Record<string, unknown>;
      } catch {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body;
    }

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
      err instanceof Error ? err.message : 'Unable to generate AI promo right now.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
}
