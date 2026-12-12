import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChefHat,
  BellRing,
  Clock,
  Receipt,
  ArrowLeft,
  Utensils,
  ShoppingBag,
  Users,
  Search,
  RotateCcw,
  History,
  XCircle,
} from 'lucide-react';
import { ORDER_CANCEL_WINDOW_SECONDS } from '../types/order';
import type { Order, VenueSettings } from '../types/order';
import { formatMoney } from '../utils/format';
import {
  getCancelWindowRemainingSeconds,
  getElapsedOrderMinutes,
} from '../utils/orderTiming';
import { OrderItemListInline } from './OrderItemListInline';

interface LiveOrderTrackerProps {
  orders: Order[];
  activeOrderIds: string[];
  selectedOrderId: string | null;
  customerPhone: string;
  settings: VenueSettings;
  acceptingOrders?: boolean;
  serverClockOffsetMs?: number;
  onSelectOrder: (orderId: string) => void;
  onOrderMore: () => void;
  onLookupHistoryByPhone: (phone: string) => Promise<Order[]>;
  onReorder: (order: Order) => void;
  onCancelOrder: (orderId: string) => Promise<Order>;
}

const STEPS = [
  {
    key: 'placed' as const,
    label: 'Order Sent',
    desc: 'Ticket received by the kitchen queue',
  },
  {
    key: 'preparing' as const,
    label: 'Preparing',
    desc: 'Chef is cooking your items fresh on the tawa',
  },
  {
    key: 'ready' as const,
    label: 'Ready',
    desc: 'Fresh and waiting for pickup or table drop',
  },
  {
    key: 'completed' as const,
    label: 'Served',
    desc: 'Order handed over — enjoy!',
  },
];

function getStepIndex(status: Order['status']): number {
  return STEPS.findIndex((s) => s.key === status);
}

function formatClockTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatOrderDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LiveOrderTracker({
  orders,
  activeOrderIds,
  selectedOrderId,
  customerPhone,
  settings,
  acceptingOrders = true,
  serverClockOffsetMs = 0,
  onSelectOrder,
  onOrderMore,
  onLookupHistoryByPhone,
  onReorder,
  onCancelOrder,
}: LiveOrderTrackerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lookupPhone, setLookupPhone] = useState(customerPhone);
  const [lookedUpOrders, setLookedUpOrders] = useState<Order[]>([]);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [confirmingCancelId, setConfirmingCancelId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (customerPhone && !lookupPhone) {
      setLookupPhone(customerPhone);
    }
  }, [customerPhone, lookupPhone]);

  const myDeviceOrders = useMemo(
    () => orders.filter((o) => activeOrderIds.includes(o.id)),
    [orders, activeOrderIds]
  );

  // Merge device orders + phone-lookup orders (deduplicated, newest first)
  const combinedHistory = useMemo(() => {
    const map = new Map<string, Order>();
    myDeviceOrders.forEach((o) => map.set(o.id, o));
    lookedUpOrders.forEach((o) => {
      // Prefer live version from `orders` if present so status updates stay fresh
      const live = orders.find((lo) => lo.id === o.id);
      map.set(o.id, live ? { ...live, customerPhone: o.customerPhone } : o);
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [myDeviceOrders, lookedUpOrders, orders]);

  const currentOrder =
    combinedHistory.find((o) => o.id === selectedOrderId) ??
    myDeviceOrders[0] ??
    combinedHistory[0] ??
    null;

  const handlePhoneLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupBusy(true);
    try {
      const found = await onLookupHistoryByPhone(lookupPhone);
      setLookedUpOrders(found);
      setHasSearched(true);
      if (found.length > 0 && !selectedOrderId) {
        onSelectOrder(found[0].id);
      }
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Could not search order history.');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleConfirmCancelOrder = async (orderId: string) => {
    setCancelError(null);
    setCancellingOrderId(orderId);
    try {
      await onCancelOrder(orderId);
      setConfirmingCancelId(null);
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Could not cancel this order. Please try again.'
      );
    } finally {
      setCancellingOrderId(null);
    }
  };

  const renderHistorySection = () => (
    <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-5 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#141413] flex items-center gap-2">
            <History className="w-5 h-5 text-[#166534] shrink-0" />
            Your Order History
          </h2>
          <p className="text-xs text-[#575752] mt-0.5 leading-relaxed">
            Recent orders are saved on this phone automatically, or enter your mobile number to
            restore past receipts on any device.
          </p>
        </div>

        <form
          onSubmit={handlePhoneLookup}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto"
        >
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              value={lookupPhone}
              onChange={(e) => setLookupPhone(e.target.value)}
              placeholder="Enter mobile number"
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm sm:text-xs text-[#141413] focus:border-[#166534] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={lookupBusy}
            className="min-h-[44px] px-4 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {lookupBusy ? 'Finding...' : 'Find Orders'}
          </button>
        </form>
      </div>

      {lookupError && <p className="text-xs text-[#B91C1C]">{lookupError}</p>}

      {combinedHistory.length === 0 ? (
        <p className="text-xs text-[#6B6B65] py-4 text-center">
          {hasSearched
            ? 'No orders matched that phone number yet.'
            : 'Every order you place is saved automatically here. You can also search by your phone number above.'}
        </p>
      ) : (
        <div className="divide-y divide-[#ECECE7]">
          {combinedHistory.map((ord) => {
            const isSelected = currentOrder?.id === ord.id;
            return (
              <div
                key={ord.id}
                className={`py-3.5 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isSelected ? 'bg-[#FAF9F7] -mx-3 px-3 rounded-xl' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectOrder(ord.id)}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-mono tabular-nums text-sm font-semibold text-[#141413]">
                      #{ord.tokenNumber}
                    </span>
                    <span className="text-xs font-medium text-[#141413]">{ord.restaurantName}</span>
                    <span className="text-xs text-[#6B6B65] font-mono tabular-nums">
                      {formatOrderDate(ord.createdAt)} · {formatClockTime(ord.createdAt)}
                    </span>
                    <span
                      className={`text-[11px] font-semibold capitalize ${
                        ord.status === 'ready'
                          ? 'text-[#166534]'
                          : ord.status === 'preparing'
                            ? 'text-[#B45309]'
                            : ord.status === 'placed'
                              ? 'text-[#B91C1C]'
                              : ord.status === 'cancelled'
                                ? 'text-[#991B1B]'
                                : 'text-[#6B6B65]'
                      }`}
                    >
                      {ord.status === 'cancelled' ? 'Cancelled' : ord.status}
                    </span>
                  </div>
                  <OrderItemListInline items={ord.items} className="mt-1 text-xs text-[#575752]" />
                </button>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span className="font-mono tabular-nums text-sm font-semibold text-[#141413]">
                    {formatMoney(ord.total, settings.currencySymbol)}
                  </span>
                  <button
                    type="button"
                    disabled={!acceptingOrders}
                    onClick={() => onReorder(ord)}
                    className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      acceptingOrders
                        ? 'border-[#E5E5E0] hover:border-[#166534] hover:text-[#166534] bg-white text-[#141413] cursor-pointer'
                        : 'border-[#E5E5E0] bg-[#F2F2EE] text-[#8E8E87] cursor-not-allowed'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {acceptingOrders ? 'Reorder' : 'Paused'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  if (!currentOrder) {
    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6 pb-24 lg:pb-12">
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-8 sm:p-10 text-center">
          <p className="font-display text-2xl font-semibold text-[#141413]">
            No active order on this phone yet
          </p>
          <p className="mt-2 text-sm text-[#575752] max-w-md mx-auto leading-relaxed">
            Place an order from the menu to watch live kitchen status updates, or enter your phone
            number below to view your previous orders.
          </p>
          <button
            type="button"
            onClick={onOrderMore}
            className="mt-6 min-h-[46px] px-6 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Open Menu
          </button>
        </div>

        {renderHistorySection()}
      </section>
    );
  }

  const stepIndex = getStepIndex(currentOrder.status);
  const elapsedMinutes = getElapsedOrderMinutes(
    currentOrder.createdAt,
    nowMs,
    serverClockOffsetMs
  );
  const cancelSecondsLeft = getCancelWindowRemainingSeconds(
    currentOrder.createdAt,
    nowMs,
    serverClockOffsetMs
  );
  const cancelProgressPct = Math.max(
    0,
    Math.min(100, (cancelSecondsLeft / ORDER_CANCEL_WINDOW_SECONDS) * 100)
  );

  // Count how many active orders are ahead in FIFO queue
  const queueAhead = orders.filter(
    (o) =>
      o.id !== currentOrder.id &&
      o.restaurantId === currentOrder.restaurantId &&
      (o.status === 'placed' || o.status === 'preparing') &&
      o.tokenNumber < currentOrder.tokenNumber
  ).length;

  const latestPing = currentOrder.pings[0];
  const isReady = currentOrder.status === 'ready';
  const isPreparing = currentOrder.status === 'preparing';
  const isCompleted = currentOrder.status === 'completed';
  const isCancelled = currentOrder.status === 'cancelled';
  const canCancelOrder = currentOrder.status === 'placed' && cancelSecondsLeft > 0;

  const fulfillmentLabel =
    currentOrder.fulfillmentType === 'dine_in'
      ? `Dine-In · Table ${currentOrder.tableNumber ?? '—'}`
      : currentOrder.fulfillmentType === 'takeaway'
        ? 'Takeaway · Packed to go'
        : 'Counter Queue · Street Pickup';

  const FulfillmentIcon =
    currentOrder.fulfillmentType === 'dine_in'
      ? Utensils
      : currentOrder.fulfillmentType === 'takeaway'
        ? ShoppingBag
        : Users;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 pb-24 lg:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onOrderMore}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#575752] hover:text-[#141413] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Menu
        </button>

        {combinedHistory.length > 1 && (
          <div className="flex items-center gap-1.5 p-1 bg-[#ECECE7] rounded-xl overflow-x-auto max-w-full">
            {combinedHistory.slice(0, 6).map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => onSelectOrder(ord.id)}
                className={`min-h-[36px] px-3 rounded-lg font-mono tabular-nums text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  ord.id === currentOrder.id
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                #{ord.tokenNumber}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Kitchen Ping Banner — Primary Highlight when Ready or Pinged */}
      {(isReady || latestPing) && !isCompleted && !isCancelled && (
        <div
          role="status"
          className="rounded-2xl bg-[#166534] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-medium text-white/80">
                Kitchen Ping · {formatClockTime(latestPing?.sentAt ?? currentOrder.readyAt)}
              </p>
              <p className="mt-1 text-base sm:text-lg font-semibold leading-snug">
                {latestPing?.message ??
                  `Hey ${currentOrder.customerName}, your order #${currentOrder.tokenNumber} is ready!`}
              </p>
            </div>
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold bg-white/15 px-4 py-2 rounded-xl self-start sm:self-center shrink-0">
            #{currentOrder.tokenNumber}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Live Status Card */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-7 space-y-6 sm:space-y-7">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 sm:pb-6 border-b border-[#ECECE7]">
            <div>
              <p className="text-xs font-medium text-[#6B6B65]">
                {currentOrder.restaurantName} · Live Order Status
              </p>
              <h1 className="mt-1 font-display text-2xl sm:text-4xl font-semibold text-[#141413]">
                {isCancelled
                  ? 'Order Cancelled'
                  : isCompleted
                    ? 'Order Completed'
                    : isReady
                      ? currentOrder.fulfillmentType === 'dine_in'
                        ? `Ready for Table ${currentOrder.tableNumber}`
                        : 'Ready for Pickup'
                      : isPreparing
                        ? 'Kitchen is preparing'
                        : 'In the kitchen queue'}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#575752]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#141413]">
                  <FulfillmentIcon className="w-3.5 h-3.5 text-[#166534]" />
                  {fulfillmentLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  {isCancelled
                    ? `Cancelled ${formatClockTime(currentOrder.cancelledAt || currentOrder.createdAt)}`
                    : `Est. ${currentOrder.estimatedMinutes || settings.estimatedPrepMinutes} min · ${
                        elapsedMinutes === 0 ? 'Just now' : `${elapsedMinutes}m ago`
                      }`}
                </span>
                {!isReady && !isCompleted && !isCancelled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {queueAhead === 0
                        ? 'Next up in queue'
                        : `${queueAhead} order${queueAhead > 1 ? 's' : ''} ahead`}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-xs text-[#6B6B65]">Order Token</p>
              <p
                className={`font-mono tabular-nums text-3xl sm:text-4xl font-semibold tracking-tight ${
                  isCancelled ? 'text-[#991B1B] line-through' : 'text-[#141413]'
                }`}
              >
                #{currentOrder.tokenNumber}
              </p>
            </div>
          </div>

          {isCancelled ? (
            <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#991B1B] font-semibold text-sm">
                <XCircle className="w-5 h-5 shrink-0" />
                <span>Order #{currentOrder.tokenNumber} was cancelled</span>
              </div>
              <p className="text-xs sm:text-sm text-[#7F1D1D] leading-relaxed">
                You cancelled this order within the 90-second grace window before the kitchen started
                preparing it. It has been removed from the kitchen queue.
              </p>
              {currentOrder.cancelledAt && (
                <p className="font-mono tabular-nums text-xs text-[#991B1B]">
                  Cancelled at {formatClockTime(currentOrder.cancelledAt)}
                </p>
              )}
            </div>
          ) : (
            /* 4-Step Live Progress */
            <ol className="space-y-5">
              {STEPS.map((step, idx) => {
                const done = idx < stepIndex || (isCompleted && idx === stepIndex);
                const current = idx === stepIndex && !isCompleted;
                return (
                  <li key={step.key} className="flex items-start gap-4">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                          done
                            ? 'bg-[#166534] border-[#166534] text-white'
                            : current
                              ? 'bg-[#141413] border-[#141413] text-white'
                              : 'bg-[#F7F7F5] border-[#D6D6D0] text-[#8E8E87]'
                        }`}
                      >
                        {done ? (
                          <Check className="w-4 h-4 stroke-[2.5]" />
                        ) : current && step.key === 'preparing' ? (
                          <ChefHat className="w-4 h-4" />
                        ) : (
                          <span className="font-mono text-xs font-semibold">{idx + 1}</span>
                        )}
                      </div>
                      {idx < STEPS.length - 1 && (
                        <div
                          className={`w-px h-7 mt-1.5 ${
                            idx < stepIndex ? 'bg-[#166534]' : 'bg-[#E5E5E0]'
                          }`}
                        />
                      )}
                    </div>

                    <div className="pt-1 flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <p
                          className={`text-sm font-semibold ${
                            done || current ? 'text-[#141413]' : 'text-[#8E8E87]'
                          }`}
                        >
                          {step.label}
                        </p>
                        <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
                          {step.key === 'placed' && formatClockTime(currentOrder.createdAt)}
                          {step.key === 'preparing' && formatClockTime(currentOrder.preparingAt)}
                          {step.key === 'ready' && formatClockTime(currentOrder.readyAt)}
                          {step.key === 'completed' && formatClockTime(currentOrder.completedAt)}
                        </span>
                      </div>
                      <p
                        className={`text-xs mt-0.5 ${
                          done || current ? 'text-[#575752]' : 'text-[#A0A098]'
                        }`}
                      >
                        {step.desc}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="pt-5 border-t border-[#ECECE7] flex flex-wrap items-center justify-between gap-2 text-xs text-[#575752]">
            <span>
              Customer: <strong className="text-[#141413]">{currentOrder.customerName}</strong>
            </span>
            <span className="font-mono tabular-nums">{currentOrder.customerPhone}</span>
          </div>
        </div>

        {/* Receipt Summary */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#141413] flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#575752]" />
              Order Receipt
            </h2>
            <div className="text-right">
              <span
                className={`text-xs font-semibold ${
                  currentOrder.paymentStatus === 'paid'
                    ? 'text-[#166534]'
                    : currentOrder.paymentStatus === 'pending_verification'
                      ? 'text-[#B45309]'
                      : 'text-[#575752]'
                }`}
              >
                {currentOrder.paymentStatus === 'paid'
                  ? 'Payment Confirmed'
                  : currentOrder.paymentStatus === 'pending_verification'
                    ? 'UPI · Awaiting Kitchen Verification'
                    : 'Pay at counter'}
              </span>
              {currentOrder.upiRefLast4 && (
                <p className="font-mono text-[11px] text-[#6B6B65] mt-0.5">
                  UTR ••••{currentOrder.upiRefLast4}
                </p>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#ECECE7]">
            {currentOrder.items.map((item) => (
              <div key={item.cartItemId} className="py-3 first:pt-0">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-[#141413] font-medium">
                    <span className="font-mono tabular-nums text-[#575752] mr-2">
                      {item.quantity}x
                    </span>
                    {item.name}
                  </span>
                  <span className="font-mono tabular-nums text-[#141413] shrink-0">
                    {formatMoney(item.unitPrice * item.quantity, settings.currencySymbol)}
                  </span>
                </div>
                {item.selectedModifiers.length > 0 && (
                  <p className="text-xs text-[#6B6B65] mt-1 pl-6">
                    {item.selectedModifiers.map((m) => m.optionLabel).join(' · ')}
                  </p>
                )}
                {item.specialInstructions && (
                  <p className="text-xs text-[#8A5A1A] mt-1 pl-6">
                    Note: {item.specialInstructions}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[#ECECE7] space-y-1.5 text-sm">
            <div className="flex justify-between text-[#575752]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatMoney(currentOrder.subtotal, settings.currencySymbol)}
              </span>
            </div>
            {currentOrder.tax > 0 && (
              <div className="flex justify-between text-[#575752]">
                <span>GST</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(currentOrder.tax, settings.currencySymbol)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#ECECE7] font-semibold text-[#141413]">
              <span>Total</span>
              <span className="font-mono tabular-nums">
                {formatMoney(currentOrder.total, settings.currencySymbol)}
              </span>
            </div>
          </div>

          {/* 90-Second Order Cancellation Countdown — directly below Order Details */}
          {canCancelOrder && (
            <div
              role="region"
              aria-label="Order cancellation countdown"
              className="rounded-2xl border border-[#FED7AA] bg-[#FFF7ED] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-[#9A3412]">Cancel Order Window</p>
                <span className="font-mono tabular-nums text-sm font-bold text-[#C2410C]">
                  {formatCountdown(cancelSecondsLeft)} left
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-[#FFEDD5] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#EA580C] transition-[width] duration-1000 ease-linear"
                  style={{ width: `${cancelProgressPct}%` }}
                />
              </div>

              <p className="text-xs text-[#7C2D12] leading-relaxed">
                Changed your mind? You can cancel this order before the 90-second timer ends and the
                chef begins preparing it.
              </p>

              {cancelError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {cancelError}
                </p>
              )}

              {confirmingCancelId === currentOrder.id ? (
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={cancellingOrderId === currentOrder.id}
                    onClick={() => void handleConfirmCancelOrder(currentOrder.id)}
                    className="min-h-[42px] px-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    {cancellingOrderId === currentOrder.id ? 'Cancelling...' : 'Yes, Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={cancellingOrderId === currentOrder.id}
                    onClick={() => {
                      setConfirmingCancelId(null);
                      setCancelError(null);
                    }}
                    className="min-h-[42px] px-3 rounded-xl border border-[#D8D8D1] bg-white hover:bg-[#FAF9F7] text-[#141413] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Keep Order
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCancelError(null);
                    setConfirmingCancelId(currentOrder.id);
                  }}
                  className="w-full min-h-[42px] px-4 rounded-xl border border-[#DC2626] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Cancel Order ({formatCountdown(cancelSecondsLeft)})
                </button>
              )}
            </div>
          )}

          {currentOrder.status === 'placed' && !canCancelOrder && (
            <div className="rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] px-3.5 py-2.5 text-xs text-[#575752]">
              90-second cancellation window ended · Your order is now confirmed for kitchen
              preparation.
            </div>
          )}

          {currentOrder.pings.length > 0 && (
            <div className="pt-4 border-t border-[#ECECE7] space-y-2">
              <p className="text-xs font-semibold text-[#141413]">Kitchen notifications</p>
              <div className="space-y-2">
                {currentOrder.pings.map((ping) => (
                  <div
                    key={ping.id}
                    className="p-3 rounded-xl bg-[#F7F7F5] text-xs text-[#141413] space-y-1"
                  >
                    <p className="leading-relaxed">{ping.message}</p>
                    <p className="font-mono tabular-nums text-[11px] text-[#6B6B65]">
                      {formatClockTime(ping.sentAt)} · {ping.channel.toUpperCase()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!acceptingOrders}
              onClick={() => onReorder(currentOrder)}
              className={`min-h-[44px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                acceptingOrders
                  ? 'bg-[#166534] hover:bg-[#14532D] text-white cursor-pointer'
                  : 'bg-[#E5E5E0] text-[#6B6B65] cursor-not-allowed'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {acceptingOrders ? 'Reorder Same' : 'Orders Paused'}
            </button>
            <button
              type="button"
              onClick={onOrderMore}
              className="min-h-[44px] rounded-xl border border-[#141413] text-[#141413] hover:bg-[#141413] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Add New Order
            </button>
          </div>
        </div>
      </div>

      {/* Persistent Customer Order History & Phone Lookup */}
      {renderHistorySection()}
    </section>
  );
}
