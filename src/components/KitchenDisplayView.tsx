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
  UserCheck,
  ShieldCheck,
  UtensilsCrossed,
  Plus,
  Trash2,
  XCircle,
  Lock,
  Save,
  Sparkles,
  Eye,
} from 'lucide-react';
import { DISH_IMAGE_PRESETS } from '../data/menu';
import type { AddDishInput } from '../hooks/useLiveOrders';
import type {
  MenuItem,
  Order,
  OrderStatus,
  Restaurant,
  SpiceLevel,
  VenueSettings,
} from '../types/order';
import { formatMoney } from '../utils/format';
import { DietIcon } from './DietIcon';
import { PublicKitchenShowcase } from './PublicKitchenShowcase';

type KitchenSubView = 'tickets' | 'menu' | 'profile';

interface KitchenDisplayViewProps {
  orders: Order[];
  restaurants: Restaurant[];
  activeRestaurant: Restaurant;
  settings: VenueSettings;
  soundEnabled: boolean;
  isAdminAuthenticated: boolean;
  canManageActiveOutlet: boolean;
  canSwitchOutlets: boolean;
  onSelectRestaurant: (restaurantId: string) => void;
  onToggleSound: () => void;
  onOpenLogin: () => void;
  onOpenMenu: () => void;
  onSelectItem: (item: MenuItem) => void;
  onQuickAddItem: (item: MenuItem) => void;
  onOrderCombo: (items: MenuItem[]) => void;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<Order>;
  onPingCustomer: (
    orderId: string,
    payload?: { message?: string; channel?: 'screen' | 'whatsapp' | 'sms' }
  ) => Promise<unknown>;
  onUpdateRestaurant: (restaurantId: string, patch: Partial<Restaurant>) => Promise<Restaurant>;
  onAddDish: (restaurantId: string, input: AddDishInput) => Promise<Restaurant>;
  onUpdateDish: (
    restaurantId: string,
    itemId: string,
    patch: Partial<MenuItem>
  ) => Promise<Restaurant>;
  onDeleteDish: (restaurantId: string, itemId: string) => Promise<Restaurant>;
}

function sanitizePhoneForLinks(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

function getFirstNameOnly(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first || 'Guest';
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
  activeRestaurant,
  settings,
  soundEnabled,
  isAdminAuthenticated,
  canManageActiveOutlet,
  canSwitchOutlets,
  onSelectRestaurant,
  onToggleSound,
  onOpenLogin,
  onOpenMenu,
  onSelectItem,
  onQuickAddItem,
  onOrderCombo,
  onUpdateStatus,
  onPingCustomer,
  onUpdateRestaurant,
  onAddDish,
  onUpdateDish,
  onDeleteDish,
}: KitchenDisplayViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [kitchenTab, setKitchenTab] = useState<KitchenSubView>('tickets');
  const [previewPublicPage, setPreviewPublicPage] = useState(false);
  const [mobileColumn, setMobileColumn] = useState<'placed' | 'preparing' | 'ready'>('placed');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAllOutlets, setShowAllOutlets] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pingFeedback, setPingFeedback] = useState<Record<string, string>>({});

  // Kitchen Menu Quick-Add state (visible only to logged-in admin)
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState('Omelette');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCost, setDishCost] = useState('');
  const [dishPrep, setDishPrep] = useState('10');
  const [dishSpice, setDishSpice] = useState<SpiceLevel>('Medium');
  const [dishIsVeg, setDishIsVeg] = useState(false);
  const [dishImage, setDishImage] = useState(DISH_IMAGE_PRESETS[0].url);
  const [dishBusy, setDishBusy] = useState(false);
  const [dishNotice, setDishNotice] = useState<string | null>(null);

  // Chef & Owner Profile editor state
  const [headOfChefName, setHeadOfChefName] = useState(
    activeRestaurant.headOfChefName || 'Master Chef Harish Chandra'
  );
  const [chefName, setChefName] = useState(activeRestaurant.chefName);
  const [chefSpecialty, setChefSpecialty] = useState(activeRestaurant.chefSpecialty);
  const [ownerName, setOwnerName] = useState(activeRestaurant.ownerName);
  const [ownerPhone, setOwnerPhone] = useState(activeRestaurant.ownerPhone);
  const [hygieneNote, setHygieneNote] = useState(activeRestaurant.kitchenHygieneNote);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setHeadOfChefName(activeRestaurant.headOfChefName || 'Master Chef Harish Chandra');
    setChefName(activeRestaurant.chefName);
    setChefSpecialty(activeRestaurant.chefSpecialty);
    setOwnerName(activeRestaurant.ownerName);
    setOwnerPhone(activeRestaurant.ownerPhone);
    setHygieneNote(activeRestaurant.kitchenHygieneNote);
  }, [activeRestaurant]);

  useEffect(() => {
    if (!canManageActiveOutlet && kitchenTab !== 'tickets') {
      setKitchenTab('tickets');
    }
  }, [canManageActiveOutlet, kitchenTab]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 10000);
    return () => window.clearInterval(id);
  }, []);

  const scopedOrders = useMemo(
    () =>
      showAllOutlets && canSwitchOutlets
        ? orders
        : orders.filter((o) => o.restaurantId === activeRestaurant.id),
    [orders, showAllOutlets, canSwitchOutlets, activeRestaurant.id]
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

  const handleKitchenAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(dishPrice);
    if (!dishName.trim() || !Number.isFinite(price) || price <= 0) return;
    setDishBusy(true);
    setDishNotice(null);
    try {
      const costVal = Number(dishCost);
      await onAddDish(activeRestaurant.id, {
        name: dishName.trim(),
        category: dishCategory.trim() || 'Specials',
        description: 'Freshly prepared to order in our live kitchen.',
        price,
        costPrice: Number.isFinite(costVal) && costVal > 0 ? costVal : Math.round(price * 0.4),
        prepMinutes: Math.max(1, Math.round(Number(dishPrep) || 10)),
        spiceLevel: dishSpice,
        isVeg: dishIsVeg,
        image: dishImage,
        includeDesiGheeOption: true,
      });
      setDishNotice(`Published "${dishName.trim()}" to the live menu.`);
      setDishName('');
      setDishPrice('');
      setDishCost('');
      window.setTimeout(() => setDishNotice(null), 3500);
    } finally {
      setDishBusy(false);
    }
  };

  const handleSaveKitchenProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileSaved(false);
    try {
      await onUpdateRestaurant(activeRestaurant.id, {
        headOfChefName: headOfChefName.trim(),
        chefName: chefName.trim(),
        chefSpecialty: chefSpecialty.trim(),
        ownerName: ownerName.trim(),
        ownerPhone: ownerPhone.trim(),
        kitchenHygieneNote: hygieneNote.trim(),
      });
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 3000);
    } finally {
      setProfileSaving(false);
    }
  };

  // Public visitors (and admins in preview mode) see the editorial Public Kitchen Sales & Showcase Page
  if (!canManageActiveOutlet || previewPublicPage) {
    return (
      <PublicKitchenShowcase
        restaurant={activeRestaurant}
        restaurants={restaurants}
        orders={orders}
        isAdminPreview={canManageActiveOutlet && previewPublicPage}
        onExitPreview={() => setPreviewPublicPage(false)}
        onSelectRestaurant={onSelectRestaurant}
        onOpenMenu={onOpenMenu}
        onSelectItem={onSelectItem}
        onQuickAddItem={onQuickAddItem}
        onOrderCombo={onOrderCombo}
        onOpenLogin={onOpenLogin}
      />
    );
  }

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
            {canManageActiveOutlet ? (
              <p className="mt-1 text-xs text-[#A3A6A1]">
                {order.customerName} ·{' '}
                <span className="font-mono tabular-nums text-[#D4D6D2]">
                  {order.customerPhone}
                </span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#A3A6A1]">
                Guest: {getFirstNameOnly(order.customerName)}
              </p>
            )}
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
            {canManageActiveOutlet && (
              <p className="text-[11px] text-[#838781] mt-0.5">
                {order.paymentStatus === 'paid' ? 'Paid' : 'Collect at counter'} ·{' '}
                <span className="font-mono tabular-nums text-[#D4D6D2]">
                  {formatMoney(order.total, settings.currencySymbol)}
                </span>
              </p>
            )}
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
                {canManageActiveOutlet && item.specialInstructions && (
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

        {/* Action Controls — Visible ONLY to Logged-In Restaurant/Super Admin */}
        {canManageActiveOutlet && (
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
        )}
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
              {activeRestaurant.name} ·{' '}
              {canManageActiveOutlet
                ? 'Admin Kitchen Operations & Menu Control'
                : 'Open Live Kitchen · Meet Our Team & Live Queue'}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
              {canManageActiveOutlet ? 'Kitchen Control Desk' : 'Live Open Kitchen'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {restaurants.length > 1 && canSwitchOutlets && (
              <select
                aria-label="Select kitchen outlet"
                value={showAllOutlets ? '__all__' : activeRestaurant.id}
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

            {!isAdminAuthenticated ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="min-h-[42px] px-4 rounded-xl bg-[#166534] hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Restaurant Admin Login
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPreviewPublicPage(true)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#1B1D1B] border border-[#2D302D] hover:border-[#454A45] text-xs font-semibold text-[#E5E7E3] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-[#86EFAC]" />
                  Public Kitchen Page
                </button>

                <button
                  type="button"
                  onClick={onToggleSound}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#1B1D1B] border border-[#2D302D] hover:border-[#454A45] text-xs font-semibold text-[#E5E7E3] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {soundEnabled ? (
                    <>
                      <Bell className="w-4 h-4 text-[#86EFAC]" />
                      Bell On
                    </>
                  ) : (
                    <>
                      <BellOff className="w-4 h-4 text-[#9B9F99]" />
                      Muted
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowCompleted((v) => !v)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#1B1D1B] border border-[#2D302D] hover:border-[#454A45] text-xs font-semibold text-[#E5E7E3] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <History className="w-4 h-4 text-[#9B9F99]" />
                  {showCompleted ? 'Hide Served' : `Served (${completedOrders.length})`}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Publicly Visible Chef & Owner Showcase Card */}
        <section
          aria-label="Chef and owner details"
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#D97706]/20 text-[#FBBF24] flex items-center justify-center shrink-0">
              <ChefHat className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9B9F99]">
                Head Chef on Duty
              </p>
              <p className="mt-0.5 text-base font-semibold text-white">
                {activeRestaurant.chefName}
              </p>
              <p className="mt-1 text-xs text-[#B6B9B4] leading-relaxed">
                {activeRestaurant.chefSpecialty}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#166534]/25 text-[#86EFAC] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9B9F99]">
                Restaurant Owner
              </p>
              <p className="mt-0.5 text-base font-semibold text-white">
                {activeRestaurant.ownerName}
              </p>
              <p className="mt-1 text-xs text-[#D4D6D2] font-mono tabular-nums">
                {activeRestaurant.ownerPhone}
              </p>
              <p className="mt-0.5 text-[11px] text-[#8E938C] truncate">
                {activeRestaurant.address}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#272B27] text-[#86EFAC] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9B9F99]">
                Kitchen Standard
              </p>
              <p className="mt-0.5 text-sm font-semibold text-white leading-snug">
                {activeRestaurant.kitchenHygieneNote}
              </p>
              <p className="mt-1.5 text-xs text-[#9B9F99] font-mono tabular-nums">
                Avg cook time: {activeRestaurant.estimatedPrepMinutes} min ·{' '}
                {activeRestaurant.menu.filter((m) => m.isAvailable !== false).length} dishes active
              </p>
            </div>
          </div>
        </section>

        {/* Admin Kitchen Sub-Navigation (Tickets / Customize Menu / Edit Chef & Owner) */}
        {canManageActiveOutlet && (
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#1B1D1B] border border-[#2D302D] w-fit max-w-full overflow-x-auto">
            {(
              [
                {
                  id: 'tickets',
                  label: `Live Orders (${placedOrders.length + preparingOrders.length + readyOrders.length})`,
                  icon: ChefHat,
                },
                {
                  id: 'menu',
                  label: `Customize Menu (${activeRestaurant.menu.length})`,
                  icon: UtensilsCrossed,
                },
                { id: 'profile', label: 'Edit Chef & Owner', icon: ShieldCheck },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setKitchenTab(tab.id)}
                  className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                    kitchenTab === tab.id
                      ? 'bg-[#F3F3EF] text-[#121312]'
                      : 'text-[#A3A6A1] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {/* ── VIEW 1: LIVE KITCHEN QUEUE BOARD ───────────────────────────── */}
        {kitchenTab === 'tickets' && (
          <>
            {/* Summary Metrics Bar */}
            <div className="grid grid-cols-3 gap-3 sm:gap-5">
              <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-4 py-3.5">
                <p className="text-xs text-[#9B9F99]">In Queue</p>
                <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-white">
                  {placedOrders.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-4 py-3.5">
                <p className="text-xs text-[#9B9F99]">Preparing Now</p>
                <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#FBBF24]">
                  {preparingOrders.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-4 py-3.5">
                <p className="text-xs text-[#9B9F99]">Ready at Counter</p>
                <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#86EFAC]">
                  {readyOrders.length}
                </p>
              </div>
            </div>

            {/* Mobile Column Switcher */}
            <div className="lg:hidden grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#1B1D1B] border border-[#2D302D]">
              {(
                [
                  { key: 'placed', label: `Queue (${placedOrders.length})` },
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
                    No new tickets waiting right now.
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
                    No orders currently on the tawa.
                  </div>
                ) : (
                  preparingOrders.map(renderTicket)
                )}
              </div>

              {/* Column 3: Ready */}
              <div className={`space-y-4 ${mobileColumn !== 'ready' ? 'hidden lg:block' : ''}`}>
                <div className="flex items-baseline justify-between">
                  <h2 className="font-sans text-sm font-semibold text-[#86EFAC]">
                    03. Ready for Pickup
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-[#9B9F99]">
                    {readyOrders.length}
                  </span>
                </div>
                {readyOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#2D302D] p-8 text-center text-xs text-[#838781]">
                    Ready orders appear here as soon as the chef completes them.
                  </div>
                ) : (
                  readyOrders.map(renderTicket)
                )}
              </div>
            </div>

            {/* Completed History Table (Admin Only) */}
            {canManageActiveOutlet && showCompleted && (
              <section className="pt-6 border-t border-[#252825] space-y-4">
                <h2 className="font-sans text-sm font-semibold text-white">Recently Handed Over</h2>
                {completedOrders.length === 0 ? (
                  <p className="text-xs text-[#838781]">No completed orders yet.</p>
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
                        {completedOrders.slice(0, 20).map((ord) => (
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
          </>
        )}

        {/* ── VIEW 2: INLINE KITCHEN MENU CUSTOMIZATION (ADMIN ONLY) ─────── */}
        {canManageActiveOutlet && kitchenTab === 'menu' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleKitchenAddDish}
              className="lg:col-span-5 rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 sm:p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  Add Dish from Kitchen
                </h2>
                <p className="text-xs text-[#9B9F99] mt-0.5">
                  Instantly publishes to {activeRestaurant.name}&apos;s QR customer menu.
                </p>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  required
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder="Dish name (e.g. Cheese Paneer Omelette)"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white placeholder:text-[#6B6F6A]"
                />

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={dishCategory}
                    onChange={(e) => setDishCategory(e.target.value)}
                    placeholder="Category"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-xs text-white"
                  />
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#121312] border border-[#2D302D]">
                    <button
                      type="button"
                      onClick={() => setDishIsVeg(true)}
                      className={`min-h-[32px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        dishIsVeg ? 'bg-[#166534] text-white' : 'text-[#9B9F99]'
                      }`}
                    >
                      Veg
                    </button>
                    <button
                      type="button"
                      onClick={() => setDishIsVeg(false)}
                      className={`min-h-[32px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        !dishIsVeg ? 'bg-[#991B1B] text-white' : 'text-[#9B9F99]'
                      }`}
                    >
                      Non-Veg
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <input
                    type="number"
                    min={1}
                    required
                    value={dishPrice}
                    onChange={(e) => setDishPrice(e.target.value)}
                    placeholder="Price ₹"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] font-mono text-xs text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={dishCost}
                    onChange={(e) => setDishCost(e.target.value)}
                    placeholder="Cost ₹"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] font-mono text-xs text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={dishPrep}
                    onChange={(e) => setDishPrep(e.target.value)}
                    placeholder="Min"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] font-mono text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={dishSpice}
                    onChange={(e) => setDishSpice(e.target.value as SpiceLevel)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] text-xs text-white"
                  >
                    <option value="Non-Spicy">Non-Spicy</option>
                    <option value="Mild">Mild</option>
                    <option value="Medium">Medium</option>
                    <option value="Spicy">Spicy</option>
                  </select>
                  <select
                    value={dishImage}
                    onChange={(e) => setDishImage(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] text-xs text-white"
                  >
                    {DISH_IMAGE_PRESETS.map((p) => (
                      <option key={p.url} value={p.url}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {dishNotice && <p className="text-xs font-medium text-[#86EFAC]">{dishNotice}</p>}

              <button
                type="submit"
                disabled={dishBusy}
                className="w-full min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#15803D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {dishBusy ? 'Adding...' : 'Add Dish to Live Menu'}
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-xl font-semibold text-white">
                  Active Kitchen Menu ({activeRestaurant.menu.length})
                </h2>
                <span className="text-xs text-[#9B9F99]">Pause out-of-stock or remove items</span>
              </div>

              <div className="divide-y divide-[#252825] max-h-[520px] overflow-y-auto pr-1">
                {activeRestaurant.menu.map((item) => {
                  const available = item.isAvailable !== false;
                  return (
                    <div
                      key={item.id}
                      className="py-3 first:pt-0 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <DietIcon isVeg={item.isVeg} />
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{item.name}</p>
                          <p className="text-[11px] text-[#9B9F99]">
                            {item.category} · {formatMoney(item.price, settings.currencySymbol)} ·{' '}
                            {item.prepMinutes}m
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDish(activeRestaurant.id, item.id, { isAvailable: !available })
                          }
                          className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            available
                              ? 'bg-[#166534]/25 text-[#86EFAC]'
                              : 'bg-[#272B27] text-[#9B9F99]'
                          }`}
                        >
                          {available ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              In Stock
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" />
                              Paused
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => onDeleteDish(activeRestaurant.id, item.id)}
                          className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-[#9B9F99] hover:text-[#FCA5A5] hover:bg-[#450A0A]/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── VIEW 3: EDIT CHEF & OWNER DETAILS (ADMIN ONLY) ─────────────── */}
        {canManageActiveOutlet && kitchenTab === 'profile' && (
          <form
            onSubmit={handleSaveKitchenProfile}
            className="max-w-2xl rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Public Chef &amp; Owner Details
              </h2>
              <p className="text-xs text-[#9B9F99] mt-0.5">
                These details are displayed publicly on the Open Kitchen screen for customer trust.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#B6B9B4] mb-1">
                  Head of Chef (Culinary Director)
                </label>
                <input
                  type="text"
                  required
                  value={headOfChefName}
                  onChange={(e) => setHeadOfChefName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B6B9B4] mb-1">Head Chef on Duty</label>
                <input
                  type="text"
                  required
                  value={chefName}
                  onChange={(e) => setChefName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B6B9B4] mb-1">Owner Name</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B6B9B4] mb-1">Owner Contact Phone</label>
                <input
                  type="tel"
                  required
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] font-mono text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#B6B9B4] mb-1">Kitchen Standard / Hygiene Note</label>
              <input
                type="text"
                value={hygieneNote}
                onChange={(e) => setHygieneNote(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-[#B6B9B4] mb-1">Chef Specialty &amp; Bio</label>
              <input
                type="text"
                value={chefSpecialty}
                onChange={(e) => setChefSpecialty(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
              />
            </div>

            {profileSaved && (
              <p className="text-xs font-medium text-[#86EFAC]">
                Chef &amp; Owner details updated live.
              </p>
            )}

            <button
              type="submit"
              disabled={profileSaving}
              className="min-h-[44px] px-5 rounded-xl bg-[#166534] hover:bg-[#15803D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {profileSaving ? 'Saving...' : 'Save Kitchen Profile'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
