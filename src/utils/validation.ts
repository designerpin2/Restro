/**
 * Shared validation helpers for Indian mobile phone numbers and forms.
 * Indian mobile numbers must be exactly 10 digits and start with 6, 7, 8, or 9.
 */

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/**
 * Normalizes a phone input while typing/pasting:
 * - Strips non-digits
 * - If a 12-digit number starting with "91" followed by [6-9] is pasted, trims the "91" country code
 * - If an 11-digit number starting with "0" followed by [6-9] is pasted, trims the leading "0"
 * - Caps at 10 digits
 */
export function normalizeIndianPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  return digits.slice(0, 10);
}

/**
 * Validates whether a phone string is a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.
 */
export function isValidIndianMobile(raw: string): boolean {
  const normalized = normalizeIndianPhoneInput(raw);
  return INDIAN_MOBILE_REGEX.test(normalized);
}

/**
 * Returns a specific, helpful validation error message for an Indian mobile number, or null if valid.
 */
export function getIndianPhoneError(raw: string): string | null {
  const digits = normalizeIndianPhoneInput(raw);
  if (!digits) {
    return 'Please enter a 10-digit mobile number.';
  }
  if (!/^[6-9]/.test(digits)) {
    return 'Mobile number must start with 6, 7, 8, or 9.';
  }
  if (digits.length !== 10) {
    return 'Mobile number must be exactly 10 digits.';
  }
  return null;
}
