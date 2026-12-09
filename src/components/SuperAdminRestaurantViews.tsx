import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChefHat,
  Copy,
  Eye,
  Grid2x2,
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { getRestaurantLoginUrl, getRestaurantPublicUrl } from '../firebase';
import { formatMoney } from '../utils/format';
import {
  formatDeleteExpiryDate,
  formatDeleteRemaining,
  getRestaurantDeleteRemainingMs,
  isRestaurantSoftDeleted,
  RESTAURANT_DELETE_GRACE_DAYS,
} from '../utils/restaurantDeletion';
import { getRestaurantRouteSlug } from '../utils/routes';
import type { Order, Restaurant } from '../types/order';

export type RestaurantViewMode = 'list' | 'grid' | 'tile';
export type RestaurantStatusFilter = 'all' | 'active' | 'paused' | 'deleted';

const VIEW_MODE_STORAGE_KEY = 'kasa_super_admin_restro_view';

interface ComputedRestaurantRow {
  restro: Restaurant;
  slug: string;
  isDeleted: boolean;
  deleteRemainingLabel: string;
  deleteExpiryDate: string;
  revenue: number;
  profit: number;
  orderCount: number;
  activeKitchen: number;
  publicUrl: string;
  loginUrl: string;
  coverImage: string | null;
}

interface SuperAdminRestaurantViewsProps {
  restaurants: Restaurant[];
  filteredRestaurants: Restaurant[];
  orders: Order[];
  nowMs: number;
  tableSearch: string;
  onTableSearchChange: (val: string) => void;
  tableStatusFilter: RestaurantStatusFilter;
  onTableStatusFilterChange: (val: RestaurantStatusFilter) => void;
  copiedKey: string | null;
  onCopyText: (key: string, text: string) => void;
  restoringId: string | null;
  onOpenDetail: (restaurantId: string) => void;
  onEdit: (restaurant: Restaurant) => void;
  onRequestDelete: (restaurant: Restaurant) => void;
  onRestore: (restaurant: Restaurant) => void;
  onOpenMenu: (restaurantId: string) => void;
  onOpenKitchen: (restaurantId: string) => void;
  onOpenAdmin: (restaurantId: string) => void;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'KQ';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

export function SuperAdminRestaurantViews({
  restaurants,
  filteredRestaurants,
  orders,
  nowMs,
  tableSearch,
  onTableSearchChange,
  tableStatusFilter,
  onTableStatusFilterChange,
  copiedKey,
  onCopyText,
  restoringId,
  onOpenDetail,
  onEdit,
  onRequestDelete,
  onRestore,
  onOpenMenu,
  onOpenKitchen,
  onOpenAdmin,
}: SuperAdminRestaurantViewsProps) {
  const [viewMode, setViewMode] = useState<RestaurantViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === 'list' || saved === 'grid' || saved === 'tile') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'list';
  });

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const handleSetViewMode = (mode: RestaurantViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const activeCount = restaurants.filter(
    (r) => !isRestaurantSoftDeleted(r) && r.isActive !== false
  ).length;
  const pausedCount = restaurants.filter(
    (r) => !isRestaurantSoftDeleted(r) && r.isActive === false
  ).length;
  const deletedCount = restaurants.filter((r) => isRestaurantSoftDeleted(r)).length;

  const rows: ComputedRestaurantRow[] = filteredRestaurants.map((restro) => {
    const slug = getRestaurantRouteSlug(restro);
    const isDeleted = isRestaurantSoftDeleted(restro);
    const remainingMs = isDeleted ? getRestaurantDeleteRemainingMs(restro, nowMs) : 0;
    const rOrders = orders.filter((o) => o.restaurantId === restro.id);
    const rBillableOrders = rOrders.filter((o) => o.status !== 'cancelled');
    const revenue = rBillableOrders.reduce((s, o) => s + o.total, 0);
    const foodCost = rBillableOrders.reduce(
      (s, o) => s + (o.estimatedCost || Math.round(o.total * 0.4)),
      0
    );
    const opsCost = restro.expenses.reduce((s, e) => s + e.amount, 0);
    const profit = revenue - foodCost - opsCost;
    const activeKitchen = rOrders.filter(
      (o) => o.status !== 'completed' && o.status !== 'cancelled'
    ).length;
    const publicUrl = getRestaurantPublicUrl(restro.customUrl, restro.id, restro.username);
    const loginUrl = getRestaurantLoginUrl(restro.customUrl, restro.id, restro.username);
    const firstDishImage = restro.menu.find((m) => m.image && !m.image.startsWith('dishMedia:'))?.image ?? null;

    return {
      restro,
      slug,
      isDeleted,
      deleteRemainingLabel: isDeleted ? formatDeleteRemaining(remainingMs) : '',
      deleteExpiryDate: isDeleted ? formatDeleteExpiryDate(restro.deletedAt) : '',
      revenue,
      profit,
      orderCount: rOrders.length,
      activeKitchen,
      publicUrl,
      loginUrl,
      coverImage: firstDishImage,
    };
  });

  // Sort active/paused outlets first, then faded soft-deleted outlets at the bottom
  rows.sort((a, b) => Number(a.isDeleted) - Number(b.isDeleted));

  return (
    <div className="bg-white rounded-xl border border-[#E5E5E0] overflow-hidden">
      {/* Unified Search, Status Filters & 3-Mode View Switcher Toolbar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#ECECE7] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={tableSearch}
            onChange={(e) => onTableSearchChange(e.target.value)}
            placeholder="Search restaurant name, username, city, or email..."
            className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] placeholder:text-[#6B6B65]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2.5">
          {/* Status Filter Segmented Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: `All (${restaurants.length})` },
                { id: 'active', label: `Active (${activeCount})` },
                { id: 'paused', label: `Paused (${pausedCount})` },
                ...(deletedCount > 0
                  ? [{ id: 'deleted' as const, label: `Deleted (${deletedCount})` }]
                  : []),
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onTableStatusFilterChange(opt.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  tableStatusFilter === opt.id
                    ? opt.id === 'deleted'
                      ? 'bg-[#B91C1C] text-white'
                      : 'bg-[#141413] text-white'
                    : 'border border-[#E5E5E0] bg-[#FAF9F7] text-[#575752] hover:text-[#141413]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* 3-View Switcher: List View | Grid View | Tile View */}
          <div
            role="group"
            aria-label="Restaurant list view mode"
            className="inline-flex items-center p-1 rounded-lg bg-[#F2F2EE] border border-[#E5E5E0] shrink-0"
          >
            {(
              [
                { id: 'list', label: 'List', icon: List },
                { id: 'grid', label: 'Grid', icon: LayoutGrid },
                { id: 'tile', label: 'Tile', icon: Grid2x2 },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const isSelected = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSetViewMode(opt.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Soft-Deleted Grace Window Notice Bar (when any restaurant is in 3-day fade state) */}
      {deletedCount > 0 && (
        <div className="px-4 sm:px-5 py-2.5 bg-[#FAF9F7] border-b border-[#ECECE7] flex flex-wrap items-center justify-between gap-2 text-xs text-[#575752]">
          <span>
            <strong className="font-semibold text-[#141413]">
              {deletedCount} {deletedCount === 1 ? 'restaurant' : 'restaurants'}
            </strong>{' '}
            in {RESTAURANT_DELETE_GRACE_DAYS}-day deletion recovery window — shown faded below so you can restore anytime before data permanently vanishes.
          </span>
          {tableStatusFilter !== 'deleted' && (
            <button
              type="button"
              onClick={() => onTableStatusFilterChange('deleted')}
              className="text-[#B91C1C] hover:underline font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Show Deleted Only
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {rows.length === 0 ? (
        <div className="px-6 py-12 text-center space-y-2">
          <p className="text-sm font-medium text-[#141413]">No matching restaurants found</p>
          <p className="text-xs text-[#6B6B65]">
            Adjust your search query or status filter to view outlets.
          </p>
          <button
            type="button"
            onClick={() => {
              onTableSearchChange('');
              onTableStatusFilterChange('all');
            }}
            className="mt-2 min-h-[36px] px-3.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413] cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'list' ? (
        /* ── VIEW 1: LIST VIEW (HIGH-DENSITY STRUCTURED TABLE) ────────── */
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#ECECE7] bg-[#FAF9F7] text-[11px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                <th scope="col" className="py-3 pl-5 pr-3">
                  Restaurant
                </th>
                <th scope="col" className="py-3 px-3">
                  Status
                </th>
                <th scope="col" className="py-3 px-3 text-right">
                  Sales
                </th>
                <th scope="col" className="py-3 px-3 text-right">
                  Orders &amp; Net Profit
                </th>
                <th scope="col" className="py-3 pl-3 pr-5 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECECE7] text-xs">
              {rows.map((row) => {
                const { restro, slug, isDeleted } = row;
                const isRestoring = restoringId === restro.id;

                return (
                  <tr
                    key={restro.id}
                    className={`transition-colors align-middle ${
                      isDeleted
                        ? 'bg-[#FAF9F7]/90 hover:bg-[#F5F4F0]'
                        : 'hover:bg-[#FAF9F7]/85'
                    }`}
                  >
                    {/* 1. Restaurant Name (click opens 80% overlay screen) */}
                    <td className={`py-3.5 pl-5 pr-3 ${isDeleted ? 'opacity-55' : ''}`}>
                      <button
                        type="button"
                        onClick={() => onOpenDetail(restro.id)}
                        className="group text-left block max-w-[240px] cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-semibold text-sm group-hover:underline truncate ${
                              isDeleted
                                ? 'text-[#575752] line-through decoration-[#B91C1C]/60'
                                : 'text-[#141413] group-hover:text-[#166534]'
                            }`}
                          >
                            {restro.name}
                          </span>
                          <Eye className="w-3.5 h-3.5 text-[#8E8E87] group-hover:text-[#166534] shrink-0" />
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#6B6B65] truncate">
                          <span className="font-mono text-[#575752]">/{slug}</span>
                          <span aria-hidden="true"> · </span>
                          {restro.menu.length} dishes
                          <span aria-hidden="true"> · </span>
                          {restro.venueMode === 'street_counter' ? 'Counter' : 'Dine-In'}
                        </p>
                      </button>
                    </td>

                    {/* 2. Status (explicit text labels, never color-only) */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {isDeleted ? (
                        <div>
                          <p className="font-semibold text-[#B91C1C]">
                            Deleting · {row.deleteRemainingLabel}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B6B65]">
                            Vanishes {row.deleteExpiryDate}
                          </p>
                        </div>
                      ) : (
                        <>
                          <p
                            className={`font-semibold ${
                              restro.isActive === false ? 'text-[#B91C1C]' : 'text-[#166534]'
                            }`}
                          >
                            {restro.isActive === false ? 'Paused' : 'Active'}
                          </p>
                          <p
                            className={`mt-0.5 text-[11px] ${
                              restro.acceptingOrders === false
                                ? 'text-[#B45309] font-medium'
                                : 'text-[#6B6B65]'
                            }`}
                          >
                            {restro.acceptingOrders === false ? 'Orders Paused' : 'Orders Open'}
                          </p>
                        </>
                      )}
                    </td>

                    {/* 3. Sales */}
                    <td className={`py-3.5 px-3 text-right whitespace-nowrap ${isDeleted ? 'opacity-50' : ''}`}>
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#141413]">
                        {formatMoney(row.revenue, restro.currencySymbol)}
                      </p>
                      <p className="mt-0.5 font-mono tabular-nums text-[11px] text-[#6B6B65]">
                        {row.activeKitchen} in kitchen
                      </p>
                    </td>

                    {/* 6. Orders & Net Profit */}
                    <td className={`py-3.5 px-3 text-right whitespace-nowrap ${isDeleted ? 'opacity-50' : ''}`}>
                      <p
                        className={`font-mono tabular-nums text-sm font-semibold ${
                          row.profit >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {formatMoney(row.profit, restro.currencySymbol)}
                      </p>
                      <p className="mt-0.5 font-mono tabular-nums text-[11px] text-[#6B6B65]">
                        {row.orderCount} {row.orderCount === 1 ? 'order' : 'orders'}
                      </p>
                    </td>

                    {/* 7. Actions (or Restore CTA when in 3-day fade window) */}
                    <td className="py-3.5 pl-3 pr-5">
                      {isDeleted ? (
                        <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(restro.id)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#575752] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            Details
                          </button>
                          <button
                            type="button"
                            disabled={isRestoring}
                            onClick={() => onRestore(restro)}
                            className="min-h-[34px] px-3 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {isRestoring ? 'Restoring...' : 'Add Back / Restore'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenMenu(restro.id)}
                            title="Customer Menu"
                            aria-label={`Open Customer Menu for ${restro.name}`}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <UtensilsCrossed className="w-3.5 h-3.5" />
                            Menu
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenKitchen(restro.id)}
                            title="Kitchen Screen"
                            aria-label={`Open Kitchen Screen for ${restro.name}`}
                            className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <ChefHat className="w-3.5 h-3.5" />
                            Kitchen
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenAdmin(restro.id)}
                            title="P&L & Menu Admin"
                            aria-label={`Open P&L & Menu Admin for ${restro.name}`}
                            className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            P&amp;L
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(restro)}
                            aria-label={`Edit ${restro.name}`}
                            title={`Edit ${restro.name}`}
                            className="min-h-[34px] min-w-[34px] px-2 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#575752] hover:text-[#141413] inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDelete(restro)}
                            aria-label={`Delete ${restro.name}`}
                            title={`Delete ${restro.name}`}
                            className="min-h-[34px] min-w-[34px] px-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : viewMode === 'grid' ? (
        /* ── VIEW 2: GRID VIEW (RICH OPERATIONAL MANAGEMENT CARDS) ────── */
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-[#FAF9F7]/50">
          {rows.map((row) => {
            const { restro, slug, isDeleted } = row;
            const pubCopyKey = `grid-pub-${restro.id}`;
            const loginCopyKey = `grid-login-${restro.id}`;
            const isRestoring = restoringId === restro.id;

            return (
              <article
                key={restro.id}
                className={`rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isDeleted
                    ? 'border-dashed border-[#D6D3CD] bg-[#FAF9F7]'
                    : 'border-[#E5E5E0] bg-white hover:border-[#CFCFC8]'
                }`}
              >
                {/* Card Body (fades when soft-deleted) */}
                <div className={`space-y-3.5 ${isDeleted ? 'opacity-55' : ''}`}>
                  {/* Top Row: Name + Quick Icon Actions */}
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(restro.id)}
                      className="group text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <h3
                          className={`font-display text-lg font-semibold truncate group-hover:underline ${
                            isDeleted
                              ? 'text-[#575752] line-through decoration-[#B91C1C]/60'
                              : 'text-[#141413] group-hover:text-[#166534]'
                          }`}
                        >
                          {restro.name}
                        </h3>
                        <Eye className="w-3.5 h-3.5 text-[#8E8E87] group-hover:text-[#166534] shrink-0" />
                      </div>
                      <p className="mt-0.5 text-xs text-[#6B6B65] truncate">
                        <span className="font-mono text-[#575752]">/{slug}</span>
                        <span aria-hidden="true"> · </span>
                        {isDeleted ? (
                          <span className="font-semibold text-[#B91C1C]">
                            Deleting · {row.deleteRemainingLabel}
                          </span>
                        ) : (
                          <>
                            <span
                              className={`font-semibold ${
                                restro.isActive === false ? 'text-[#B91C1C]' : 'text-[#166534]'
                              }`}
                            >
                              {restro.isActive === false ? 'Paused' : 'Active'}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span
                              className={
                                restro.acceptingOrders === false ? 'text-[#B45309]' : ''
                              }
                            >
                              {restro.acceptingOrders === false ? 'Orders Paused' : 'Orders Open'}
                            </span>
                          </>
                        )}
                      </p>
                    </button>

                    {!isDeleted && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEdit(restro)}
                          aria-label={`Edit ${restro.name}`}
                          title="Edit restaurant details"
                          className="min-h-[34px] min-w-[34px] rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#575752] hover:text-[#141413] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(restro)}
                          aria-label={`Delete ${restro.name}`}
                          title="Delete restaurant"
                          className="min-h-[34px] min-w-[34px] rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Outlet Metadata (unboxed clean lines) */}
                  <div className="space-y-1 text-xs text-[#575752]">
                    <p className="truncate">{restro.subtitle || 'QR Menu & Kitchen Ordering Outlet'}</p>
                    <p className="flex items-center gap-1.5 text-[11px] text-[#6B6B65] truncate">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{restro.address || 'Location not set'}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-[11px] text-[#6B6B65] truncate">
                      <User className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {restro.ownerName} · Chef {restro.chefName} · {restro.menu.length} dishes
                      </span>
                    </p>
                  </div>

                  {/* 3-Column Tabular Financial Strip (hairline separated, zero nested cards) */}
                  <div className="grid grid-cols-3 divide-x divide-[#ECECE7] border-y border-[#ECECE7] py-2.5">
                    <div className="pr-2.5">
                      <p className="text-[11px] text-[#6B6B65]">Sales</p>
                      <p className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-[#141413] truncate">
                        {formatMoney(row.revenue, restro.currencySymbol)}
                      </p>
                    </div>
                    <div className="px-2.5">
                      <p className="text-[11px] text-[#6B6B65]">Orders</p>
                      <p className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-[#141413]">
                        {row.orderCount}
                        <span className="ml-1 text-[10px] font-normal text-[#6B6B65]">
                          ({row.activeKitchen} live)
                        </span>
                      </p>
                    </div>
                    <div className="pl-2.5">
                      <p className="text-[11px] text-[#6B6B65]">Net Profit</p>
                      <p
                        className={`mt-0.5 font-mono tabular-nums text-sm font-semibold truncate ${
                          row.profit >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {formatMoney(row.profit, restro.currencySymbol)}
                      </p>
                    </div>
                  </div>

                  {/* 1-Click Copy URLs */}
                  {!isDeleted && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onCopyText(pubCopyKey, row.publicUrl)}
                        title={`Copy ${row.publicUrl}`}
                        className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-[#141413] inline-flex items-center justify-between gap-1.5 text-[11px] cursor-pointer"
                      >
                        <span className="font-mono truncate">
                          {copiedKey === pubCopyKey ? 'Copied!' : 'Public URL'}
                        </span>
                        {copiedKey === pubCopyKey ? (
                          <Check className="w-3.5 h-3.5 text-[#166534] shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#6B6B65] shrink-0" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyText(loginCopyKey, row.loginUrl)}
                        title={`Copy ${row.loginUrl}`}
                        className="min-h-[34px] px-2.5 rounded-lg border border-[#166534]/25 bg-[#166534]/5 hover:bg-[#166534]/12 text-[#166534] inline-flex items-center justify-between gap-1.5 text-[11px] font-semibold cursor-pointer"
                      >
                        <span className="font-mono truncate">
                          {copiedKey === loginCopyKey ? 'Copied!' : 'Admin Login'}
                        </span>
                        {copiedKey === loginCopyKey ? (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Footer Actions (full contrast even when card is faded) */}
                {isDeleted ? (
                  <div className="pt-3 border-t border-dashed border-[#D6D3CD] space-y-2.5">
                    <p className="text-[11px] font-medium text-[#B91C1C]">
                      Auto-vanishes on {row.deleteExpiryDate} ({row.deleteRemainingLabel})
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isRestoring}
                        onClick={() => onRestore(restro)}
                        className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {isRestoring ? 'Restoring...' : 'Add Back / Restore'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDetail(restro.id)}
                        className="min-h-[36px] px-3 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#575752] text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-1 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenMenu(restro.id)}
                      title="Customer Menu"
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5" />
                      Menu
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenKitchen(restro.id)}
                      title="Kitchen Screen"
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <ChefHat className="w-3.5 h-3.5" />
                      Kitchen
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAdmin(restro.id)}
                      title="P&L & Menu Admin"
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      P&amp;L
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        /* ── VIEW 3: TILE VIEW (COMPACT VISUAL OUTLET TILES) ──────────── */
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 bg-[#FAF9F7]/50">
          {rows.map((row) => {
            const { restro, slug, isDeleted } = row;
            const pubCopyKey = `tile-pub-${restro.id}`;
            const isRestoring = restoringId === restro.id;
            const showPhoto = Boolean(row.coverImage) && !brokenImages[restro.id];

            return (
              <article
                key={restro.id}
                className={`rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                  isDeleted
                    ? 'border-dashed border-[#D6D3CD] bg-[#FAF9F7]'
                    : 'border-[#E5E5E0] bg-white hover:border-[#CFCFC8]'
                }`}
              >
                {/* Visual Top Band + Identity (faded when soft-deleted) */}
                <div className={isDeleted ? 'opacity-50' : ''}>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(restro.id)}
                    className="relative w-full h-28 block overflow-hidden text-left cursor-pointer group bg-[#1F2A22]"
                  >
                    {showPhoto ? (
                      <img
                        src={row.coverImage!}
                        alt={`${restro.name} signature dish`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [restro.id]: true }))
                        }
                        className={`w-full h-full object-cover transition-transform duration-200 group-hover:scale-105 ${
                          isDeleted ? 'grayscale' : ''
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#166534] via-[#14532D] to-[#1C1917] flex items-center justify-center">
                        <span className="font-display text-2xl font-semibold text-white/85 tracking-wide">
                          {getInitials(restro.name)}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] text-white/85 truncate">/{slug}</p>
                        <h3
                          className={`font-display text-base font-semibold text-white truncate leading-snug ${
                            isDeleted ? 'line-through' : ''
                          }`}
                        >
                          {restro.name}
                        </h3>
                      </div>
                      <Eye className="w-4 h-4 text-white/85 shrink-0 mb-0.5" />
                    </div>
                  </button>

                  {/* Compact Tile Stats */}
                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-semibold truncate ${
                          isDeleted
                            ? 'text-[#B91C1C]'
                            : restro.isActive === false
                              ? 'text-[#B91C1C]'
                              : restro.acceptingOrders === false
                                ? 'text-[#B45309]'
                                : 'text-[#166534]'
                        }`}
                      >
                        {isDeleted
                          ? `Deleting · ${row.deleteRemainingLabel}`
                          : restro.isActive === false
                            ? 'Paused'
                            : restro.acceptingOrders === false
                              ? 'Orders Paused'
                              : 'Active · Open'}
                      </span>
                      <span className="text-[#6B6B65] font-mono tabular-nums shrink-0 inline-flex items-center gap-1">
                        <UtensilsCrossed className="w-3 h-3" />
                        {restro.menu.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#ECECE7]">
                      <div>
                        <p className="text-[10px] text-[#6B6B65]">Sales</p>
                        <p className="font-mono tabular-nums text-xs font-semibold text-[#141413] truncate">
                          {formatMoney(row.revenue, restro.currencySymbol)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-[#6B6B65]">Net Profit</p>
                        <p
                          className={`font-mono tabular-nums text-xs font-semibold truncate ${
                            row.profit >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {formatMoney(row.profit, restro.currencySymbol)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tile Footer Actions (Full opacity for easy Restore or quick access) */}
                {isDeleted ? (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-dashed border-[#D6D3CD] space-y-2">
                    <p className="text-[10px] font-medium text-[#B91C1C] truncate">
                      Vanishes {row.deleteExpiryDate}
                    </p>
                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={() => onRestore(restro)}
                      className="w-full min-h-[34px] px-3 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {isRestoring ? 'Restoring...' : 'Add Back / Restore'}
                    </button>
                  </div>
                ) : (
                  <div className="px-3 pb-3 pt-2 border-t border-[#ECECE7] flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onOpenMenu(restro.id)}
                        title="Customer Menu"
                        className="min-h-[30px] px-2 rounded-md bg-[#141413] hover:bg-[#2C2C2A] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <UtensilsCrossed className="w-3 h-3" />
                        Menu
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenKitchen(restro.id)}
                        title="Kitchen Screen"
                        className="min-h-[30px] px-2 rounded-md border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ChefHat className="w-3 h-3" />
                        Kitchen
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAdmin(restro.id)}
                        title="P&L & Menu Admin"
                        className="min-h-[30px] px-2 rounded-md border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <BarChart3 className="w-3 h-3" />
                        P&amp;L
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onCopyText(pubCopyKey, row.publicUrl)}
                        title="Copy Public Menu URL"
                        aria-label={`Copy Public Menu URL for ${restro.name}`}
                        className="min-h-[30px] min-w-[30px] rounded-md border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-[#575752] inline-flex items-center justify-center cursor-pointer"
                      >
                        {copiedKey === pubCopyKey ? (
                          <Check className="w-3.5 h-3.5 text-[#166534]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(restro)}
                        aria-label={`Edit ${restro.name}`}
                        title="Edit restaurant"
                        className="min-h-[30px] min-w-[30px] rounded-md border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#575752] hover:text-[#141413] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(restro)}
                        aria-label={`Delete ${restro.name}`}
                        title="Delete restaurant"
                        className="min-h-[30px] min-w-[30px] rounded-md border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface DeleteRestaurantConfirmModalProps {
  restaurant: Restaurant | null;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteRestaurantConfirmModal({
  restaurant,
  busy,
  error,
  onCancel,
  onConfirm,
}: DeleteRestaurantConfirmModalProps) {
  useEffect(() => {
    if (!restaurant) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [restaurant, busy, onCancel]);

  if (!restaurant) return null;

  const slug = getRestaurantRouteSlug(restaurant);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#141413]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-restro-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E5E0] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECECE7] flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="delete-restro-modal-title"
                className="font-display text-lg font-semibold text-[#141413]"
              >
                Delete Restaurant?
              </h2>
              <p className="text-xs text-[#6B6B65]">
                {RESTAURANT_DELETE_GRACE_DAYS}-day recovery window before permanent removal
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation modal"
            className="min-h-[34px] min-w-[34px] rounded-lg border border-[#E5E5E0] text-[#575752] hover:text-[#141413] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#ECECE7] space-y-1">
            <p className="text-sm font-semibold text-[#141413]">{restaurant.name}</p>
            <p className="text-xs text-[#6B6B65]">
              <span className="font-mono text-[#575752]">/{slug}</span>
              <span aria-hidden="true"> · </span>
              {restaurant.menu.length} dishes
              <span aria-hidden="true"> · </span>
              Owner: {restaurant.ownerName}
            </p>
          </div>

          <p className="text-xs text-[#3F3F3B] leading-relaxed">
            Confirming will immediately pause public QR ordering and place{' '}
            <strong className="font-semibold text-[#141413]">{restaurant.name}</strong> in a{' '}
            <strong className="font-semibold text-[#141413]">
              faded state for {RESTAURANT_DELETE_GRACE_DAYS} days
            </strong>
            . You can restore and add it back anytime during those {RESTAURANT_DELETE_GRACE_DAYS} days—after{' '}
            {RESTAURANT_DELETE_GRACE_DAYS} days, all restaurant details will vanish permanently.
          </p>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]"
            >
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#FAF9F7] border-t border-[#ECECE7] flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[40px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F2F2EE] text-xs font-semibold text-[#141413] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-[40px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {busy ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
