import React, { useMemo, useState } from 'react';
import {
  X,
  Minus,
  Plus,
  ChefHat,
  Tag,
  Clock,
  ArrowRight,
  ShoppingBag,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { formatMoney } from '../utils/format';
import { DietIcon } from './DietIcon';
import type {
  CartItem,
  DailySpecialBanner,
  MenuItem,
  Restaurant,
  SelectedModifier,
} from '../types/order';

interface OfferReviewModalProps {
  banner: DailySpecialBanner | null;
  restaurant: Restaurant;
  isAcceptingOrders?: boolean;
  onAddOfferToCart: (item: CartItem, openCheckout: boolean) => void;
  onClose: () => void;
}

function getDefaultPromoTag(banner: DailySpecialBanner): string {
  if (banner.promoTag && banner.promoTag.trim()) return banner.promoTag.trim();
  if (banner.type === 'combo_offer') return 'Combo';
  return 'Offer';
}

export const OfferReviewModal: React.FC<OfferReviewModalProps> = ({
  banner,
  restaurant,
  isAcceptingOrders = true,
  onAddOfferToCart,
  onClose,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [kitchenNote, setKitchenNote] = useState('');

  const linkedDishes: MenuItem[] = useMemo(() => {
    if (!banner) return [];
    const ids =
      banner.linkedDishIds && banner.linkedDishIds.length > 0
        ? banner.linkedDishIds
        : banner.linkedDishId
          ? [banner.linkedDishId]
          : [];
    return ids
      .map((id) => restaurant.menu.find((m) => m.id === id))
      .filter((d): d is MenuItem => Boolean(d));
  }, [banner, restaurant.menu]);

  if (!banner) return null;

  const currency = restaurant.currencySymbol || '₹';
  const promoTag = getDefaultPromoTag(banner);

  const combinedLinkedPrice = linkedDishes.reduce((sum, d) => sum + (Number(d.price) || 0), 0);
  const effectiveUnitPrice =
    typeof banner.price === 'number' && banner.price > 0
      ? banner.price
      : combinedLinkedPrice > 0
        ? combinedLinkedPrice
        : 0;

  const effectiveRegularPrice =
    typeof banner.originalPrice === 'number' && banner.originalPrice > effectiveUnitPrice
      ? banner.originalPrice
      : combinedLinkedPrice > effectiveUnitPrice
        ? combinedLinkedPrice
        : null;

  const savingsPerUnit =
    effectiveRegularPrice && effectiveRegularPrice > effectiveUnitPrice
      ? Math.round((effectiveRegularPrice - effectiveUnitPrice) * 100) / 100
      : 0;

  const combinedCost =
    linkedDishes.length > 0
      ? linkedDishes.reduce(
          (sum, d) => sum + (d.costPrice > 0 ? d.costPrice : Math.round(d.price * 0.4)),
          0
        )
      : Math.round(effectiveUnitPrice * 0.4);

  const estimatedPrepMinutes =
    linkedDishes.length > 0
      ? Math.max(...linkedDishes.map((d) => d.prepMinutes || restaurant.estimatedPrepMinutes))
      : restaurant.estimatedPrepMinutes || 10;

  const isAllVeg = linkedDishes.length > 0 ? linkedDishes.every((d) => d.isVeg) : true;
  const lineTotal = effectiveUnitPrice * quantity;

  const hasValidImage = Boolean(banner.image) && !banner.image.startsWith('dishMedia:');

  const buildOfferCartItem = (): CartItem => {
    const includedModifiers: SelectedModifier[] = linkedDishes.map((dish) => ({
      groupId: 'promo-includes',
      groupName: 'Included Dish',
      optionId: dish.id,
      optionLabel: dish.name,
      priceDelta: 0,
    }));

    return {
      cartItemId: `promo-${banner.id}-${Date.now().toString(36)}`,
      menuItemId: linkedDishes[0]?.id ?? banner.id,
      name: banner.title,
      basePrice: effectiveRegularPrice ?? effectiveUnitPrice,
      unitPrice: effectiveUnitPrice,
      unitCost: combinedCost,
      prepMinutes: estimatedPrepMinutes,
      isVeg: isAllVeg,
      quantity,
      selectedModifiers: includedModifiers,
      specialInstructions: kitchenNote.trim().slice(0, 200),
      promoTag,
      promoBannerId: banner.id,
    };
  };

  const handleConfirm = (openCheckout: boolean) => {
    if (!isAcceptingOrders) return;
    const cartItem = buildOfferCartItem();
    onAddOfferToCart(cartItem, openCheckout);
    setQuantity(1);
    setKitchenNote('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#141413]/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offer-review-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl border border-[#E5E5E0] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Hero Image / Artwork */}
        <div className="relative h-44 sm:h-52 bg-[#1C1917] shrink-0 overflow-hidden">
          {hasValidImage ? (
            <img
              src={banner.image}
              alt={banner.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#2A1107] via-[#7C2D12] to-[#C2410C] text-white">
              <ChefHat className="w-8 h-8 text-[#FDE68A] mb-2" />
              <p className="font-display text-xl font-semibold">{banner.title}</p>
            </div>
          )}

          <div
            className="absolute inset-0 bg-gradient-to-t from-[#141413]/85 via-[#141413]/25 to-black/25"
            aria-hidden="true"
          />

          {/* Top Bar: Badges + Close */}
          <div className="absolute inset-x-0 top-0 p-3.5 sm:p-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EA580C] text-white text-[11px] font-bold uppercase tracking-wider shadow-xs">
                <Sparkles className="w-3 h-3" />
                {banner.badge}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FEF3C7] text-[#92400E] text-[11px] font-bold uppercase tracking-wider shadow-xs">
                <Tag className="w-3 h-3" />
                {promoTag}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close offer details"
              className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom Banner Title Overlay */}
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A]">
              {banner.type === 'chef_recommendation'
                ? "Chef's Recommendation"
                : banner.type === 'combo_offer'
                  ? 'Combo Offer'
                  : banner.type === 'seasonal'
                    ? 'Seasonal Special'
                    : 'Daily Special'}
            </p>
            <h2
              id="offer-review-modal-title"
              className="mt-0.5 font-display text-xl sm:text-2xl font-semibold text-white leading-snug"
            >
              {banner.title}
            </h2>
          </div>
        </div>

        {/* Scrollable Body: Offer Details + Included Dishes + Quantity & Notes */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Offer Price + Savings + Prep Time Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0]">
            <div>
              <p className="text-[11px] font-medium text-[#6B6B65]">Special Offer Price</p>
              <div className="mt-0.5 flex items-baseline gap-2 flex-wrap">
                <span className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#141413]">
                  {effectiveUnitPrice > 0 ? formatMoney(effectiveUnitPrice, currency) : 'Included'}
                </span>
                {effectiveRegularPrice && (
                  <span className="font-mono tabular-nums text-sm text-[#8E8E87] line-through">
                    {formatMoney(effectiveRegularPrice, currency)}
                  </span>
                )}
                {savingsPerUnit > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] font-bold text-[#166534]">
                    Save {formatMoney(savingsPerUnit, currency)}
                  </span>
                )}
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E5E0] text-xs font-medium text-[#141413]">
              <Clock className="w-3.5 h-3.5 text-[#166534]" />
              <span className="font-mono tabular-nums">~{estimatedPrepMinutes} min</span>
            </div>
          </div>

          {/* Admin-Provided Offer Description */}
          {banner.subtitle && (
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B6B65]">
                Offer Details
              </p>
              <p className="text-sm text-[#3F3F3B] leading-relaxed">{banner.subtitle}</p>
            </div>
          )}

          {/* Included Dishes Breakdown */}
          {linkedDishes.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6B6B65]">
                  What&apos;s Included ({linkedDishes.length}{' '}
                  {linkedDishes.length === 1 ? 'Dish' : 'Dishes'})
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#166534]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Freshly prepared
                </span>
              </div>

              <div className="rounded-xl border border-[#E5E5E0] divide-y divide-[#ECECE7] overflow-hidden">
                {linkedDishes.map((dish) => (
                  <div
                    key={dish.id}
                    className="p-3 bg-white flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <DietIcon isVeg={dish.isVeg} />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-[#141413] truncate">
                          {dish.name}
                        </p>
                        {dish.description ? (
                          <p className="text-[11px] text-[#6B6B65] line-clamp-1">
                            {dish.description}
                          </p>
                        ) : (
                          <p className="text-[11px] text-[#6B6B65]">{dish.category}</p>
                        )}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-[#6B6B65] shrink-0">
                      {formatMoney(dish.price, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quantity & Optional Kitchen Note */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Offer Quantity
              </label>
              <div className="inline-flex items-center border border-[#E5E5E0] rounded-xl bg-[#FAF9F7]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease offer quantity"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center text-[#141413] hover:bg-[#ECECE7] rounded-l-xl cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center font-mono tabular-nums text-sm font-bold text-[#141413]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Increase offer quantity"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center text-[#141413] hover:bg-[#ECECE7] rounded-r-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="sm:col-span-7">
              <label
                htmlFor="offer-kitchen-note"
                className="block text-xs font-semibold text-[#3F3F3B] mb-1.5"
              >
                Kitchen Note (Optional)
              </label>
              <input
                id="offer-kitchen-note"
                type="text"
                maxLength={200}
                value={kitchenNote}
                onChange={(e) => setKitchenNote(e.target.value)}
                placeholder="e.g. Less spicy, extra chutney"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs sm:text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Sticky Action Footer: Review & Send to Kitchen OR Add to Bag */}
        <div className="p-4 sm:px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-[#E5E5E0] bg-white space-y-2.5">
          {!isAcceptingOrders && (
            <p className="text-xs font-medium text-[#991B1B] text-center">
              {restaurant.name} is currently paused and not accepting new orders.
            </p>
          )}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              disabled={!isAcceptingOrders}
              onClick={() => handleConfirm(false)}
              className="min-h-[46px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              Add to Bag
            </button>

            <button
              type="button"
              disabled={!isAcceptingOrders}
              onClick={() => handleConfirm(true)}
              className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-between gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                Review &amp; Send to Kitchen
                <ArrowRight className="w-4 h-4" />
              </span>
              <span className="font-mono tabular-nums">
                {formatMoney(lineTotal, currency)}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
