import { useMemo, useState } from 'react';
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
} from 'lucide-react';
import { HERO_IMAGE, MENU_CATEGORIES, MENU_ITEMS } from '../data/menu';
import { estimateOrderPrepMinutes, formatMoney } from '../utils/format';
import type {
  CartItem,
  FulfillmentType,
  MenuCategory,
  MenuItem,
  SpiceLevel,
  VenueSettings,
} from '../types/order';

interface CustomerMenuViewProps {
  settings: VenueSettings;
  cart: CartItem[];
  fulfillmentType: FulfillmentType;
  tableNumber: string;
  activeOrderCount: number;
  onFulfillmentChange: (next: FulfillmentType) => void;
  onTableNumberChange: (next: string) => void;
  onSelectItem: (item: MenuItem) => void;
  onQuickAddItem: (item: MenuItem) => void;
  onQuickDecrementItem: (menuItemId: string) => void;
  onOpenCart: () => void;
  onOpenTracker: () => void;
}

function renderSpiceIndicator(level: SpiceLevel) {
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
  settings,
  cart,
  fulfillmentType,
  tableNumber,
  activeOrderCount,
  onFulfillmentChange,
  onTableNumberChange,
  onSelectItem,
  onQuickAddItem,
  onQuickDecrementItem,
  onOpenCart,
  onOpenTracker,
}: CustomerMenuViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | MenuCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const isStreetOnly = settings.venueMode === 'street_counter';
  const effectiveFulfillment: FulfillmentType =
    isStreetOnly && fulfillmentType === 'dine_in' ? 'street_queue' : fulfillmentType;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MENU_ITEMS.filter((item) => {
      const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [selectedCategory, searchQuery]);

  // Group items by category when viewing All so the 44-item menu stays structured and easy to browse
  const groupedSections = useMemo(() => {
    if (selectedCategory !== 'All' || searchQuery.trim()) {
      return [{ title: selectedCategory === 'All' ? 'Matching Dishes' : selectedCategory, items: filteredItems }];
    }
    const order: MenuCategory[] = [
      'Omelette',
      'Bhurji',
      'Kulcha Omelette',
      'Egg Burger',
      'Half Fry',
      'Egg Roll',
      'Boil Egg',
      'Special',
      'Extra Add-On',
    ];
    return order
      .map((cat) => ({
        title: cat,
        items: filteredItems.filter((item) => item.category === cat),
      }))
      .filter((section) => section.items.length > 0);
  }, [filteredItems, selectedCategory, searchQuery]);

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const estimatedOrderMinutes = estimateOrderPrepMinutes(cart, settings.estimatedPrepMinutes);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-7 pb-32 lg:pb-12">
      {/* Storefront Hero — Balanced 2-Column Split on Desktop */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#575752]">
              100% Pure Eggs · Pure Desi Ghee Option (+₹20 on any item)
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-semibold text-[#141413] leading-[1.12] tracking-tight">
              {settings.venueName}
            </h1>
            <p className="text-sm sm:text-base text-[#575752] leading-relaxed max-w-xl">
              {settings.venueSubtitle}. Add multiple dishes straight to your order, customize spice
              level or Pure Desi Ghee, and track live kitchen updates on your phone.
            </p>
            {settings.address && (
              <p className="text-xs text-[#6B6B65]">
                {settings.address} · Free home delivery above ₹300 within 2 km
              </p>
            )}
          </div>

          {/* Fulfillment & Table Picker */}
          <div className="pt-5 border-t border-[#ECECE7] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#141413]">How are you ordering?</span>
              <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
                Est. {cartItemCount > 0 ? estimatedOrderMinutes : settings.estimatedPrepMinutes} min
                order time
              </span>
            </div>

            <div
              className={`grid gap-1.5 p-1 rounded-xl bg-[#F2F2EE] ${
                isStreetOnly ? 'grid-cols-2' : 'grid-cols-3'
              }`}
            >
              {!isStreetOnly && (
                <button
                  type="button"
                  onClick={() => onFulfillmentChange('dine_in')}
                  className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    effectiveFulfillment === 'dine_in'
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <Utensils className="w-3.5 h-3.5 shrink-0" />
                  Dine-In
                </button>
              )}
              <button
                type="button"
                onClick={() => onFulfillmentChange('takeaway')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveFulfillment === 'takeaway'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                Takeaway
              </button>
              <button
                type="button"
                onClick={() => onFulfillmentChange('street_queue')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveFulfillment === 'street_queue'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                Counter Queue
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

        {/* Hero Food Photography */}
        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#E5E5E0] min-h-[200px] sm:min-h-[250px] bg-[#1D1C1A]">
          {!failedImages.hero ? (
            <img
              src={HERO_IMAGE}
              alt={`${settings.venueName} signature omelette platter`}
              referrerPolicy="no-referrer"
              onError={() => setFailedImages((prev) => ({ ...prev, hero: true }))}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-8 text-center">
              <p className="font-display text-2xl text-white">{settings.venueName}</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#141413]/85 via-[#141413]/40 to-transparent p-5 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#FDE68A]">शुद्ध भोजन · स्वस्थ जीवन</p>
              <p className="text-sm text-white font-semibold mt-0.5">
                Cooked fresh on tawa · Pure Desi Ghee +₹20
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
        </div>
      </section>

      {/* Search + 9 Category Tabs */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
          <p className="text-xs text-[#6B6B65] tabular-nums shrink-0">
            Showing {filteredItems.length} of {MENU_ITEMS.length} items · All prices in INR (₹)
          </p>
        </div>

        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 border-b border-[#E5E5E0]"
          role="tablist"
          aria-label="Menu categories"
        >
          {MENU_CATEGORIES.map((category) => {
            const active = selectedCategory === category;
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
                No dishes match &ldquo;{searchQuery}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="mt-4 min-h-[42px] px-4 rounded-xl bg-[#141413] text-white text-xs font-semibold cursor-pointer"
              >
                Show Full Menu
              </button>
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
                        className="bg-white rounded-2xl border border-[#E5E5E0] hover:border-[#C5C5BD] p-4 flex items-stretch justify-between gap-3.5 transition-colors"
                      >
                        {/* Left: Name, Price, Spicy Level, Cook Time, Description */}
                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
                          <div>
                            <div className="flex items-center gap-2 text-[11px] text-[#6B6B65]">
                              {renderSpiceIndicator(item.spiceLevel)}
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#575752]">
                                <Clock className="w-3 h-3" />
                                {item.prepMinutes} min
                              </span>
                            </div>

                            <h3 className="mt-1.5 text-[15px] font-semibold text-[#141413] leading-snug">
                              {item.name}
                            </h3>

                            <p className="mt-1 font-mono tabular-nums text-[15px] font-semibold text-[#141413]">
                              {item.priceLabel ?? formatMoney(item.price, settings.currencySymbol)}
                            </p>

                            <p className="mt-1.5 text-xs text-[#575752] leading-relaxed line-clamp-2">
                              {item.description}
                            </p>
                          </div>

                          {hasModifiers && (
                            <button
                              type="button"
                              onClick={() => onSelectItem(item)}
                              className="self-start inline-flex items-center gap-1 text-xs font-medium text-[#166534] hover:text-[#14532D] py-0.5 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              Customize (Ghee / Spice)
                            </button>
                          )}
                        </div>

                        {/* Right: Small Dish Thumbnail + Quick Multi-Item Stepper */}
                        <div className="w-24 sm:w-[104px] shrink-0 flex flex-col items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectItem(item)}
                            className="w-24 h-24 sm:w-[104px] sm:h-[96px] rounded-xl overflow-hidden bg-[#EFECE5] border border-[#ECECE7] shrink-0 cursor-pointer"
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

                          {inCartQty === 0 ? (
                            <button
                              type="button"
                              onClick={() => onQuickAddItem(item)}
                              className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#166534] bg-[#166534]/[0.06] hover:bg-[#166534] text-[#166534] hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          ) : (
                            <div className="w-full min-h-[38px] rounded-xl bg-[#166534] text-white flex items-center justify-between overflow-hidden">
                              <button
                                type="button"
                                onClick={() => onQuickDecrementItem(item.id)}
                                aria-label={`Remove one ${item.name}`}
                                className="min-h-[38px] w-8 flex items-center justify-center hover:bg-[#14532D] transition-colors cursor-pointer"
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
                                className="min-h-[38px] w-8 flex items-center justify-center hover:bg-[#14532D] transition-colors cursor-pointer"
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
                  <span className="font-mono tabular-nums text-sm font-medium text-[#141413] shrink-0">
                    {formatMoney(item.unitPrice * item.quantity, settings.currencySymbol)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#ECECE7] flex items-center justify-between text-sm font-semibold text-[#141413]">
              <span>Order Total</span>
              <span className="font-mono tabular-nums text-base">
                {formatMoney(cartSubtotal, settings.currencySymbol)}
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenCart}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Review &amp; Send to Kitchen</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </aside>
        )}
      </section>

      {/* Mobile Floating Bag CTA */}
      {cartItemCount > 0 && (
        <div className="lg:hidden fixed bottom-[68px] inset-x-4 z-30">
          <button
            type="button"
            onClick={onOpenCart}
            className="w-full min-h-[52px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-between shadow-lg shadow-[#141413]/20 transition-all cursor-pointer"
          >
            <div className="text-left">
              <p className="text-sm font-semibold leading-tight">
                {cartItemCount} item{cartItemCount === 1 ? '' : 's'} ·{' '}
                <span className="font-mono tabular-nums">
                  {formatMoney(cartSubtotal, settings.currencySymbol)}
                </span>
              </p>
              <p className="text-[11px] text-white/80 font-mono tabular-nums">
                Est. {estimatedOrderMinutes} min cook time
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
              Place Order
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
