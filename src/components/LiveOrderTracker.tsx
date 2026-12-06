import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import type { Order, VenueSettings } from '../types/order';
import { formatMoney } from '../utils/format';

interface LiveOrderTrackerProps {
  orders: Order[];
  activeOrderIds: string[];
  selectedOrderId: string | null;
  settings: VenueSettings;
  onSelectOrder: (orderId: string) => void;
  onOrderMore: () => void;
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
    desc: 'Chef & barista are making your items now',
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

export function LiveOrderTracker({
  orders,
  activeOrderIds,
  selectedOrderId,
  settings,
  onSelectOrder,
  onOrderMore,
}: LiveOrderTrackerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 10000);
    return () => window.clearInterval(id);
  }, []);

  const myOrders = orders.filter((o) => activeOrderIds.includes(o.id));
  const currentOrder =
    myOrders.find((o) => o.id === selectedOrderId) ?? myOrders[0] ?? null;

  if (!currentOrder) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-8 sm:p-12 text-center">
          <p className="font-display text-2xl font-semibold text-[#141413]">
            No active order on this phone yet
          </p>
          <p className="mt-2 text-sm text-[#575752] max-w-md mx-auto leading-relaxed">
            Place an order from the menu to watch live kitchen status updates and receive instant
            pickup pings right here.
          </p>
          <button
            type="button"
            onClick={onOrderMore}
            className="mt-6 min-h-[46px] px-6 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Open Menu
          </button>
        </div>
      </section>
    );
  }

  const stepIndex = getStepIndex(currentOrder.status);
  const elapsedMinutes = Math.max(
    0,
    Math.floor((nowMs - new Date(currentOrder.createdAt).getTime()) / 60000)
  );

  // Count how many active orders are ahead in FIFO queue
  const queueAhead = orders.filter(
    (o) =>
      o.id !== currentOrder.id &&
      (o.status === 'placed' || o.status === 'preparing') &&
      o.tokenNumber < currentOrder.tokenNumber
  ).length;

  const latestPing = currentOrder.pings[0];
  const isReady = currentOrder.status === 'ready';
  const isPreparing = currentOrder.status === 'preparing';
  const isCompleted = currentOrder.status === 'completed';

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
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onOrderMore}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#575752] hover:text-[#141413] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Menu
        </button>

        {myOrders.length > 1 && (
          <div className="flex items-center gap-1.5 p-1 bg-[#ECECE7] rounded-xl">
            {myOrders.map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => onSelectOrder(ord.id)}
                className={`min-h-[36px] px-3 rounded-lg font-mono tabular-nums text-xs font-semibold transition-colors whitespace-nowrap ${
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
      {(isReady || latestPing) && !isCompleted && (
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
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-7 space-y-7">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#ECECE7]">
            <div>
              <p className="text-xs font-medium text-[#6B6B65]">
                {settings.venueName} · Live Order Status
              </p>
              <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
                {isCompleted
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
                  Est. {currentOrder.estimatedMinutes || settings.estimatedPrepMinutes} min ·{' '}
                  {elapsedMinutes === 0 ? 'Just now' : `${elapsedMinutes}m ago`}
                </span>
                {!isReady && !isCompleted && (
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
              <p className="font-mono tabular-nums text-4xl font-semibold text-[#141413] tracking-tight">
                #{currentOrder.tokenNumber}
              </p>
            </div>
          </div>

          {/* 4-Step Live Progress */}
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
            <span className="text-xs font-medium text-[#166534]">
              {currentOrder.paymentStatus === 'paid' ? 'Paid online' : 'Pay at counter'}
            </span>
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

          <button
            type="button"
            onClick={onOrderMore}
            className="w-full min-h-[46px] rounded-xl border border-[#141413] text-[#141413] hover:bg-[#141413] hover:text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Add Another Order
          </button>
        </div>
      </div>
    </section>
  );
}
