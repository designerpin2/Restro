import type { Restaurant } from '../types/order';

export const RESTAURANT_DELETE_GRACE_DAYS = 3;
export const RESTAURANT_DELETE_GRACE_MS = RESTAURANT_DELETE_GRACE_DAYS * 24 * 60 * 60 * 1000;

export function parseDeletedAtMs(deletedAt?: string): number | null {
  if (!deletedAt) return null;
  const ms = Date.parse(deletedAt);
  return Number.isFinite(ms) ? ms : null;
}

export function isRestaurantSoftDeleted(restaurant: Pick<Restaurant, 'deletedAt'>): boolean {
  return parseDeletedAtMs(restaurant.deletedAt) !== null;
}

export function getRestaurantDeleteRemainingMs(
  restaurant: Pick<Restaurant, 'deletedAt'>,
  nowMs: number = Date.now()
): number {
  const deletedMs = parseDeletedAtMs(restaurant.deletedAt);
  if (deletedMs === null) return 0;
  return Math.max(0, deletedMs + RESTAURANT_DELETE_GRACE_MS - nowMs);
}

export function isRestaurantDeleteExpired(
  restaurant: Pick<Restaurant, 'deletedAt'>,
  nowMs: number = Date.now()
): boolean {
  const deletedMs = parseDeletedAtMs(restaurant.deletedAt);
  if (deletedMs === null) return false;
  return nowMs >= deletedMs + RESTAURANT_DELETE_GRACE_MS;
}

export function formatDeleteRemaining(remainingMs: number): string {
  if (remainingMs <= 0) return 'Expiring now';
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days}d ${hours}h left`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m left`;
  }
  return `${Math.max(1, minutes)}m left`;
}

export function formatDeleteExpiryDate(deletedAt?: string): string {
  const deletedMs = parseDeletedAtMs(deletedAt);
  if (deletedMs === null) return '';
  return new Date(deletedMs + RESTAURANT_DELETE_GRACE_MS).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
