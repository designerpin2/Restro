import { ORDER_CANCEL_WINDOW_SECONDS } from '../types/order';

/**
 * Computes remaining seconds in the 90-second customer cancellation window,
 * adjusted by `serverClockOffsetMs` (serverNow - clientNow) so device clock skew
 * cannot prematurely expire or unlock orders.
 */
export function getCancelWindowRemainingSeconds(
  createdAtIso: string,
  nowMs: number,
  serverClockOffsetMs = 0
): number {
  const createdMs = new Date(createdAtIso).getTime();
  if (!Number.isFinite(createdMs)) return ORDER_CANCEL_WINDOW_SECONDS;
  const syncedNowMs = nowMs + serverClockOffsetMs;
  const remainingMs = createdMs + ORDER_CANCEL_WINDOW_SECONDS * 1000 - syncedNowMs;
  if (remainingMs <= 0) return 0;
  return Math.min(ORDER_CANCEL_WINDOW_SECONDS, Math.ceil(remainingMs / 1000));
}

/**
 * Computes remaining seconds the kitchen must wait before accepting a `placed` order.
 * Includes a 1-second safety buffer above the 90s Firestore rule (`request.time >= createdAt + 90s`)
 * so clicking "Start Preparing" right as the button unlocks never hits a sub-second server rejection.
 */
export function getKitchenAcceptLockSeconds(
  createdAtIso: string,
  nowMs: number,
  serverClockOffsetMs = 0
): number {
  const createdMs = new Date(createdAtIso).getTime();
  if (!Number.isFinite(createdMs)) return ORDER_CANCEL_WINDOW_SECONDS;
  const syncedNowMs = nowMs + serverClockOffsetMs;
  const unlockAtMs = createdMs + ORDER_CANCEL_WINDOW_SECONDS * 1000 + 1000;
  const remainingMs = unlockAtMs - syncedNowMs;
  if (remainingMs <= 0) return 0;
  return Math.min(ORDER_CANCEL_WINDOW_SECONDS, Math.ceil(remainingMs / 1000));
}

/**
 * Elapsed whole minutes since order creation, synced to server time.
 */
export function getElapsedOrderMinutes(
  createdAtIso: string,
  nowMs: number,
  serverClockOffsetMs = 0
): number {
  const createdMs = new Date(createdAtIso).getTime();
  if (!Number.isFinite(createdMs)) return 0;
  const syncedNowMs = nowMs + serverClockOffsetMs;
  return Math.max(0, Math.floor((syncedNowMs - createdMs) / 60000));
}
