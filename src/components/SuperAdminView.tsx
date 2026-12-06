import { useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  ChefHat,
  UtensilsCrossed,
  ArrowUpRight,
  Send,
  CheckCircle2,
  Clock,
  Store,
  Activity,
  BarChart3,
} from 'lucide-react';
import { DISH_IMAGE_PRESETS } from '../data/menu';
import { formatMoney } from '../utils/format';
import { DietIcon } from './DietIcon';
import { SalesReportPanel } from './SalesReportPanel';
import type { AddDishInput, CreateRestaurantInput } from '../hooks/useLiveOrders';
import type {
  Order,
  OrderStatus,
  Restaurant,
  SpiceLevel,
  VenueMode,
} from '../types/order';

type SuperSubTab = 'restaurants' | 'reports' | 'live_ops' | 'dish_publisher';

interface SuperAdminViewProps {
  restaurants: Restaurant[];
  orders: Order[];
  onCreateRestaurant: (input: CreateRestaurantInput) => Promise<Restaurant>;
  onAddDish: (restaurantId: string, input: AddDishInput) => Promise<Restaurant>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<Order>;
  onPingCustomer: (orderId: string) => Promise<unknown>;
  onOpenRestaurantMenu: (restaurantId: string) => void;
  onOpenRestaurantKitchen: (restaurantId: string) => void;
  onOpenRestaurantAdmin: (restaurantId: string) => void;
}

export function SuperAdminView({
  restaurants,
  orders,
  onCreateRestaurant,
  onAddDish,
  onUpdateOrderStatus,
  onPingCustomer,
  onOpenRestaurantMenu,
  onOpenRestaurantKitchen,
  onOpenRestaurantAdmin,
}: SuperAdminViewProps) {
  const [subTab, setSubTab] = useState<SuperSubTab>('restaurants');

  // Add Restaurant state
  const [showAddRestro, setShowAddRestro] = useState(false);
  const [rName, setRName] = useState('');
  const [rSubtitle, setRSubtitle] = useState('');
  const [rAddress, setRAddress] = useState('');
  const [rPhone, setRPhone] = useState('');
  const [rOwnerName, setROwnerName] = useState('');
  const [rChefName, setRChefName] = useState('');
  const [rMode, setRMode] = useState<VenueMode>('hybrid');
  const [rPrep, setRPrep] = useState('10');
  const [rBusy, setRBusy] = useState(false);
  const [rNotice, setRNotice] = useState<string | null>(null);

  // Sales report outlet filter
  const [reportRestaurantId, setReportRestaurantId] = useState<string>('all');

  // Live ops filters
  const [filterRestaurantId, setFilterRestaurantId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'active' | 'all' | OrderStatus>('active');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Multi-restaurant Dish Publisher state
  const [targetRestroId, setTargetRestroId] = useState<string>(restaurants[0]?.id ?? 'swad-41');
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState('Specials');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCost, setDishCost] = useState('');
  const [dishPrep, setDishPrep] = useState('10');
  const [dishSpice, setDishSpice] = useState<SpiceLevel>('Medium');
  const [dishIsVeg, setDishIsVeg] = useState(true);
  const [dishGhee, setDishGhee] = useState(false);
  const [dishImage, setDishImage] = useState(DISH_IMAGE_PRESETS[5].url);
  const [dishDesc, setDishDesc] = useState('');
  const [dishBusy, setDishBusy] = useState(false);
  const [dishFeedback, setDishFeedback] = useState<string | null>(null);

  // Platform-wide KPIs
  const metrics = useMemo(() => {
    const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
    const totalFoodCost = orders.reduce(
      (sum, o) => sum + (o.estimatedCost || Math.round(o.total * 0.4)),
      0
    );
    const totalExpenses = restaurants.reduce(
      (sum, r) => sum + r.expenses.reduce((eSum, e) => eSum + e.amount, 0),
      0
    );
    const netProfit = totalRevenue - totalFoodCost - totalExpenses;
    const activeKitchenCount = orders.filter((o) => o.status !== 'completed').length;
    const preparingCount = orders.filter((o) => o.status === 'preparing').length;
    const readyCount = orders.filter((o) => o.status === 'ready').length;
    const totalDishes = restaurants.reduce((sum, r) => sum + r.menu.length, 0);

    return {
      totalRevenue,
      netProfit,
      activeKitchenCount,
      preparingCount,
      readyCount,
      totalDishes,
    };
  }, [restaurants, orders]);

  const filteredLiveOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchRestro = filterRestaurantId === 'all' || o.restaurantId === filterRestaurantId;
      const matchStatus =
        filterStatus === 'all'
          ? true
          : filterStatus === 'active'
            ? o.status !== 'completed'
            : o.status === filterStatus;
      return matchRestro && matchStatus;
    });
  }, [orders, filterRestaurantId, filterStatus]);

  const handleCreateRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rName.trim()) return;
    setRBusy(true);
    setRNotice(null);
    try {
      const created = await onCreateRestaurant({
        name: rName.trim(),
        subtitle: rSubtitle.trim() || undefined,
        address: rAddress.trim() || undefined,
        phone: rPhone.trim() || undefined,
        ownerName: rOwnerName.trim() || undefined,
        ownerPhone: rPhone.trim() || undefined,
        chefName: rChefName.trim() || undefined,
        venueMode: rMode,
        estimatedPrepMinutes: Math.max(2, Math.round(Number(rPrep) || 10)),
      });
      setRName('');
      setRSubtitle('');
      setRAddress('');
      setRPhone('');
      setROwnerName('');
      setRChefName('');
      setShowAddRestro(false);
      setTargetRestroId(created.id);
      setRNotice(`Onboarded "${created.name}" live. You can now add dishes or open its QR kit.`);
      window.setTimeout(() => setRNotice(null), 5000);
    } finally {
      setRBusy(false);
    }
  };

  const handlePublishDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(dishPrice);
    if (!dishName.trim() || !Number.isFinite(price) || price <= 0) return;
    setDishBusy(true);
    setDishFeedback(null);
    try {
      const costVal = Number(dishCost);
      await onAddDish(targetRestroId, {
        name: dishName.trim(),
        category: dishCategory.trim() || 'Specials',
        description: dishDesc.trim() || 'Freshly prepared to order.',
        price,
        costPrice: Number.isFinite(costVal) && costVal > 0 ? costVal : Math.round(price * 0.4),
        prepMinutes: Math.max(1, Math.round(Number(dishPrep) || 10)),
        spiceLevel: dishSpice,
        isVeg: dishIsVeg,
        image: dishImage,
        includeDesiGheeOption: dishGhee,
      });
      const targetName = restaurants.find((r) => r.id === targetRestroId)?.name ?? 'Restaurant';
      setDishFeedback(`Added "${dishName.trim()}" to ${targetName}.`);
      setDishName('');
      setDishPrice('');
      setDishCost('');
      setDishDesc('');
      window.setTimeout(() => setDishFeedback(null), 3500);
    } finally {
      setDishBusy(false);
    }
  };

  const handleQuickStatus = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyOrderId(orderId);
    try {
      await onUpdateOrderStatus(orderId, nextStatus);
    } finally {
      setBusyOrderId(null);
    }
  };

  const selectedTargetRestaurant =
    restaurants.find((r) => r.id === targetRestroId) ?? restaurants[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-28 lg:pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E5E5E0]">
        <div>
          <p className="text-xs font-medium text-[#575752]">
            Super Admin · Multi-Restaurant Operations &amp; Live Kitchen Monitor
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
            Platform Command Center
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            setSubTab('restaurants');
            setShowAddRestro((v) => !v);
          }}
          className="min-h-[44px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Restaurant
        </button>
      </div>

      {/* Platform KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-5">
          <p className="text-xs text-[#6B6B65]">Restaurants Onboarded</p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#141413]">
            {restaurants.length}
          </p>
          <p className="mt-1 text-xs text-[#575752] font-mono tabular-nums">
            {metrics.totalDishes} total dishes live
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-5">
          <p className="text-xs text-[#6B6B65]">Platform Sales Today</p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#141413]">
            {formatMoney(metrics.totalRevenue, '₹')}
          </p>
          <p className="mt-1 text-xs text-[#575752] font-mono tabular-nums">
            {orders.length} total orders
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-5">
          <p className="text-xs text-[#6B6B65]">Combined Net Profit</p>
          <p
            className={`mt-1.5 font-mono tabular-nums text-2xl sm:text-3xl font-semibold ${
              metrics.netProfit >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
            }`}
          >
            {formatMoney(metrics.netProfit, '₹')}
          </p>
          <p className="mt-1 text-xs text-[#575752]">After food COGS &amp; daily ops</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-5">
          <p className="text-xs text-[#6B6B65]">Live Kitchen Load</p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#B45309]">
            {metrics.activeKitchenCount}
          </p>
          <p className="mt-1 text-xs text-[#575752] font-mono tabular-nums">
            {metrics.preparingCount} preparing · {metrics.readyCount} ready
          </p>
        </div>
      </div>

      {/* Super Admin Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-[#ECECE7] w-fit max-w-full">
        {(
          [
            { id: 'restaurants', label: `All Restaurants (${restaurants.length})`, icon: Building2 },
            { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
            {
              id: 'live_ops',
              label: `Live Orders & Kitchen (${metrics.activeKitchenCount})`,
              icon: Activity,
            },
            { id: 'dish_publisher', label: 'Add Dishes to Any Outlet', icon: UtensilsCrossed },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-white text-[#141413] shadow-xs' : 'text-[#575752] hover:text-[#141413]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {rNotice && (
        <div className="p-4 rounded-xl bg-[#166534]/10 border border-[#166534]/25 text-xs font-medium text-[#14532D]">
          {rNotice}
        </div>
      )}

      {/* ── SUB-TAB 1: ALL RESTAURANTS & ONBOARDING ────────────────────── */}
      {subTab === 'restaurants' && (
        <div className="space-y-6">
          {showAddRestro && (
            <form
              onSubmit={handleCreateRestaurant}
              className="bg-white rounded-2xl border border-[#166534]/40 p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#141413]">
                    Onboard New Restaurant
                  </h2>
                  <p className="text-xs text-[#6B6B65] mt-0.5">
                    Creates a live outlet with its own QR ordering menu, Kitchen screen, and daily
                    P&amp;L ledger.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddRestro(false)}
                  className="text-xs font-medium text-[#575752] hover:text-[#141413] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Restaurant Name
                  </label>
                  <input
                    type="text"
                    required
                    value={rName}
                    onChange={(e) => setRName(e.target.value)}
                    placeholder="e.g. Sharma Ji Chai & Paratha"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Tagline / Cuisine
                  </label>
                  <input
                    type="text"
                    value={rSubtitle}
                    onChange={(e) => setRSubtitle(e.target.value)}
                    placeholder="e.g. Pure Veg North Indian Kitchen"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Service Format
                  </label>
                  <select
                    value={rMode}
                    onChange={(e) => setRMode(e.target.value as VenueMode)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  >
                    <option value="hybrid">Cafe &amp; Tables (Dine-In + Takeaway)</option>
                    <option value="street_counter">Street Counter Only (No Seating Queue)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Address / Location
                  </label>
                  <input
                    type="text"
                    value={rAddress}
                    onChange={(e) => setRAddress(e.target.value)}
                    placeholder="e.g. Sector 18 Market, Noida"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#575752] mb-1">
                      Phone
                    </label>
                    <input
                      type="tel"
                      value={rPhone}
                      onChange={(e) => setRPhone(e.target.value)}
                      placeholder="98110XXXXX"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#575752] mb-1">
                      Avg Prep (m)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={45}
                      value={rPrep}
                      onChange={(e) => setRPrep(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    value={rOwnerName}
                    onChange={(e) => setROwnerName(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Head Chef Name
                  </label>
                  <input
                    type="text"
                    value={rChefName}
                    onChange={(e) => setRChefName(e.target.value)}
                    placeholder="e.g. Chef Arvind Kumar"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={rBusy}
                className="min-h-[44px] px-6 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold cursor-pointer"
              >
                {rBusy ? 'Creating Restaurant...' : 'Create & Activate Restaurant'}
              </button>
            </form>
          )}

          {/* Restaurant Portfolio Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {restaurants.map((restro) => {
              const rOrders = orders.filter((o) => o.restaurantId === restro.id);
              const rRevenue = rOrders.reduce((s, o) => s + o.total, 0);
              const rFoodCost = rOrders.reduce(
                (s, o) => s + (o.estimatedCost || Math.round(o.total * 0.4)),
                0
              );
              const rOpsCost = restro.expenses.reduce((s, e) => s + e.amount, 0);
              const rProfit = rRevenue - rFoodCost - rOpsCost;
              const activeKitchen = rOrders.filter((o) => o.status !== 'completed').length;

              return (
                <article
                  key={restro.id}
                  className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#6B6B65]">
                          {restro.venueMode === 'street_counter'
                            ? 'Street Counter · Queue Only'
                            : 'Dine-In Tables + Takeaway'}
                          <span aria-hidden="true"> · </span>
                          {restro.menu.length} dishes
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-semibold text-[#141413]">
                          {restro.name}
                        </h3>
                      </div>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#B45309] shrink-0 pt-1">
                        {activeKitchen} active in kitchen
                      </span>
                    </div>
                    <p className="text-xs text-[#575752]">{restro.address}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 py-4 border-y border-[#ECECE7]">
                    <div>
                      <p className="text-[11px] text-[#6B6B65]">Today Sales</p>
                      <p className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#141413]">
                        {formatMoney(rRevenue, restro.currencySymbol)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6B6B65]">Orders</p>
                      <p className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#141413]">
                        {rOrders.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6B6B65]">Net Profit</p>
                      <p
                        className={`mt-0.5 font-mono tabular-nums text-base font-semibold ${
                          rProfit >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {formatMoney(rProfit, restro.currencySymbol)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenRestaurantMenu(restro.id)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5" />
                      Customer Menu
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenRestaurantKitchen(restro.id)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E5E0] hover:bg-[#F7F7F5] text-[#141413] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ChefHat className="w-3.5 h-3.5" />
                      Kitchen Screen
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenRestaurantAdmin(restro.id)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E5E0] hover:bg-[#F7F7F5] text-[#141413] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      P&amp;L &amp; Menu Admin
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ── SUB-TAB 1B: PLATFORM SALES REPORTS (DAY/WEEK/MONTH/QUARTER/YEAR) */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-[#E5E5E0] px-5 py-3.5">
            <span className="text-xs font-medium text-[#575752]">
              Scope platform sales report by restaurant
            </span>
            <select
              aria-label="Filter sales report by outlet"
              value={reportRestaurantId}
              onChange={(e) => setReportRestaurantId(e.target.value)}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413]"
            >
              <option value="all">All Restaurants Combined ({restaurants.length})</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <SalesReportPanel
            title={
              reportRestaurantId === 'all'
                ? 'Platform-Wide Sales & Profit Report'
                : `${restaurants.find((r) => r.id === reportRestaurantId)?.name ?? 'Outlet'} Sales Report`
            }
            subtitle="Complete Day, Week, Month, Quarter, and Year-wise performance with customer order history"
            orders={
              reportRestaurantId === 'all'
                ? orders
                : orders.filter((o) => o.restaurantId === reportRestaurantId)
            }
            expenses={
              reportRestaurantId === 'all'
                ? restaurants.flatMap((r) => r.expenses)
                : restaurants.find((r) => r.id === reportRestaurantId)?.expenses ?? []
            }
            currencySymbol="₹"
            showRestaurantColumn={reportRestaurantId === 'all'}
            exportFilePrefix={
              reportRestaurantId === 'all' ? 'platform-all-outlets' : reportRestaurantId
            }
          />
        </div>
      )}

      {/* ── SUB-TAB 2: LIVE CROSS-RESTAURANT ORDERS & KITCHEN MONITOR ──── */}
      {subTab === 'live_ops' && (
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by restaurant"
                value={filterRestaurantId}
                onChange={(e) => setFilterRestaurantId(e.target.value)}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413]"
              >
                <option value="all">All Restaurants ({restaurants.length})</option>
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F2F2EE] overflow-x-auto">
                {(
                  [
                    { key: 'active', label: 'Active in Kitchen' },
                    { key: 'placed', label: 'New' },
                    { key: 'preparing', label: 'Preparing' },
                    { key: 'ready', label: 'Ready' },
                    { key: 'completed', label: 'Completed' },
                    { key: 'all', label: 'All' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setFilterStatus(st.key)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      filterStatus === st.key
                        ? 'bg-white text-[#141413] shadow-xs'
                        : 'text-[#575752]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
              {filteredLiveOrders.length} orders shown
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E5E0] text-[#6B6B65]">
                <tr>
                  <th className="py-3 pr-3 font-medium">Restaurant &amp; Token</th>
                  <th className="py-3 px-3 font-medium">Customer</th>
                  <th className="py-3 px-3 font-medium">Items</th>
                  <th className="py-3 px-3 font-medium">Kitchen Status</th>
                  <th className="py-3 px-3 font-medium text-right">Amount</th>
                  <th className="py-3 pl-3 font-medium text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7]">
                {filteredLiveOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#6B6B65]">
                      No orders matching this filter right now.
                    </td>
                  </tr>
                ) : (
                  filteredLiveOrders.map((ord) => {
                    const isBusy = busyOrderId === ord.id;
                    return (
                      <tr key={ord.id} className="hover:bg-[#FAF9F7]">
                        <td className="py-3.5 pr-3 whitespace-nowrap">
                          <p className="font-semibold text-[#141413]">{ord.restaurantName}</p>
                          <p className="font-mono tabular-nums text-[11px] text-[#575752]">
                            #{ord.tokenNumber} ·{' '}
                            {ord.fulfillmentType === 'dine_in'
                              ? `Table ${ord.tableNumber ?? '—'}`
                              : ord.fulfillmentType === 'takeaway'
                                ? 'Takeaway'
                                : 'Counter Queue'}
                          </p>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-medium text-[#141413]">{ord.customerName}</p>
                          <p className="font-mono tabular-nums text-[11px] text-[#6B6B65]">
                            {ord.customerPhone}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 max-w-xs text-[#141413]">
                          {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-semibold capitalize ${
                              ord.status === 'ready'
                                ? 'text-[#166534]'
                                : ord.status === 'preparing'
                                  ? 'text-[#B45309]'
                                  : ord.status === 'placed'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#6B6B65]'
                            }`}
                          >
                            {ord.status}
                          </span>
                          <p className="text-[11px] text-[#6B6B65] font-mono tabular-nums inline-flex items-center gap-1 ml-2">
                            <Clock className="w-3 h-3" />
                            Est. {ord.estimatedMinutes}m
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-[#141413]">
                          {formatMoney(ord.total, '₹')}
                        </td>
                        <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                          {ord.status === 'placed' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickStatus(ord.id, 'preparing')}
                              className="min-h-[34px] px-3 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Start Prep
                            </button>
                          )}
                          {ord.status === 'preparing' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickStatus(ord.id, 'ready')}
                              className="min-h-[34px] px-3 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Ready
                            </button>
                          )}
                          {ord.status === 'ready' && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onPingCustomer(ord.id)}
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#166534] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3 h-3" />
                                Ping
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleQuickStatus(ord.id, 'completed')}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] text-[#141413] text-[11px] font-semibold cursor-pointer"
                              >
                                Complete
                              </button>
                            </div>
                          )}
                          {ord.status === 'completed' && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#166534] font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Served
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── SUB-TAB 3: MULTI-RESTAURANT DISH PUBLISHER ─────────────────── */}
      {subTab === 'dish_publisher' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handlePublishDish}
            className="lg:col-span-6 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                Add Dishes to Any Restaurant
              </h2>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                Pick an outlet below and add multiple Veg or Non-Veg dishes on the spot.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#575752] mb-1">
                Target Restaurant
              </label>
              <select
                value={targetRestroId}
                onChange={(e) => setTargetRestroId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm font-semibold text-[#141413]"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.menu.length} items)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">Dish Name</label>
                <input
                  type="text"
                  required
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder="e.g. Cheese Paneer Kulcha"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">Category</label>
                <input
                  type="text"
                  required
                  value={dishCategory}
                  onChange={(e) => setDishCategory(e.target.value)}
                  placeholder="e.g. Street Plates"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">
                  Veg / Non-Veg
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F2F2EE]">
                  <button
                    type="button"
                    onClick={() => setDishIsVeg(true)}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      dishIsVeg ? 'bg-white text-[#15803D] shadow-xs' : 'text-[#575752]'
                    }`}
                  >
                    <DietIcon isVeg={true} />
                    Veg
                  </button>
                  <button
                    type="button"
                    onClick={() => setDishIsVeg(false)}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      !dishIsVeg ? 'bg-white text-[#B91C1C] shadow-xs' : 'text-[#575752]'
                    }`}
                  >
                    <DietIcon isVeg={false} />
                    Non-Veg
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">
                  Spicy Level
                </label>
                <select
                  value={dishSpice}
                  onChange={(e) => setDishSpice(e.target.value as SpiceLevel)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-medium"
                >
                  <option value="Non-Spicy">Non-Spicy</option>
                  <option value="Mild">Mild</option>
                  <option value="Medium">Medium</option>
                  <option value="Spicy">Spicy</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">Price (₹)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={dishPrice}
                  onChange={(e) => setDishPrice(e.target.value)}
                  placeholder="150"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">Cost (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={dishCost}
                  onChange={(e) => setDishCost(e.target.value)}
                  placeholder="60"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">Cook (min)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={dishPrep}
                  onChange={(e) => setDishPrep(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">Dish Image</label>
                <select
                  value={dishImage}
                  onChange={(e) => setDishImage(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-medium"
                >
                  {DISH_IMAGE_PRESETS.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={dishDesc}
                  onChange={(e) => setDishDesc(e.target.value)}
                  placeholder="Short description..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#141413] cursor-pointer">
              <input
                type="checkbox"
                checked={dishGhee}
                onChange={(e) => setDishGhee(e.target.checked)}
                className="w-4 h-4 accent-[#166534]"
              />
              Include Pure Desi Ghee (+₹20) upgrade option
            </label>

            {dishFeedback && <p className="text-xs font-medium text-[#166534]">{dishFeedback}</p>}

            <button
              type="submit"
              disabled={dishBusy}
              className="w-full min-h-[46px] rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {dishBusy ? 'Publishing...' : 'Add Dish to Selected Restaurant'}
            </button>
          </form>

          {/* Live Preview of Selected Restaurant's Menu */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                {selectedTargetRestaurant?.name} Menu
              </h2>
              <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
                {selectedTargetRestaurant?.menu.length ?? 0} dishes
              </span>
            </div>

            {!selectedTargetRestaurant || selectedTargetRestaurant.menu.length === 0 ? (
              <p className="text-xs text-[#6B6B65] py-8 text-center">
                No dishes yet in this restaurant. Use the form on the left to add dishes immediately.
              </p>
            ) : (
              <div className="divide-y divide-[#ECECE7] max-h-[520px] overflow-y-auto pr-1">
                {selectedTargetRestaurant.menu.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 first:pt-0 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <DietIcon isVeg={item.isVeg} />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#141413] truncate">{item.name}</p>
                        <p className="text-[11px] text-[#6B6B65]">
                          {item.category}
                          {item.spiceLevel ? ` · ${item.spiceLevel}` : ''} · {item.prepMinutes} min
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#141413] shrink-0">
                      {item.priceLabel || formatMoney(item.price, selectedTargetRestaurant.currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
