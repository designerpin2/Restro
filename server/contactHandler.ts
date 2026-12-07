export interface OutletInquiryPayload {
  outletName: string;
  cityArea: string;
  serviceType: 'hybrid' | 'street_counter' | 'takeaway';
  tableCount: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  website?: string; // Honeypot field
}

export interface ContactDispatchResult {
  ok: boolean;
  delivered: boolean;
  provider: 'resend' | 'formsubmit' | 'mailto_fallback';
  recipients: string[];
  message: string;
}

const DEFAULT_SUPER_ADMIN_EMAILS = ['mahishika.digital@gmail.com', 'designerpin2@gmail.com'];
const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

// Lightweight per-IP rate limiting (max 5 submissions per 10 minutes)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const ipSubmissionMap = new Map<string, number[]>();

function cleanLine(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSuperAdminRecipients(): string[] {
  const configured = String(process.env.SUPER_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => EMAIL_REGEX.test(e));
  return configured.length > 0 ? configured : DEFAULT_SUPER_ADMIN_EMAILS;
}

export function checkInquiryRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const recent = (ipSubmissionMap.get(clientKey) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= RATE_LIMIT_MAX) {
    ipSubmissionMap.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  ipSubmissionMap.set(clientKey, recent);
  return true;
}

export function validateInquiryPayload(raw: Record<string, unknown>): OutletInquiryPayload {
  // Reject obvious bot fills via honeypot without leaking details
  if (typeof raw.website === 'string' && raw.website.trim().length > 0) {
    throw new Error('Submission rejected.');
  }

  const outletName = cleanLine(raw.outletName, 100);
  const cityArea = cleanLine(raw.cityArea, 120);
  const ownerName = cleanLine(raw.ownerName, 100);
  const ownerPhone = cleanLine(raw.ownerPhone, 24);
  const ownerEmail = cleanLine(raw.ownerEmail, 160).toLowerCase();
  const rawServiceType = cleanLine(raw.serviceType, 32);
  const serviceType: 'hybrid' | 'street_counter' | 'takeaway' =
    rawServiceType === 'street_counter' || rawServiceType === 'takeaway'
      ? rawServiceType
      : 'hybrid';

  const parsedTables = Math.floor(Number(raw.tableCount));
  const tableCount =
    serviceType === 'hybrid' && Number.isFinite(parsedTables)
      ? String(Math.max(1, Math.min(100, parsedTables)))
      : '';

  if (outletName.length < 2) {
    throw new Error('Please enter your restaurant or cafe name.');
  }
  if (ownerName.length < 2) {
    throw new Error('Please enter the owner or manager name.');
  }
  if (ownerPhone.replace(/\D/g, '').length < 10) {
    throw new Error('Please enter a valid 10-digit phone or WhatsApp number.');
  }
  if (!EMAIL_REGEX.test(ownerEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  return {
    outletName,
    cityArea,
    serviceType,
    tableCount,
    ownerName,
    ownerPhone,
    ownerEmail,
  };
}

export async function dispatchSuperAdminInquiry(
  payload: OutletInquiryPayload
): Promise<ContactDispatchResult> {
  const recipients = getSuperAdminRecipients();
  const serviceLabel =
    payload.serviceType === 'hybrid'
      ? `Dine-In Tables (${payload.tableCount || '10'} tables) + Counter`
      : payload.serviceType === 'street_counter'
        ? 'Street Counter Queue Only'
        : 'Takeaway Desk & Pickup';

  const subject = `New Kasa QR Outlet Setup Request — ${payload.outletName}`;
  const submittedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  const plainText = [
    'New Kasa QR Cafe & Counter Ordering Setup Inquiry',
    '--------------------------------------------------',
    `Restaurant / Cafe: ${payload.outletName}`,
    `City / Locality: ${payload.cityArea || 'Not specified'}`,
    `Service Layout: ${serviceLabel}`,
    `Owner / Manager: ${payload.ownerName}`,
    `Phone / WhatsApp: ${payload.ownerPhone}`,
    `Admin Email: ${payload.ownerEmail}`,
    `Submitted At (IST): ${submittedAt}`,
    '',
    'Design and maintained by @mahishika.digital',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #141413; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e5e0; border-radius: 16px;">
      <p style="font-size: 12px; color: #166534; font-weight: 600; margin: 0 0 6px;">KASA QR OUTLET SETUP INQUIRY</p>
      <h2 style="margin: 0 0 16px; font-size: 22px;">${escapeHtml(payload.outletName)}</h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        <tr><td style="padding: 8px 0; color: #575752; width: 150px;">City / Locality</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(payload.cityArea || 'Not specified')}</td></tr>
        <tr><td style="padding: 8px 0; color: #575752;">Service Layout</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(serviceLabel)}</td></tr>
        <tr><td style="padding: 8px 0; color: #575752;">Owner / Manager</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(payload.ownerName)}</td></tr>
        <tr><td style="padding: 8px 0; color: #575752;">Phone / WhatsApp</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(payload.ownerPhone)}</td></tr>
        <tr><td style="padding: 8px 0; color: #575752;">Admin Email</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(payload.ownerEmail)}</td></tr>
        <tr><td style="padding: 8px 0; color: #575752;">Submitted (IST)</td><td style="padding: 8px 0;">${escapeHtml(submittedAt)}</td></tr>
      </table>
      <p style="margin-top: 18px; padding-top: 12px; border-top: 1px solid #ecece7; font-size: 12px; color: #6b6b65;">
        Sent from Kasa — QR Cafe &amp; Counter Ordering · Design and maintained by @mahishika.digital
      </p>
    </div>
  `;

  // 1. Preferred: Resend Transactional Email API (when RESEND_API_KEY is configured)
  const resendApiKey = String(process.env.RESEND_API_KEY ?? '').trim();
  if (resendApiKey) {
    const fromEmail =
      String(process.env.RESEND_FROM_EMAIL ?? '').trim() ||
      'Kasa Onboarding <onboarding@resend.dev>';

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: recipients,
          reply_to: payload.ownerEmail,
          subject,
          text: plainText,
          html: htmlBody,
        }),
      });

      if (res.ok) {
        return {
          ok: true,
          delivered: true,
          provider: 'resend',
          recipients,
          message: `Inquiry sent directly to ${recipients.join(' and ')}.`,
        };
      }
    } catch (err) {
      console.warn('Resend email dispatch failed, trying fallback:', err);
    }
  }

  // 2. Zero-config HTTPS Email Relay to the primary Super Admin email (with CC to secondary Super Admin)
  const primaryRecipient = recipients[0];
  const ccRecipients = recipients.slice(1).join(',');
  try {
    const formSubmitRes = await fetch(
      `https://formsubmit.co/ajax/${encodeURIComponent(primaryRecipient)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          _subject: subject,
          _replyto: payload.ownerEmail,
          ...(ccRecipients ? { _cc: ccRecipients } : {}),
          _template: 'table',
          _captcha: 'false',
          Restaurant: payload.outletName,
          City_Area: payload.cityArea || 'Not specified',
          Service_Layout: serviceLabel,
          Owner_Name: payload.ownerName,
          Phone_WhatsApp: payload.ownerPhone,
          Admin_Email: payload.ownerEmail,
          Submitted_IST: submittedAt,
        }),
      }
    );

    if (formSubmitRes.ok) {
      const json = (await formSubmitRes.json().catch(() => ({}))) as {
        success?: string | boolean;
      };
      if (json.success === true || json.success === 'true') {
        return {
          ok: true,
          delivered: true,
          provider: 'formsubmit',
          recipients,
          message: `Inquiry sent to ${recipients.join(' and ')}.`,
        };
      }
    }
  } catch (err) {
    console.warn('FormSubmit relay unavailable, falling back to mailto:', err);
  }

  // 3. Honest fallback when external email relay is unreachable or awaiting activation
  return {
    ok: true,
    delivered: false,
    provider: 'mailto_fallback',
    recipients,
    message: `Details validated for ${recipients.join(' and ')}. Click "Open Email App" to send immediately.`,
  };
}
