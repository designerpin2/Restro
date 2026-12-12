import { useEffect } from 'react';
import {
  ArrowUpRight,
  Check,
  ChefHat,
  Clock,
  Copy,
  Link2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RotateCcw,
  Store,
  Trash2,
  User,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  getRestaurantBaseOrigin,
  getRestaurantLoginUrl,
  getRestaurantPublicUrl,
} from '../firebase';
import { formatMoney } from '../utils/format';
import {
  formatDeleteExpiryDate,
  formatDeleteRemaining,
  getRestaurantDeleteRemainingMs,
  isRestaurantSoftDeleted,
} from '../utils/restaurantDeletion';
import { getRestaurantRouteSlug } from '../utils/routes';
import { DietIcon } from './DietIcon';
import type { AdminEmailGrant, Order, Restaurant } from '../types/order';

interface SuperAdminRestaurantDrawerProps {
  restaurant: Restaurant | null;
  orders: Order[];
  adminEmailGrants: AdminEmailGrant[];
  copiedKey: string | null;
  onCopyText: (key: string, text: string) => void;
  onClose: () => void;
  onEdit: (restaurant: Restaurant) => void;
  onRequestDelete?: (restaurant: Restaurant) => void;
  onRestore?: (restaurant: Restaurant) => void;
  isRestoring?: boolean;
  onOpenMenu: (restaurantId: string) => void;
  onOpenTrack?: (restaurantId: string) => void;
  onOpenKitchen: (restaurantId: string) => void;
  onOpenAdmin: (restaurantId: string) => void;
}


export function SuperAdminRestaurantDrawer({
  restaurant,
  orders,
  adminEmailGrants,
  copiedKey,
  onCopyText,
  onClose,
  onEdit,
  onRequestDelete,
  onRestore,
  isRestoring = false,
  onOpenMenu,
  onOpenTrack,
  onOpenKitchen,
  onOpenAdmin,
}: SuperAdminRestaurantDrawerProps) {
  useEffect(() => {
    if (!restaurant) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [restaurant, onClose]);

  if (!restaurant) return null;

  const slug = getRestaurantRouteSlug(restaurant);
  const origin = getRestaurantBaseOrigin(restaurant.customUrl);
  const publicUrl = getRestaurantPublicUrl(restaurant.customUrl, restaurant.id, restaurant.username);
  const loginUrl = getRestaurantLoginUrl(restaurant.customUrl, restaurant.id, restaurant.username);
  const trackUrl = `${origin}/${encodeURIComponent(slug)}/track`;
  const kitchenUrl = `${origin}/${encodeURIComponent(slug)}/kitchen/live-orders`;
  const adminUrl = `${origin}/${encodeURIComponent(slug)}/admin/daily-pnl`;

  const rOrders = orders.filter((o) => o.restaurantId === restaurant.id);
  const billableOrders = rOrders.filter((o) => o.status !== 'cancelled');
  const totalSales = billableOrders.reduce((s, o) => s + o.total, 0);
  const foodCost = billableOrders.reduce(
    (s, o) => s + (o.estimatedCost || Math.round(o.total * 0.4)),
    0
  );
  const opsCost = restaurant.expenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = totalSales - foodCost - opsCost;
  const activeKitchenCount = rOrders.filter(
    (o) => o.status !== 'completed' && o.status !== 'cancelled'
  ).length;
  const cancelledCount = rOrders.filter((o) => o.status === 'cancelled').length;

  const teamGrants = adminEmailGrants.filter(
    (g) => g.role === 'restro_admin' && g.restaurantId === restaurant.id
  );

  const portalLinks = [
    {
      key: `drawer-pub-${restaurant.id}`,
      label: 'Public Customer Menu',
      path: `/${slug}/menu`,
      url: publicUrl,
      onOpen: () => {
        onClose();
        onOpenMenu(restaurant.id);
      },
    },
    {
      key: `drawer-login-${restaurant.id}`,
      label: 'Restaurant Admin Login',
      path: `/${slug}/login`,
      url: loginUrl,
      onOpen: undefined,
    },
    {
      key: `drawer-track-${restaurant.id}`,
      label: 'Customer Order Tracking',
      path: `/${slug}/track`,
      url: trackUrl,
      onOpen: onOpenTrack
        ? () => {
            onClose();
            onOpenTrack(restaurant.id);
          }
        : undefined,
    },
    {
      key: `drawer-kitchen-${restaurant.id}`,
      label: 'Kitchen Live Orders',
      path: `/${slug}/kitchen/live-orders`,
      url: kitchenUrl,
      onOpen: () => {
        onClose();
        onOpenKitchen(restaurant.id);
      },
    },
    {
      key: `drawer-admin-${restaurant.id}`,
      label: 'Daily P&L & Menu Admin',
      path: `/${slug}/admin/daily-pnl`,
      url: adminUrl,
      onOpen: () => {
        onClose();
        onOpenAdmin(restaurant.id);
      },
    },
  ];

  const isDeleted = isRestaurantSoftDeleted(restaurant);
  const deleteRemainingMs = getRestaurantDeleteRemainingMs(restaurant);
  const deleteRemainingLabel = formatDeleteRemaining(deleteRemainingMs);
  const deleteExpiryDate = formatDeleteExpiryDate(restaurant.deletedAt);

  const statusText = isDeleted
    ? `Scheduled for Deletion · ${deleteRemainingLabel}`
    : !restaurant.isActive
      ? 'Paused'
      : restaurant.acceptingOrders === false
        ? 'Active · Orders Paused'
        : 'Active · Orders Open';

  const statusClass = isDeleted
    ? 'text-[#B91C1C]'
    : !restaurant.isActive
      ? 'text-[#B91C1C]'
      : restaurant.acceptingOrders === false
        ? 'text-[#B45309]'
        : 'text-[#166534]';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141413]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-restaurant-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:w-[90vw] lg:w-[80vw] max-w-[1280px] h-[100dvh] bg-[#FAF9F7] border-l border-[#E5E5E0] shadow-2xl flex flex-col overflow-hidden">
        {/* Sticky Drawer Header */}
        <header className="shrink-0 bg-white border-b border-[#E5E5E0] px-5 sm:px-7 py-4 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#6B6B65] flex-wrap">
                <span className="font-mono text-[#141413] font-medium">/{slug}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${statusClass}`}>{statusText}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {restaurant.venueMode === 'street_counter'
                    ? 'Street Counter (Queue Only)'
                    : 'Cafe & Tables (Dine-In + Takeaway)'}
                </span>
              </div>
              <h2
                id="drawer-restaurant-title"
                className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413] truncate"
              >
                {restaurant.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#575752]">{restaurant.subtitle}</p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close restaurant details"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#575752] hover:text-[#141413] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isDeleted && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#7F1D1D]">
                <p className="font-semibold">
                  Scheduled for permanent deletion · {deleteRemainingLabel}
                </p>
                <p className="mt-0.5 text-[#991B1B]">
                  All restaurant details will automatically vanish on {deleteExpiryDate}. Restore now to reactivate this outlet immediately.
                </p>
              </div>
              {onRestore && (
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={() => onRestore(restaurant)}
                  className="min-h-[38px] px-4 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {isRestoring ? 'Restoring...' : 'Restore Restaurant'}
                </button>
              )}
            </div>
          )}

          {/* Primary Outlet Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {isDeleted ? (
                onRestore && (
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => onRestore(restaurant)}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isRestoring ? 'Restoring...' : 'Add Back / Restore'}
                  </button>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(restaurant);
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Restaurant
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMenu(restaurant.id);
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Store className="w-3.5 h-3.5" />
                    Customer Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenKitchen(restaurant.id);
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <ChefHat className="w-3.5 h-3.5" />
                    Kitchen Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin(restaurant.id);
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    P&amp;L &amp; Menu Admin
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            {!isDeleted && onRequestDelete && (
              <button
                type="button"
                onClick={() => onRequestDelete(restaurant)}
                className="min-h-[38px] px-3.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Restaurant
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-6">
          {/* 1. Financial & Kitchen Summary Strip */}
          <section aria-label="Financial summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-[#E5E5E0] p-4">
              <p className="text-[11px] font-medium text-[#6B6B65]">Total Sales</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-[#141413]">
                {formatMoney(totalSales, restaurant.currencySymbol)}
              </p>
              <p className="mt-1 text-[11px] text-[#575752] font-mono tabular-nums">
                {billableOrders.length} billable · {cancelledCount} cancelled
              </p>
            </div>

            <div className="bg-white rounded-xl border border-[#E5E5E0] p-4">
              <p className="text-[11px] font-medium text-[#6B6B65]">Orders &amp; Live Queue</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-[#141413]">
                {rOrders.length}
              </p>
              <p className="mt-1 text-[11px] text-[#B45309] font-mono tabular-nums font-medium">
                {activeKitchenCount} active in kitchen
              </p>
            </div>

            <div className="bg-white rounded-xl border border-[#E5E5E0] p-4">
              <p className="text-[11px] font-medium text-[#6B6B65]">Food + Ops Expenses</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-[#141413]">
                {formatMoney(foodCost + opsCost, restaurant.currencySymbol)}
              </p>
              <p className="mt-1 text-[11px] text-[#575752] font-mono tabular-nums">
                Food {formatMoney(foodCost, restaurant.currencySymbol)} · Ops{' '}
                {formatMoney(opsCost, restaurant.currencySymbol)}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-[#E5E5E0] p-4">
              <p className="text-[11px] font-medium text-[#6B6B65]">Net Profit</p>
              <p
                className={`mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold ${
                  netProfit >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
                }`}
              >
                {formatMoney(netProfit, restaurant.currencySymbol)}
              </p>
              <p className="mt-1 text-[11px] text-[#575752]">
                {restaurant.menu.length} dishes · {restaurant.estimatedPrepMinutes} min prep
              </p>
            </div>
          </section>

          {/* 2. Portal URLs & 1-Click Copy Table */}
          <section className="bg-white rounded-xl border border-[#E5E5E0] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#ECECE7] flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#141413] inline-flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#166534]" />
                Direct Outlet URLs
              </h3>
              <span className="text-[11px] font-mono text-[#6B6B65]">/{slug}/...</span>
            </div>
            <div className="divide-y divide-[#ECECE7]">
              {portalLinks.map((link) => {
                const isCopied = copiedKey === link.key;
                return (
                  <div
                    key={link.key}
                    className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#141413]">{link.label}</p>
                      <p className="font-mono text-[11px] text-[#575752] break-all">{link.url}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onCopyText(link.key, link.url)}
                        className="min-h-[34px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-[#141413] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#166534]" />
                            <span className="text-[#166534]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#575752]" />
                            Copy URL
                          </>
                        )}
                      </button>
                      {link.onOpen && (
                        <button
                          type="button"
                          onClick={link.onOpen}
                          className="min-h-[34px] px-3 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#166534] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          Open
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Outlet Profile, Owner, Chef & Authorized Team */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 bg-white rounded-xl border border-[#E5E5E0] p-4 sm:p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#141413] inline-flex items-center gap-2">
                <User className="w-4 h-4 text-[#166534]" />
                Outlet Profile, Owner &amp; Kitchen Leadership
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-xs">
                <div>
                  <dt className="text-[#6B6B65] inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    Address
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#141413]">
                    {restaurant.address || 'Not set'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B6B65] inline-flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    Outlet Phone
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#141413]">
                    {restaurant.phoneNumbers.length > 0
                      ? restaurant.phoneNumbers.join(', ')
                      : 'Not set'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B6B65] inline-flex items-center gap-1">
                    <Mail className="w-3 h-3" />
                    Restaurant Contact Email
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#141413] break-all">
                    {restaurant.restaurantEmail || 'Not set'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B6B65] inline-flex items-center gap-1">
                    <Mail className="w-3 h-3 text-[#166534]" />
                    Primary Admin Login Email
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#166534] break-all">
                    {restaurant.adminEmail || 'Not assigned yet'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B6B65]">Owner</dt>
                  <dd className="mt-0.5 font-medium text-[#141413]">
                    {restaurant.ownerName || '—'} ·{' '}
                    <span className="font-mono text-[#575752]">{restaurant.ownerPhone || '—'}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B6B65]">Head of Chef / On-Duty Chef</dt>
                  <dd className="mt-0.5 font-medium text-[#141413]">
                    {restaurant.headOfChefName ? `${restaurant.headOfChefName} · ` : ''}
                    {restaurant.chefName || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B6B65]">Chef Specialty</dt>
                  <dd className="mt-0.5 font-medium text-[#141413]">
                    {restaurant.chefSpecialty || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B6B65]">Kitchen Dietary Type</dt>
                  <dd className="mt-0.5 font-medium text-[#141413]">
                    {restaurant.dietaryType === 'veg'
                      ? 'Pure Veg'
                      : restaurant.dietaryType === 'non_veg'
                        ? 'Non-Veg'
                        : 'Both (Veg & Non-Veg)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B6B65]">Kitchen Hygiene Note</dt>
                  <dd className="mt-0.5 font-medium text-[#141413]">
                    {restaurant.kitchenHygieneNote || '—'}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="lg:col-span-5 bg-white rounded-xl border border-[#E5E5E0] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#141413] inline-flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#166534]" />
                  Authorized Team &amp; Chefs
                </h3>
                <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
                  {teamGrants.length} logins
                </span>
              </div>

              {teamGrants.length === 0 ? (
                <p className="text-xs text-[#6B6B65] py-4">
                  No additional staff emails authorized yet. Use Admin Emails &amp; URLs in the left
                  sidebar to grant access.
                </p>
              ) : (
                <div className="divide-y divide-[#ECECE7]">
                  {teamGrants.map((grant) => (
                    <div key={grant.email} className="py-2.5 first:pt-0 last:pb-0 text-xs">
                      <p className="font-semibold text-[#141413]">
                        {grant.displayName}{' '}
                        <span className="font-normal text-[#6B6B65]">
                          · {grant.staffTitle || 'Restaurant Admin'}
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-[#575752] break-all">
                        {grant.email}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* 4. Live Menu & Recent Orders Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-6 bg-white rounded-xl border border-[#E5E5E0] overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#ECECE7] flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#141413] inline-flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-[#166534]" />
                  Live Menu Items
                </h3>
                <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
                  {restaurant.menu.length} dishes
                </span>
              </div>

              {restaurant.menu.length === 0 ? (
                <p className="px-5 py-8 text-xs text-[#6B6B65] text-center">
                  No dishes added to this outlet yet.
                </p>
              ) : (
                <div className="divide-y divide-[#ECECE7] max-h-[340px] overflow-y-auto">
                  {restaurant.menu.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={item.image || '/assets/dishes/special.jpg'}
                          alt={item.name}
                          className="h-9 w-9 rounded-lg object-cover border border-[#E5E5E0] shrink-0"
                        />
                        <DietIcon isVeg={item.isVeg} />
                        <div className="min-w-0">
                          <p className="font-medium text-[#141413] truncate">
                            {item.name}
                            {item.isAvailable === false && (
                              <span className="ml-1.5 text-[11px] font-semibold text-[#B91C1C]">
                                · Sold Out
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#6B6B65] truncate">
                            {item.category} · {item.prepMinutes}m prep
                            {item.price > 0
                              ? ` · Cost ${formatMoney(item.costPrice, restaurant.currencySymbol)}`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#141413] shrink-0">
                        {item.price > 0 ? (
                          item.priceLabel || formatMoney(item.price, restaurant.currencySymbol)
                        ) : (
                          <span className="font-sans text-[11px] font-semibold text-[#B45309]">
                            Pending Admin Price
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-6 bg-white rounded-xl border border-[#E5E5E0] overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#ECECE7] flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#141413] inline-flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#166534]" />
                  Recent Orders
                </h3>
                <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
                  Latest {Math.min(rOrders.length, 12)} of {rOrders.length}
                </span>
              </div>

              {rOrders.length === 0 ? (
                <p className="px-5 py-8 text-xs text-[#6B6B65] text-center">
                  No orders recorded for this outlet yet.
                </p>
              ) : (
                <div className="divide-y divide-[#ECECE7] max-h-[340px] overflow-y-auto">
                  {rOrders.slice(0, 12).map((order) => (
                    <div
                      key={order.id}
                      className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#141413] truncate">
                          <span className="font-mono font-semibold">#{order.tokenNumber}</span> ·{' '}
                          {order.customerName}
                        </p>
                        <p className="text-[11px] text-[#6B6B65] truncate">
                          {order.items.reduce((sum, i) => sum + i.quantity, 0)} items ·{' '}
                          <span
                            className={`font-semibold uppercase ${
                              order.status === 'cancelled'
                                ? 'text-[#B91C1C]'
                                : order.status === 'completed'
                                  ? 'text-[#166534]'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {order.status}
                          </span>
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#141413] shrink-0">
                        {formatMoney(order.total, restaurant.currencySymbol)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
