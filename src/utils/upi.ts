import type { Order } from '../types/order';
import { normalizeUpiId } from './validation';

export interface BuildUpiUriParams {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}

/**
 * Generates a standard NPCI UPI deep-link / QR URI with an exact pre-filled order amount.
 * Works with GPay, PhonePe, Paytm, BHIM, Amazon Pay, and all UPI apps at 0% gateway fee.
 */
export function buildUpiPaymentUri({
  upiId,
  payeeName,
  amount,
  note,
}: BuildUpiUriParams): string {
  const pa = normalizeUpiId(upiId);
  const pn = (payeeName || 'KasaQR Outlet').trim().slice(0, 60);
  const safeAmount = Math.max(0, Math.round(Number(amount || 0) * 100) / 100).toFixed(2);
  const tn = (note || `${pn} Order`).trim().slice(0, 80);

  const params = new URLSearchParams({
    pa,
    pn,
    am: safeAmount,
    cu: 'INR',
    tn,
  });

  return `upi://pay?${params.toString()}`;
}

export function formatPaymentStatusLabel(order: Pick<Order, 'paymentMethod' | 'paymentStatus'>): string {
  if (order.paymentStatus === 'pending_verification') {
    return 'UPI · Verify Payment';
  }
  if (order.paymentStatus === 'pay_at_counter') {
    return 'Pay at Counter';
  }
  return order.paymentMethod === 'upi' ? 'UPI · Paid' : 'Paid';
}
