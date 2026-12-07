import {
  checkInquiryRateLimit,
  dispatchSuperAdminInquiry,
  validateInquiryPayload,
} from '../server/contactHandler.js';

interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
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

  const forwarded = req.headers['x-forwarded-for'];
  const rawIp = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const clientIp = (rawIp || 'unknown').split(',')[0].trim();

  if (!checkInquiryRateLimit(clientIp)) {
    res.status(429).json({
      error: 'Too many setup requests submitted recently. Please wait a few minutes and try again.',
    });
    return;
  }

  try {
    const validated = validateInquiryPayload(req.body ?? {});
    const result = await dispatchSuperAdminInquiry(validated);
    res.status(200).json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to submit setup inquiry right now.';
    res.status(400).json({ error: message });
  }
}
