import type { CartItem } from '../types/order';

export function formatMoney(amount: number, currencySymbol = '₹'): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  const formatted = isWhole
    ? Math.round(amount).toLocaleString('en-IN')
    : amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currencySymbol}${formatted}`;
}

export function estimateOrderPrepMinutes(items: CartItem[], fallback = 10): number {
  if (items.length === 0) return fallback;
  const maxItemTime = items.reduce((max, item) => Math.max(max, item.prepMinutes || 8), 0);
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  // Kitchen prepares items in parallel with small batching overhead per extra dish
  const batchOverhead = Math.min(12, Math.max(0, totalUnits - 1) * 2);
  return Math.max(4, maxItemTime + batchOverhead);
}
