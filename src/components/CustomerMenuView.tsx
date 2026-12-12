import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  ShoppingBag,
  Utensils,
  Users,
  ArrowRight,
  Clock,
  Flame,
  Search,
  SlidersHorizontal,
  BellOff,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { HERO_IMAGE } from '../data/menu';
import { useDailySpecials } from '../hooks/useDailySpecials';
import { estimateOrderPrepMinutes, formatMoney } from '../utils/format';
import { DietIcon } from './DietIcon';
import { OfferReviewModal } from './OfferReviewModal';
import type {
  CartItem,
  DailySpecialBanner,
  FulfillmentType,
  MenuItem,
  Restaurant,
  SpiceLevel,
} from '../types/order';

interface CustomerMenuViewProps {
  restaurant: Restaurant;
  restaurants: Restaurant[];
  cart: CartItem[];
  fulfillmentType: FulfillmentType;
  tableNumber: string;
  activeOrderCount: number;
  canSwitchOutlets?: boolean;
  onSelectRestaurant: (restaurantId: string) => void;
  onFulfillmentChange: (next: FulfillmentType) => void;
  onTableNumberChange: (next: string) => void;
  onSelectItem: (item: MenuItem) => void;
  onQuickAddItem: (item: MenuItem) => void;
  onQuickDecrementItem: (menuItemId: string) => void;
  onAddOfferToCart: (cartItem: CartItem, openCheckout: boolean) => void;
  onOpenCart: () => void;
  onOpenTracker: () => void;
}

function renderSpiceIndicator(level?: SpiceLevel) {
  if (!level) return null;
  if (level === 'Non-Spicy') {
    return <span className="text-[#6B6B65]">Non-Spicy</span>;
  }
  const colorClass =
    level === 'Spicy'
      ? 'text-[#B91C1C]'
      : level === 'Medium'
        ? 'text-[#B45309]'
        : 'text-[#166534]';
  const count = level === 'Spicy' ? 3 : level === 'Medium' ? 2 : 1;

  return (
    <span className={`inline-flex items-center gap-1 font-medium ${colorClass}`}>
      <span className="inline-flex items-center -space-x-1" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
          <Flame key={i} className="w-3.5 h-3.5 fill-current" />
        ))}
      </span>
      <span>{level}</span>
    </span>
  );
}

export function CustomerMenuView({
  restaurant,
  restaurants,
  cart,
  fulfillmentType,
  tableNumber,
  activeOrderCount,
  canSwitchOutlets = false,
  onSelectRestaurant,
  onFulfillmentChange,
  onTableNumberChange,
  onSelectItem,
  onQuickAddItem,
  onQuickDecrementItem,
  onAddOfferToCart,
  onOpenCart,
  onOpenTracker,
}: CustomerMenuViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non_veg'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [specialIdx, setSpecialIdx] = useState(0);
  const [specialPaused, setSpecialPaused] = useState(false);
  const [reviewingSpecial, setReviewingSpecial] = useState<DailySpecialBanner | null>(null);

  const { specials: activeSpecials } = useDailySpecials(restaurant.id, {
    includeInactive: false,
  });

  useEffect(() => {
    setSpecialIdx(0);
  }, [restaurant.id, activeSpecials.length]);

  useEffect(() => {
    if (activeSpecials.length <= 1 || specialPaused) return;
    const id = window.setInterval(() => {
      setSpecialIdx((prev) => (prev + 1) % activeSpecials.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, [activeSpecials.length, specialPaused]);

  const currentSpecial: DailySpecialBanner | null =
    activeSpecials.length > 0 ? activeSpecials[specialIdx % activeSpecials.length] : null;

  const isPureVegOutlet = restaurant.dietaryType === 'veg';
  const isNonVegOnlyOutlet = restaurant.dietaryType === 'non_veg';

  useEffect(() => {
    setDietFilter('all');
  }, [restaurant.id, restaurant.dietaryType]);

  const availableMenu = useMemo(
    () =>
      restaurant.menu.filter((m) => {
        if (m.isAvailable === false || m.price <= 0) return false;
        if (isPureVegOutlet && !m.isVeg) return false;
        return true;
      }),
    [restaurant.menu, isPureVegOutlet]
  );

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const ordered: string[] = ['All'];
    availableMenu.forEach((item) => {
      if (!seen.has(item.category)) {
        seen.add(item.category);
        ordered.push(item.category);
      }
    });
    return ordered;
  }, [availableMenu]);

  const effectiveCategory = categories.includes(selectedCategory) ? selectedCategory : 'All';
  const isStreetOnly = restaurant.venueMode === 'street_counter';
  const effectiveFulfillment: FulfillmentType =
    isStreetOnly && fulfillmentType === 'dine_in' ? 'street_queue' : fulfillmentType;

  const effectiveDietFilter: 'all' | 'veg' | 'non_veg' = isPureVegOutlet
    ? 'veg'
    : isNonVegOnlyOutlet && dietFilter === 'veg'
      ? 'all'
      : dietFilter;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableMenu.filter((item) => {
      const matchesCat = effectiveCategory === 'All' || item.category === effectiveCategory;
      const matchesDiet =
        effectiveDietFilter === 'all' ||
        (effectiveDietFilter === 'veg' ? item.isVeg : !item.isVeg);
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchesCat && matchesDiet && matchesQuery;
    });
  }, [availableMenu, effectiveCategory, effectiveDietFilter, searchQuery]);

  const groupedSections = useMemo(() => {
    if (effectiveCategory !== 'All' || searchQuery.trim()) {
      return [
        {
          title: effectiveCategory === 'All' ? 'Matching Dishes' : effectiveCategory,
          items: filteredItems,
        },
      ];
    }
    const catList = categories.filter((c) => c !== 'All');
    return catList
      .map((cat) => ({
        title: cat,
        items: filteredItems.filter((item) => item.category === cat),
      }))
      .filter((section) => section.items.length > 0);
  }, [filteredItems, effectiveCategory, searchQuery, categories]);

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const estimatedOrderMinutes = estimateOrderPrepMinutes(cart, restaurant.estimatedPrepMinutes);
  const isSwad41 = restaurant.id === 'swad-41';
  const isAcceptingOrders = restaurant.acceptingOrders !== false;

  return (
    <div
      className={`max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-5 sm:space-y-7 ${
        cartItemCount > 0 ? 'pb-40 lg:pb-12' : 'pb-24 lg:pb-12'
      }`}
    >
      {!isAcceptingOrders && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3.5 sm:px-5 sm:py-4 flex items-start gap-3 text-[#991B1B]"
        >
          <BellOff className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#7F1D1D]">
              {restaurant.name} is currently not accepting orders
            </p>
            <p className="text-xs sm:text-sm text-[#991B1B] leading-relaxed">
              The kitchen has temporarily paused live ordering. You can still browse the menu — ordering will automatically re-open as soon as the kitchen resumes.
            </p>
          </div>
        </div>
      )}

      {/* Storefront Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-8 flex flex-col justify-between gap-4 sm:gap-6">
          <div className="space-y-2.5 sm:space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-medium text-[#575752]">
                {isSwad41
                  ? '100% Pure Eggs · Pure Desi Ghee Option (+₹20 on any item)'
                  : restaurant.venueMode === 'street_counter'
                    ? 'Express Street Counter · Live Token Queue'
                    : 'QR Table & Counter Ordering · Live Kitchen Sync'}
              </p>
              {canSwitchOutlets && restaurants.length > 1 && (
                <select
                  aria-label="Switch restaurant"
                  value={restaurant.id}
                  onChange={(e) => {
                    onSelectRestaurant(e.target.value);
                    setSelectedCategory('All');
                  }}
                  className="min-h-[38px] px-2.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413]"
                >
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      Outlet: {r.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl lg:text-[2.6rem] font-semibold text-[#141413] leading-[1.12] tracking-tight">
              {restaurant.name}
            </h1>
            <p className="text-xs sm:text-base text-[#575752] leading-relaxed max-w-xl">
              {restaurant.subtitle}. Add multiple dishes straight to your order, customize spice
              level or cooking style, and track live kitchen updates on your phone.
            </p>
            {restaurant.address && (
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">
                {restaurant.address}
                {isSwad41 ? ' · Free home delivery above ₹300 within 2 km' : ''}
              </p>
            )}
          </div>

          {/* Fulfillment & Table Picker */}
          <div className="pt-4 sm:pt-5 border-t border-[#ECECE7] space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#141413]">How are you ordering?</span>
              <span className="font-mono tabular-nums text-[11px] sm:text-xs text-[#6B6B65]">
                Est. {cartItemCount > 0 ? estimatedOrderMinutes : restaurant.estimatedPrepMinutes}{' '}
                min prep
              </span>
            </div>

            <div
              className={`grid gap-1 sm:gap-1.5 p-1 rounded-xl bg-[#F2F2EE] ${
                isStreetOnly ? 'grid-cols-2' : 'grid-cols-3'
              }`}
            >
              {!isStreetOnly && (
                <button
                  type="button"
                  onClick={() => onFulfillmentChange('dine_in')}
                  className={`min-h-[42px] px-1.5 sm:px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    effectiveFulfillment === 'dine_in'
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <Utensils className="w-3.5 h-3.5 shrink-0" />
                  <span>Dine-In</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onFulfillmentChange('takeaway')}
                className={`min-h-[42px] px-1.5 sm:px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveFulfillment === 'takeaway'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>Takeaway</span>
              </button>
              <button
                type="button"
                onClick={() => onFulfillmentChange('street_queue')}
                className={`min-h-[42px] px-1.5 sm:px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveFulfillment === 'street_queue'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Queue</span>
                <span className="hidden sm:inline">Counter Queue</span>
              </button>
            </div>

            {effectiveFulfillment === 'dine_in' && !isStreetOnly ? (
              <div className="flex items-center gap-3">
                <label
                  htmlFor="hero-table-input"
                  className="text-xs font-medium text-[#575752] whitespace-nowrap"
                >
                  Table #
                </label>
                <input
                  id="hero-table-input"
                  type="text"
                  value={tableNumber}
                  onChange={(e) => onTableNumberChange(e.target.value)}
                  placeholder="Enter table number (e.g. 3)"
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                />
              </div>
            ) : (
              <p className="text-xs text-[#6B6B65]">
                {effectiveFulfillment === 'takeaway'
                  ? 'Freshly packed to take home — collect as soon as we ping your phone.'
                  : 'Skip the crowd — your order gets a live token number prepared strictly in queue order.'}
              </p>
            )}
          </div>
        </div>

        {/* Top-Right Hero Area: Prominent Daily Specials & Chef Recommendations Banner */}
        <div
          className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#E5E5E0] min-h-[240px] sm:min-h-[290px] bg-[#1D1C1A] flex flex-col justify-between"
          onMouseEnter={() => setSpecialPaused(true)}
          onMouseLeave={() => setSpecialPaused(false)}
        >
          {currentSpecial ? (
            <>
              {currentSpecial.image &&
              !currentSpecial.image.startsWith('dishMedia:') &&
              !failedImages[`special-${currentSpecial.id}`] ? (
                <img
                  src={currentSpecial.image}
                  alt={currentSpecial.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({
                      ...prev,
                      [`special-${currentSpecial.id}`]: true,
                    }))
                  }
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#2A1107] via-[#7C2D12] to-[#C2410C]" />
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-[#141413]/92 via-[#141413]/38 to-[#141413]/45" />

              {/* Top Banner Ribbon + Carousel Controls */}
              <div className="relative z-10 p-4 flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EA580C] text-white text-[11px] font-bold uppercase tracking-wide shadow-sm">
                  {currentSpecial.type === 'chef_recommendation' ? (
                    <ChefHat className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{currentSpecial.badge}</span>
                </div>

                {activeSpecials.length > 1 && (
                  <div className="inline-flex items-center gap-1 bg-[#141413]/70 backdrop-blur-xs rounded-lg p-1 border border-white/15">
                    <button
                      type="button"
                      aria-label="Previous daily special"
                      onClick={() =>
                        setSpecialIdx(
                          (prev) => (prev - 1 + activeSpecials.length) % activeSpecials.length
                        )
                      }
                      className="w-7 h-7 rounded-md text-white hover:bg-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-[11px] text-white/90 px-1">
                      {(specialIdx % activeSpecials.length) + 1}/{activeSpecials.length}
                    </span>
                    <button
                      type="button"
                      aria-label="Next daily special"
                      onClick={() => setSpecialIdx((prev) => (prev + 1) % activeSpecials.length)}
                      className="w-7 h-7 rounded-md text-white hover:bg-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Bottom Content, Offer Price & 1-Tap Action */}
              <div className="relative z-10 p-4 sm:p-5 space-y-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A]">
                    {currentSpecial.type === 'chef_recommendation'
                      ? "Chef's Recommendation"
                      : currentSpecial.type === 'combo_offer'
                        ? 'Exclusive Combo Offer'
                        : currentSpecial.type === 'seasonal'
                          ? 'Seasonal Highlight'
                          : 'Daily Special'}
                  </p>
                  <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-semibold text-white leading-snug">
                    {currentSpecial.title}
                  </h2>
                  {currentSpecial.subtitle && (
                    <p className="mt-1 text-xs sm:text-sm text-white/85 line-clamp-2">
                      {currentSpecial.subtitle}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="flex items-baseline gap-2">
                    {typeof currentSpecial.price === 'number' && currentSpecial.price > 0 && (
                      <span className="font-mono text-lg sm:text-xl font-bold text-[#FDE68A]">
                        {formatMoney(currentSpecial.price, restaurant.currencySymbol)}
                      </span>
                    )}
                    {typeof currentSpecial.originalPrice === 'number' &&
                      typeof currentSpecial.price === 'number' &&
                      currentSpecial.originalPrice > currentSpecial.price && (
                        <span className="font-mono text-xs text-white/65 line-through">
                          {formatMoney(currentSpecial.originalPrice, restaurant.currencySymbol)}
                        </span>
                      )}
                  </div>

                  <div className="flex items-center gap-2">
                    {activeOrderCount > 0 && (
                      <button
                        type="button"
                        onClick={onOpenTracker}
                        className="min-h-[38px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Track
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!isAcceptingOrders}
                      onClick={() => setReviewingSpecial(currentSpecial)}
                      className="min-h-[38px] px-3.5 rounded-lg bg-white hover:bg-[#FFF7ED] text-[#141413] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <span>{currentSpecial.ctaLabel || 'Order Special'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {!failedImages.hero ? (
                <img
                  src={HERO_IMAGE}
                  alt={`${restaurant.name} freshly prepared platter`}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((prev) => ({ ...prev, hero: true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 text-center">
                  <p className="font-display text-2xl text-white">{restaurant.name}</p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#141413]/85 via-[#141413]/40 to-transparent p-5 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#FDE68A]">शुद्ध भोजन · स्वस्थ जीवन</p>
                  <p className="text-sm text-white font-semibold mt-0.5">
                    {isSwad41
                      ? 'Cooked fresh on tawa · Pure Desi Ghee +₹20'
                      : 'Prepared fresh to order · Live status updates'}
                  </p>
                </div>
                {activeOrderCount > 0 && (
                  <button
                    type="button"
                    onClick={onOpenTracker}
                    className="min-h-[40px] px-3.5 rounded-lg bg-white text-[#141413] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F7F7F5] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    Track Order
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Search + Veg / Non-Veg Filter + Category Tabs */}
      <section id="customer-menu-catalog" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#6B6B65] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search omelette, bhurji, kulcha, roll, paneer..."
                aria-label="Search menu items"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#E5E5E0] bg-white text-sm text-[#141413] placeholder:text-[#8E8E87] focus:border-[#166534] focus:outline-none"
              />
            </div>

            {/* Interactive Veg / Non-Veg Segmented Filter (respects restaurant dietaryType) */}
            {isPureVegOutlet ? (
              <div
                aria-label="100% Pure Veg Menu"
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-semibold text-[#15803D] w-full sm:w-auto justify-center"
              >
                <DietIcon isVeg={true} />
                <span>100% Pure Veg Menu</span>
              </div>
            ) : isNonVegOnlyOutlet ? (
              <div
                aria-label="Non-Veg Kitchen"
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C] w-full sm:w-auto justify-center"
              >
                <DietIcon isVeg={false} />
                <span>Non-Veg Kitchen</span>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECECE7] w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setDietFilter('all')}
                  className={`min-h-[40px] sm:min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center transition-colors whitespace-nowrap cursor-pointer ${
                    dietFilter === 'all'
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setDietFilter('veg')}
                  className={`min-h-[40px] sm:min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    dietFilter === 'veg'
                      ? 'bg-white text-[#15803D] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <DietIcon isVeg={true} />
                  Veg
                </button>
                <button
                  type="button"
                  onClick={() => setDietFilter('non_veg')}
                  className={`min-h-[40px] sm:min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    dietFilter === 'non_veg'
                      ? 'bg-white text-[#B91C1C] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <DietIcon isVeg={false} />
                  Non-Veg
                </button>
              </div>
            )}
          </div>

          <p className="text-xs text-[#6B6B65] tabular-nums shrink-0">
            Showing {filteredItems.length} of {availableMenu.length} dishes · Prices in{' '}
            {restaurant.currencySymbol}
          </p>
        </div>

        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 border-b border-[#E5E5E0]"
          role="tablist"
          aria-label="Menu categories"
        >
          {categories.map((category) => {
            const active = effectiveCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#141413] text-white'
                    : 'text-[#575752] hover:text-[#141413] hover:bg-[#ECECE7]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </section>

      {/* Menu Tiles Grid + Desktop Sticky Order Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <div className={`space-y-9 ${cartItemCount > 0 ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
          {groupedSections.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-10 text-center">
              <p className="font-display text-lg font-semibold text-[#141413]">
                {availableMenu.length === 0
                  ? `No dishes published for ${restaurant.name} yet`
                  : 'No dishes match your current filter'}
              </p>
              <p className="text-xs text-[#6B6B65] mt-1">
                {availableMenu.length === 0
                  ? 'Add dishes from Restro Admin or Super Admin to publish them live.'
                  : 'Try switching Veg / Non-Veg filter or clearing your search.'}
              </p>
              {availableMenu.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setDietFilter('all');
                    setSelectedCategory('All');
                  }}
                  className="mt-4 min-h-[42px] px-4 rounded-xl bg-[#141413] text-white text-xs font-semibold cursor-pointer"
                >
                  Show Full Menu
                </button>
              )}
            </div>
          ) : (
            groupedSections.map((section) => (
              <div key={section.title} className="space-y-4">
                <div className="flex items-baseline justify-between border-b border-[#ECECE7] pb-2">
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413]">
                    {section.title}
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
                    {section.items.length} item{section.items.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div
                  className={`grid grid-cols-1 gap-4 ${
                    cartItemCount > 0 ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'
                  }`}
                >
                  {section.items.map((item) => {
                    const inCartQty = cart
                      .filter((c) => c.menuItemId === item.id)
                      .reduce((sum, c) => sum + c.quantity, 0);
                    const hasModifiers = item.modifiers.length > 0;

                    return (
                      <article
                        key={item.id}
                        className="bg-white rounded-2xl border border-[#E5E5E0] hover:border-[#C5C5BD] p-3.5 sm:p-4 flex items-stretch justify-between gap-3 transition-colors"
                      >
                        {/* Left: FSSAI Veg/Non-Veg Icon, Spice Level, Cook Time, Name, Price */}
                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B6B65]">
                              <DietIcon isVeg={item.isVeg} />
                              {item.spiceLevel && (
                                <>
                                  {renderSpiceIndicator(item.spiceLevel)}
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#575752]">
                                <Clock className="w-3 h-3" />
                                {item.prepMinutes} min
                              </span>
                            </div>

                            <h3 className="mt-1.5 text-[15px] font-semibold text-[#141413] leading-snug">
                              {item.name}
                            </h3>

                            <p className="mt-1 font-mono tabular-nums text-[15px] font-semibold text-[#141413]">
                              {item.priceLabel ?? formatMoney(item.price, restaurant.currencySymbol)}
                            </p>

                            <p className="mt-1.5 text-xs text-[#575752] leading-relaxed line-clamp-2">
                              {item.description}
                            </p>
                          </div>

                          {hasModifiers && (
                            <button
                              type="button"
                              onClick={() => onSelectItem(item)}
                              className="self-start inline-flex items-center gap-1 text-xs font-medium text-[#166534] hover:text-[#14532D] py-1 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              Customize
                            </button>
                          )}
                        </div>

                        {/* Right: Small Dish Thumbnail + Quick Multi-Item Stepper */}
                        <div className="w-[88px] sm:w-[104px] shrink-0 flex flex-col items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectItem(item)}
                            className="w-[88px] h-[84px] sm:w-[104px] sm:h-[96px] rounded-xl overflow-hidden bg-[#EFECE5] border border-[#ECECE7] shrink-0 cursor-pointer"
                            aria-label={`View details for ${item.name}`}
                          >
                            {!failedImages[item.id] ? (
                              <img
                                src={item.image}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                                }
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center p-2 text-center text-[11px] font-medium text-[#575752]">
                                {item.category}
                              </div>
                            )}
                          </button>

                          {!isAcceptingOrders ? (
                            <button
                              type="button"
                              disabled
                              className="w-full min-h-[40px] px-2 rounded-xl border border-[#E5E5E0] bg-[#F2F2EE] text-[#8E8E87] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-not-allowed"
                            >
                              <BellOff className="w-3.5 h-3.5" />
                              Paused
                            </button>
                          ) : inCartQty === 0 ? (
                            <button
                              type="button"
                              onClick={() => onQuickAddItem(item)}
                              className="w-full min-h-[40px] px-2 rounded-xl border border-[#166534] bg-[#166534]/[0.06] hover:bg-[#166534] text-[#166534] hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          ) : (
                            <div className="w-full min-h-[40px] rounded-xl bg-[#166534] text-white flex items-center justify-between overflow-hidden">
                              <button
                                type="button"
                                onClick={() => onQuickDecrementItem(item.id)}
                                aria-label={`Remove one ${item.name}`}
                                className="min-h-[40px] w-8 flex items-center justify-center hover:bg-[#14532D] transition-colors cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono tabular-nums text-xs font-semibold">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                onClick={() => onQuickAddItem(item)}
                                aria-label={`Add one more ${item.name}`}
                                className="min-h-[40px] w-8 flex items-center justify-center hover:bg-[#14532D] transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Live Bag Summary Sidebar */}
        {cartItemCount > 0 && (
          <aside className="hidden lg:block lg:col-span-4 sticky top-20 bg-white rounded-2xl border border-[#E5E5E0] p-6 space-y-5">
            <div className="flex items-baseline justify-between">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#141413]">Current Order</h2>
                <p className="text-xs text-[#6B6B65] mt-0.5 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Est. {estimatedOrderMinutes} min cook &amp; serve time
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
                {cartItemCount} item{cartItemCount === 1 ? '' : 's'}
              </span>
            </div>

            <div className="divide-y divide-[#ECECE7] max-h-72 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={item.cartItemId} className="py-3 first:pt-0 flex justify-between gap-3">
                  <div className="min-w-0 flex items-start gap-2">
                    <div className="pt-0.5">
                      <DietIcon isVeg={item.isVeg} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141413] truncate">
                        <span className="font-mono tabular-nums text-[#575752] mr-1.5">
                          {item.quantity}x
                        </span>
                        {item.name}
                      </p>
                      {item.selectedModifiers.length > 0 && (
                        <p className="text-xs text-[#6B6B65] truncate mt-0.5">
                          {item.selectedModifiers.map((m) => m.optionLabel).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-medium text-[#141413] shrink-0">
                    {formatMoney(item.unitPrice * item.quantity, restaurant.currencySymbol)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#ECECE7] flex items-center justify-between text-sm font-semibold text-[#141413]">
              <span>Order Total</span>
              <span className="font-mono tabular-nums text-base">
                {formatMoney(cartSubtotal, restaurant.currencySymbol)}
              </span>
            </div>

            <button
              type="button"
              disabled={!isAcceptingOrders}
              onClick={onOpenCart}
              className={`w-full min-h-[48px] px-5 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors ${
                isAcceptingOrders
                  ? 'bg-[#166534] hover:bg-[#14532D] text-white cursor-pointer'
                  : 'bg-[#E5E5E0] text-[#6B6B65] cursor-not-allowed'
              }`}
            >
              <span>{isAcceptingOrders ? 'Review & Send to Kitchen' : 'Orders Currently Paused'}</span>
              {isAcceptingOrders ? <ArrowRight className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </button>
          </aside>
        )}
      </section>

      {/* Mobile Floating Bag CTA */}
      {cartItemCount > 0 && (
        <div className="lg:hidden fixed bottom-[calc(4rem+env(safe-area-inset-bottom)+0.5rem)] inset-x-3.5 z-30">
          <button
            type="button"
            disabled={!isAcceptingOrders}
            onClick={onOpenCart}
            className={`w-full min-h-[52px] px-4 rounded-xl text-sm font-semibold flex items-center justify-between shadow-lg transition-all ${
              isAcceptingOrders
                ? 'bg-[#166534] hover:bg-[#14532D] active:scale-[0.99] text-white shadow-[#141413]/20 cursor-pointer'
                : 'bg-[#7F1D1D] text-white shadow-[#141413]/20 cursor-not-allowed'
            }`}
          >
            <div className="text-left">
              <p className="text-sm font-semibold leading-tight">
                {cartItemCount} item{cartItemCount === 1 ? '' : 's'} ·{' '}
                <span className="font-mono tabular-nums">
                  {formatMoney(cartSubtotal, restaurant.currencySymbol)}
                </span>
              </p>
              <p className="text-[11px] text-white/80 font-mono tabular-nums">
                {isAcceptingOrders
                  ? `Est. ${estimatedOrderMinutes} min cook time`
                  : 'Ordering paused by kitchen'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
              {isAcceptingOrders ? (
                <>
                  Place Order
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <BellOff className="w-4 h-4" />
                  Paused
                </>
              )}
            </span>
          </button>
        </div>
      )}

      {/* Daily Special / Promo Offer Review Pop-up */}
      <OfferReviewModal
        banner={reviewingSpecial}
        restaurant={restaurant}
        isAcceptingOrders={isAcceptingOrders}
        onAddOfferToCart={onAddOfferToCart}
        onClose={() => setReviewingSpecial(null)}
      />
    </div>
  );
}
