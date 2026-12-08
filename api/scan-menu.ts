import {
  extractMenuFromPamphlet,
  ScanMenuError,
  verifyFirebaseIdToken,
} from '../server/scanMenuHandler.js';

export const config = {
  maxDuration: 60,
};

interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?:
    | string
    | {
        imageBase64?: string;
        mimeType?: string;
        restaurantName?: string;
      };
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
    res.status(401).json({ error: 'Verified admin sign-in is required to scan a menu pamphlet.' });
    return;
  }

  try {
    let body: { imageBase64?: string; mimeType?: string; restaurantName?: string } = {};
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body) as typeof body;
      } catch {
        res.status(400).json({ error: 'Invalid request body sent to menu scanner.' });
        return;
      }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body;
    }

    const items = await extractMenuFromPamphlet({
      imageBase64: String(body.imageBase64 ?? ''),
      mimeType: String(body.mimeType ?? ''),
      restaurantName: typeof body.restaurantName === 'string' ? body.restaurantName : undefined,
    });
    res.status(200).json({ items });
  } catch (err) {
    if (err instanceof ScanMenuError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    const message =
      err instanceof Error ? err.message : 'Unable to scan menu pamphlet right now.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 400;
    res.status(status).json({ error: message });
  }
}
