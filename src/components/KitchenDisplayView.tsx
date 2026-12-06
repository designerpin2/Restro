import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  ChefHat,
  CheckCircle2,
  Clock,
  MessageSquare,
  Phone,
  Send,
  History,
} from 'lucide-react';
import type { Order, OrderStatus, Restaurant, VenueSettings } from '../types/order';
import { formatMoney } from '../utils/format';
import { DietIcon } from './DietIcon';

interface KitchenDisplayViewProps {
  orders: Order[];
  restaurants: Restaurant[];
  activeRestaurantId: string;
  settings: VenueSettings;
  soundEnabled: boolean;
  onSelectRestaurant: (restaurantId: string) => void;
  onToggleSound: () => void;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<Order>;
  onPingCustomer: (
    orderId: string,
    payload?: { message?: string; channel?: 'screen' | 'whatsapp' | 'sms' }
  ) => Promise<unknown>;
}

function sanitizePhoneForLinks(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

function buildPickupText(order: Order, venueName: string): string {
  if (order.fulfillmentType === 'dine_in' && order.tableNumber) {
    return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${venueName} is ready and coming to Table ${order.tableNumber}!`;
  }
  return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${venueName} is ready! You can pick it up from the counter.`;
}

function formatFulfillmentShort(order: Order): string {
  if (order.fulfillmentType === 'dine_in') {
    return `Table ${order.tableNumber ?? '—'}`;
  }
  if (order.fulfillmentType === 'takeaway') {
    return 'Takeaway';
  }
  return 'Counter Queue';
}

export function KitchenDisplayView({
  orders,
  restaurants,
  activeRestaurantId,
  settings,
  soundEnabled,
  onSelectRestaurant,
  onToggleSound,
  onUpdateStatus,
  onPingCustomer,
}: KitchenDisplayViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mobileColumn, setMobileColumn] = useState<'placed' | 'preparing' | 'ready'>('placed');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAllOutlets, setShowAllOutlets] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pingFeedback, setPingFeedback] = useState<Record<string, string>>({});

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 10000);
    return () => window.clearInterval(id);
  }, []);

  const scopedOrders = useMemo(
    () => (showAllOutlets ? orders : orders.filter((o) => o.restaurantId === activeRestaurantId)),
    [orders, showAllOutlets, activeRestaurantId]
  );

  // Order-wise FIFO sorting (oldest token first for active kitchen fulfillment)
  const { placedOrders, preparingOrders, readyOrders, completedOrders } = useMemo(() => {
    const byOldest = (a: Order, b: Order) => a.tokenNumber - b.tokenNumber;
    const byNewest = (a: Order, b: Order) => b.tokenNumber - a.tokenNumber;
    return {
      placedOrders: scopedOrders.filter((o) => o.status === 'placed').sort(byOldest),
      preparingOrders: scopedOrders.filter((o) => o.status === 'preparing').sort(byOldest),
      readyOrders: scopedOrders.filter((o) => o.status === 'ready').sort(byOldest),
      completedOrders: scopedOrders.filter((o) => o.status === 'completed').sort(byNewest),
    };
  }, [scopedOrders]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyId(orderId);
    try {
      await onUpdateStatus(orderId, nextStatus);
      if (nextStatus === 'ready') {
        setPingFeedback((prev) => ({ ...prev, [orderId]: 'Ready alert sent to phone' }));
        window.setTimeout(() => {
          setPingFeedback((prev) => {
            const copy = { ...prev };
            delete copy[orderId];
            return copy;
          });
        }, 3500);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleScreenPing = async (order: Order) => {
    setBusyId(order.id);
    try {
      await onPingCustomer(order.id, {
        message: buildPickupText(order, settings.venueName),
        channel: 'screen',
      });
      setPingFeedback((prev) => ({ ...prev, [order.id]: 'Pinged customer screen' }));
      window.setTimeout(() => {
        setPingFeedback((prev) => {
          const copy = { ...prev };
          delete copy[order.id];
          return copy;
        });
      }, 3000);
    } finally {
      setBusyId(null);
    }
  };

  const renderTicket = (order: Order) => {
    const elapsedMin = Math.max(
      0,
      Math.floor((nowMs - new Date(order.createdAt).getTime()) / 60000)
    );
    const isUrgent = elapsedMin >= 10 && order.status !== 'ready' && order.status !== 'completed';
    const isBusy = busyId === order.id;
    const cleanPhone = sanitizePhoneForLinks(order.customerPhone);
    const readyText = buildPickupText(order, settings.venueName);
    const whatsappHref = `https://wa.me/${cleanPhone.replace(/\+/g, '')}?text=${encodeURIComponent(
      readyText
    )}`;
    const smsHref = `sms:${cleanPhone}?body=${encodeURIComponent(readyText)}`;

    return (
      <article
        key={order.id}
        className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-4 sm:p-5 space-y-4 text-[#F3F3EF]"
      >
        {/* Ticket Header */}
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#2A2D2A]">
          <div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono tabular-nums text-2xl font-semibold text-white tracking-tight">
                #{order.tokenNumber}
              </span>
              <span className="text-xs font-semibold text-[#A6D5B4]">
                {formatFulfillmentShort(order)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#A3A6A1]">
              {order.customerName} ·{' '}
              <span className="font-mono tabular-nums text-[#D4D6D2]">{order.customerPhone}</span>
            </p>
          </div>

          <div className="text-right shrink-0">
            <span
              className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-semibold ${
                isUrgent ? 'text-[#FBBF24]' : 'text-[#A3A6A1]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {elapsedMin}m / {order.estimatedMinutes || settings.estimatedPrepMinutes}m
            </span>
            <p className="text-[11px] text-[#838781] mt-0.5">
              {order.paymentStatus === 'paid' ? 'Paid' : 'Collect at counter'} ·{' '}
              <span className="font-mono tabular-nums text-[#D4D6D2]">
                {formatMoney(order.total, settings.currencySymbol)}
              </span>
            </p>
          </div>
        </div>

        {/* Itemized Kitchen Prep List */}
        <ul className="space-y-3">
          {order.items.map((item) => {
            const hasGhee = item.selectedModifiers.some((m) =>
              m.optionLabel.toLowerCase().includes('desi ghee')
            );
            return (
              <li key={item.cartItemId} className="space-y-1">
                <div className="flex items-center gap-2 text-sm">
                  <DietIcon isVeg={item.isVeg} />
                  <span className="font-mono tabular-nums font-semibold text-[#FBBF24] shrink-0">
                    {item.quantity}x
                  </span>
                  <span className="font-semibold text-white leading-snug">{item.name}</span>
                </div>
                {item.selectedModifiers.length > 0 && (
                  <p
                    className={`pl-6 text-xs leading-relaxed ${
                      hasGhee ? 'text-[#FDE68A] font-medium' : 'text-[#B6B9B4]'
                    }`}
                  >
                    {item.selectedModifiers.map((m) => m.optionLabel).join(' · ')}
                  </p>
                )}
                {item.specialInstructions && (
                  <p className="pl-6 text-xs font-medium text-[#FCD34D]">
                    Note: {item.specialInstructions}
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        {/* Ping Feedback */}
        {pingFeedback[order.id] && (
          <p className="text-xs font-medium text-[#86EFAC]">{pingFeedback[order.id]}</p>
        )}

        {/* Action Controls */}
        <div className="pt-3 border-t border-[#2A2D2A] space-y-2.5">
          {order.status === 'placed' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleStatusChange(order.id, 'preparing')}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#D97706] hover:bg-[#B45309] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ChefHat className="w-4 h-4" />
              Start Preparing
            </button>
          )}

          {order.status === 'preparing' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleStatusChange(order.id, 'ready')}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Mark Ready &amp; Ping Customer
            </button>
          )}

          {order.status === 'ready' && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleScreenPing(order)}
                  className="min-h-[42px] px-2.5 rounded-xl bg-[#166534] hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  Ping App
                </button>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() =>
                    onPingCustomer(order.id, { message: readyText, channel: 'whatsapp' })
                  }
                  className="min-h-[42px] px-2.5 rounded-xl bg-[#272B27] hover:bg-[#323732] border border-[#3A3F3A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  WhatsApp
                </a>
                <a
                  href={smsHref}
                  onClick={() => onPingCustomer(order.id, { message: readyText, channel: 'sms' })}
                  className="min-h-[42px] px-2.5 rounded-xl bg-[#272B27] hover:bg-[#323732] border border-[#3A3F3A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  SMS
                </a>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleStatusChange(order.id, 'completed')}
                className="w-full min-h-[42px] px-4 rounded-xl bg-[#272B27] hover:bg-[#353A35] text-[#D4D6D2] text-xs font-semibold transition-colors cursor-pointer"
              >
                Mark Handed Over
              </button>

              {order.pings.length > 0 && (
                <p className="text-[11px] text-[#8E938C] font-mono tabular-nums text-center">
                  Last pinged at{' '}
                  {new Date(order.pings[0].sentAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  ({order.pings.length} sent)
                </p>
              )}
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#121312] text-[#F3F3EF] pb-24 lg:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* KDS Control Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#252825]">
          <div>
            <p className="text-xs font-medium text-[#9B9F99]">
              {settings.venueName} · FIFO Order-Wise Kitchen Queue
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
              Kitchen Display Screen
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {restaurants.length > 1 && (
              <select
                aria-label="Select kitchen outlet"
                value={showAllOutlets ? '__all__' : activeRestaurantId}
                onChange={(e) => {
                  if (e.target.value === '__all__') {
                    setShowAllOutlets(true);
                  } else {
                    setShowAllOutlets(false);
                    onSelectRestaurant(e.target.value);
                  }
                }}
                className="min-h-[42px] px-3 rounded-xl bg-[#1B1D1B] border border-[#2D302D] text-xs font-semibold text-[#E5E7E3]"
              >
                <option value="__all__">All Kitchens ({restaurants.length})</option>
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={onToggleSound}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#1B1D1B] border border-[#2D302D] hover:border-[#454A45] text-xs font-semibold text-[#E5E7E3] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              {soundEnabled ? (
                <>
                  <Bell className="w-4 h-4 text-[#86EFAC]" />
                  Ticket Bell On
                </>
              ) : (
                <>
                  <BellOff className="w-4 h-4 text-[#9B9F99]" />
                  Ticket Bell Muted
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#1B1D1B] border border-[#2D302D] hover:border-[#454A45] text-xs font-semibold text-[#E5E7E3] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <History className="w-4 h-4 text-[#9B9F99]" />
              {showCompleted
                ? 'Hide Completed'
                : `Completed (${completedOrders.length})`}
            </button>
          </div>
        </div>

        {/* Summary Metrics Bar */}
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-4 py-3.5">
            <p className="text-xs text-[#9B9F99]">New Queue</p>
            <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-white">
              {placedOrders.length}
            </p>
          </div>
          <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-4 py-3.5">
            <p className="text-xs text-[#9B9F99]">Preparing</p>
            <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#FBBF24]">
              {preparingOrders.length}
            </p>
          </div>
          <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-4 py-3.5">
            <p className="text-xs text-[#9B9F99]">Ready to Ping</p>
            <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#86EFAC]">
              {readyOrders.length}
            </p>
          </div>
        </div>

        {/* Mobile Column Switcher */}
        <div className="lg:hidden grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#1B1D1B] border border-[#2D302D]">
          {(
            [
              { key: 'placed', label: `New (${placedOrders.length})` },
              { key: 'preparing', label: `Prep (${preparingOrders.length})` },
              { key: 'ready', label: `Ready (${readyOrders.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMobileColumn(tab.key)}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mobileColumn === tab.key
                  ? 'bg-[#F3F3EF] text-[#121312]'
                  : 'text-[#A3A6A1] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 3-Column Kitchen Board */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Column 1: Incoming Queue */}
          <div className={`space-y-4 ${mobileColumn !== 'placed' ? 'hidden lg:block' : ''}`}>
            <div className="flex items-baseline justify-between">
              <h2 className="font-sans text-sm font-semibold text-white">
                01. Incoming Queue (FIFO)
              </h2>
              <span className="font-mono tabular-nums text-xs text-[#9B9F99]">
                {placedOrders.length}
              </span>
            </div>
            {placedOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#2D302D] p-8 text-center text-xs text-[#838781]">
                No new tickets waiting. Orders placed by customers appear here instantly.
              </div>
            ) : (
              placedOrders.map(renderTicket)
            )}
          </div>

          {/* Column 2: Preparing */}
          <div className={`space-y-4 ${mobileColumn !== 'preparing' ? 'hidden lg:block' : ''}`}>
            <div className="flex items-baseline justify-between">
              <h2 className="font-sans text-sm font-semibold text-[#FBBF24]">
                02. Preparing Now
              </h2>
              <span className="font-mono tabular-nums text-xs text-[#9B9F99]">
                {preparingOrders.length}
              </span>
            </div>
            {preparingOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#2D302D] p-8 text-center text-xs text-[#838781]">
                Tap &ldquo;Start Preparing&rdquo; on an incoming ticket to notify the customer.
              </div>
            ) : (
              preparingOrders.map(renderTicket)
            )}
          </div>

          {/* Column 3: Ready & Ping */}
          <div className={`space-y-4 ${mobileColumn !== 'ready' ? 'hidden lg:block' : ''}`}>
            <div className="flex items-baseline justify-between">
              <h2 className="font-sans text-sm font-semibold text-[#86EFAC]">
                03. Ready · Ping Customer
              </h2>
              <span className="font-mono tabular-nums text-xs text-[#9B9F99]">
                {readyOrders.length}
              </span>
            </div>
            {readyOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#2D302D] p-8 text-center text-xs text-[#838781]">
                Completed items ready for pickup or table service show up here with direct customer
                ping buttons.
              </div>
            ) : (
              readyOrders.map(renderTicket)
            )}
          </div>
        </div>

        {/* Completed History Table */}
        {showCompleted && (
          <section className="pt-6 border-t border-[#252825] space-y-4">
            <h2 className="font-sans text-sm font-semibold text-white">Recently Handed Over</h2>
            {completedOrders.length === 0 ? (
              <p className="text-xs text-[#838781]">No completed orders yet today.</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#2D302D] bg-[#1B1D1B]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2D302D] text-[#9B9F99]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Token</th>
                      <th className="px-4 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium">Mode</th>
                      <th className="px-4 py-3 font-medium">Items</th>
                      <th className="px-4 py-3 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252825] text-[#D4D6D2]">
                    {completedOrders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="px-4 py-3 font-mono tabular-nums font-semibold text-white">
                          #{ord.tokenNumber}
                        </td>
                        <td className="px-4 py-3">
                          {ord.customerName} ·{' '}
                          <span className="font-mono text-[#9B9F99]">{ord.customerPhone}</span>
                        </td>
                        <td className="px-4 py-3">{formatFulfillmentShort(ord)}</td>
                        <td className="px-4 py-3">
                          {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-right text-white">
                          {formatMoney(ord.total, settings.currencySymbol)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
