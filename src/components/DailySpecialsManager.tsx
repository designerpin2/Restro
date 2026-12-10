import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Upload,
  Loader2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowUp,
  ArrowDown,
  ChefHat,
  Tag,
  X,
  ImagePlus,
  Search,
  Check,
} from 'lucide-react';
import { useDailySpecials } from '../hooks/useDailySpecials';
import { formatMoney } from '../utils/format';
import { DietIcon } from './DietIcon';
import type { DailySpecialBanner, Restaurant, SpecialBannerType } from '../types/order';

interface DailySpecialsManagerProps {
  restaurant: Restaurant;
  /** Optional outlet selector for Super Admin */
  restaurants?: Restaurant[];
  onSelectRestaurant?: (restaurantId: string) => void;
}

const BANNER_TYPE_OPTIONS: {
  value: SpecialBannerType;
  label: string;
  defaultBadge: string;
  defaultPromoTag: string;
}[] = [
  {
    value: 'daily_special',
    label: 'Daily Special',
    defaultBadge: "Today's Special",
    defaultPromoTag: 'Offer',
  },
  {
    value: 'chef_recommendation',
    label: "Chef's Recommendation",
    defaultBadge: "Chef's Pick",
    defaultPromoTag: 'Offer',
  },
  {
    value: 'combo_offer',
    label: 'Combo Offer',
    defaultBadge: 'Value Combo',
    defaultPromoTag: 'Combo',
  },
  {
    value: 'seasonal',
    label: 'Seasonal Highlight',
    defaultBadge: 'Limited Edition',
    defaultPromoTag: 'Offer',
  },
];

const PROMO_TAG_PRESETS = ['Offer', 'Combo', 'B1G1', 'B2G1', 'Special'];

const MAX_LINKED_DISHES = 12;

export const DailySpecialsManager: React.FC<DailySpecialsManagerProps> = ({
  restaurant,
  restaurants,
  onSelectRestaurant,
}) => {
  const {
    specials,
    rawById,
    loading,
    uploadBannerImage,
    createSpecial,
    updateSpecial,
    deleteSpecial,
  } = useDailySpecials(restaurant.id, { includeInactive: true });

  // Form / Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bannerType, setBannerType] = useState<SpecialBannerType>('daily_special');
  const [promoTag, setPromoTag] = useState('Offer');
  const [badge, setBadge] = useState("Today's Special");
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [originalPriceStr, setOriginalPriceStr] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Order Now');
  const [linkedDishIds, setLinkedDishIds] = useState<string[]>([]);
  const [dishSearch, setDishSearch] = useState('');
  const [isActive, setIsActive] = useState(true);

  // Manual banner image upload state
  const [storedImageRef, setStoredImageRef] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState('');

  // Async & feedback state
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DailySpecialBanner | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const selectedDishes = useMemo(
    () =>
      linkedDishIds
        .map((id) => restaurant.menu.find((m) => m.id === id))
        .filter((d): d is Restaurant['menu'][number] => Boolean(d)),
    [linkedDishIds, restaurant.menu]
  );

  const combinedRegularPrice = useMemo(
    () => selectedDishes.reduce((sum, dish) => sum + (Number(dish.price) || 0), 0),
    [selectedDishes]
  );

  const filteredMenuDishes = useMemo(() => {
    const q = dishSearch.trim().toLowerCase();
    return restaurant.menu.filter((dish) => {
      if (!q) return true;
      return (
        dish.name.toLowerCase().includes(q) ||
        dish.category.toLowerCase().includes(q)
      );
    });
  }, [restaurant.menu, dishSearch]);

  const resetForm = () => {
    setEditingId(null);
    setBannerType('daily_special');
    setPromoTag('Offer');
    setBadge("Today's Special");
    setTitle('');
    setSubtitle('');
    setPriceStr('');
    setOriginalPriceStr('');
    setCtaLabel('Order Now');
    setLinkedDishIds([]);
    setDishSearch('');
    setIsActive(true);
    setStoredImageRef('');
    setPreviewDataUrl('');
    setError(null);
  };

  const handleToggleLinkedDish = (dishId: string) => {
    setError(null);
    setLinkedDishIds((prev) => {
      const exists = prev.includes(dishId);
      let next: string[];
      if (exists) {
        next = prev.filter((id) => id !== dishId);
      } else {
        if (prev.length >= MAX_LINKED_DISHES) {
          setError(`You can link up to ${MAX_LINKED_DISHES} dishes in one promotional offer.`);
          return prev;
        }
        next = [...prev, dishId];
      }

      // Smart convenience auto-fill when linking dishes for the first time
      const nextDishes = next
        .map((id) => restaurant.menu.find((m) => m.id === id))
        .filter((d): d is Restaurant['menu'][number] => Boolean(d));
      const nextSum = nextDishes.reduce((s, d) => s + (Number(d.price) || 0), 0);

      if (nextDishes.length === 1 && !title.trim()) {
        setTitle(nextDishes[0].name);
        if (!subtitle.trim() && nextDishes[0].description) {
          setSubtitle(nextDishes[0].description.slice(0, 140));
        }
      }
      if (nextDishes.length >= 2 && promoTag === 'Offer' && bannerType === 'combo_offer') {
        setPromoTag('Combo');
      }
      if (nextSum > 0 && !originalPriceStr.trim()) {
        setOriginalPriceStr(String(nextSum));
      }
      if (nextSum > 0 && !priceStr.trim()) {
        setPriceStr(String(nextSum));
      }

      return next;
    });
  };

  const handleUploadCustomFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setNotice(null);
    setUploadingImg(true);
    try {
      const { imageRef, previewDataUrl: dataUrl } = await uploadBannerImage(restaurant.id, file);
      setStoredImageRef(imageRef);
      setPreviewDataUrl(dataUrl);
      setNotice('Banner image uploaded and optimized for fast mobile loading.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload banner image.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleRemoveBannerImage = () => {
    setStoredImageRef('');
    setPreviewDataUrl('');
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (title.trim().length < 2) {
      setError('Please enter a headline for your Daily Special or Promo Offer.');
      return;
    }

    const parsedPrice = Number(priceStr);
    const parsedOrig = Number(originalPriceStr);
    if (priceStr.trim() && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setError('Please enter a valid offer price.');
      return;
    }
    if (originalPriceStr.trim() && (!Number.isFinite(parsedOrig) || parsedOrig < 0)) {
      setError('Please enter a valid regular price.');
      return;
    }

    setSaving(true);
    try {
      const cleanTag = promoTag.trim().slice(0, 24) || 'Offer';
      const input = {
        type: bannerType,
        badge: badge.trim() || "Today's Special",
        promoTag: cleanTag,
        title: title.trim(),
        subtitle: subtitle.trim(),
        price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : null,
        originalPrice: Number.isFinite(parsedOrig) && parsedOrig > 0 ? parsedOrig : null,
        ctaLabel: ctaLabel.trim() || 'Order Now',
        linkedDishId: linkedDishIds[0] ?? '',
        linkedDishIds,
        image: storedImageRef,
        isActive,
      };

      if (editingId) {
        await updateSpecial(restaurant.id, editingId, input);
        setNotice(`Updated "${title.trim()}" on ${restaurant.name}'s customer menu hero.`);
      } else {
        await createSpecial(restaurant.id, input);
        setNotice(`Published "${title.trim()}" to ${restaurant.name}'s customer menu hero.`);
      }

      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save promotional banner.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (banner: DailySpecialBanner) => {
    const raw = rawById.get(banner.id);
    setEditingId(banner.id);
    setBannerType(banner.type);
    const defaultTag =
      BANNER_TYPE_OPTIONS.find((o) => o.value === banner.type)?.defaultPromoTag ?? 'Offer';
    setPromoTag(banner.promoTag || defaultTag);
    setBadge(banner.badge);
    setTitle(banner.title);
    setSubtitle(banner.subtitle);
    setPriceStr(typeof banner.price === 'number' && banner.price > 0 ? String(banner.price) : '');
    setOriginalPriceStr(
      typeof banner.originalPrice === 'number' && banner.originalPrice > 0
        ? String(banner.originalPrice)
        : ''
    );
    setCtaLabel(banner.ctaLabel || 'Order Now');
    const resolvedLinked =
      banner.linkedDishIds && banner.linkedDishIds.length > 0
        ? banner.linkedDishIds
        : banner.linkedDishId
          ? [banner.linkedDishId]
          : [];
    setLinkedDishIds(resolvedLinked);
    setIsActive(banner.isActive);
    setStoredImageRef(raw?.image ?? banner.image);
    setPreviewDataUrl(banner.image && !banner.image.startsWith('dishMedia:') ? banner.image : '');
    setError(null);
    setNotice(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleActive = async (banner: DailySpecialBanner) => {
    setBusyRowId(banner.id);
    setError(null);
    try {
      await updateSpecial(restaurant.id, banner.id, { isActive: !banner.isActive });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update banner visibility.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= specials.length) return;
    const current = specials[index];
    const swap = specials[targetIdx];
    setBusyRowId(current.id);
    try {
      await Promise.all([
        updateSpecial(restaurant.id, current.id, { sortOrder: targetIdx }),
        updateSpecial(restaurant.id, swap.id, { sortOrder: index }),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reorder banners.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setBusyRowId(pendingDelete.id);
    setError(null);
    try {
      await deleteSpecial(restaurant.id, pendingDelete.id);
      if (editingId === pendingDelete.id) resetForm();
      setNotice(`Removed "${pendingDelete.title}" from ${restaurant.name}.`);
      setPendingDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete banner.');
    } finally {
      setBusyRowId(null);
    }
  };

  const activeCount = specials.filter((s) => s.isActive).length;

  return (
    <div className="space-y-6">
      {/* Header + Optional Outlet Switcher for Super Admin */}
      <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C]">
            <ChefHat className="w-4 h-4" />
            <span>Hero Top-Right Spotlight · Customer Menu Banner</span>
          </div>
          <h2 className="mt-1 font-display text-xl sm:text-2xl font-semibold text-[#141413]">
            Daily Specials &amp; Chef Recommendations
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#575752] max-w-2xl">
            Promote today&apos;s special dishes, chef picks, B1G1 deals, or multi-dish combos in the
            top-right corner of <span className="font-semibold text-[#141413]">{restaurant.name}</span>
            &apos;s customer menu hero. Link one or multiple dishes so guests can review the complete
            offer in a pop-up before sending it to the kitchen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {restaurants && restaurants.length > 0 && onSelectRestaurant && (
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium text-[#6B6B65]">Managing Outlet</label>
              <select
                value={restaurant.id}
                onChange={(e) => {
                  onSelectRestaurant(e.target.value);
                  resetForm();
                }}
                className="min-h-[40px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413]"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="px-3.5 py-2 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0] text-right">
            <p className="text-[11px] text-[#6B6B65]">Live on Menu</p>
            <p className="font-mono text-sm font-semibold text-[#166534]">
              {activeCount} active / {specials.length} total
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs sm:text-sm text-[#166534] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs sm:text-sm text-[#991B1B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split: Left Form / Right Live Preview & Saved Banners */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Create / Edit Form */}
        <form
          ref={formRef}
          onSubmit={handleSaveBanner}
          className="xl:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#ECECE7]">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#141413]">
                {editingId ? 'Edit Promotional Banner' : 'Create New Special / Promo Offer'}
              </h3>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                Link one or multiple dishes, tag the offer type, and upload your promotional banner.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[36px] px-3 rounded-lg border border-[#E5E5E0] text-xs font-semibold text-[#575752] hover:bg-[#FAF9F7] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel Edit
              </button>
            )}
          </div>

          {/* Category & Order History Promo Tag */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Banner Category
              </label>
              <select
                value={bannerType}
                onChange={(e) => {
                  const next = e.target.value as SpecialBannerType;
                  setBannerType(next);
                  const found = BANNER_TYPE_OPTIONS.find((o) => o.value === next);
                  if (found) {
                    setBadge(found.defaultBadge);
                    setPromoTag(found.defaultPromoTag);
                  }
                }}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              >
                {BANNER_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Order History Tag (shown beside item name)
              </label>
              <input
                type="text"
                maxLength={24}
                value={promoTag}
                onChange={(e) => setPromoTag(e.target.value)}
                placeholder="Offer / Combo / B1G1"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PROMO_TAG_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPromoTag(preset)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                      promoTag.toLowerCase() === preset.toLowerCase()
                        ? 'border-[#C2410C] bg-[#FFF7ED] text-[#C2410C]'
                        : 'border-[#E5E5E0] bg-white text-[#575752] hover:text-[#141413]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Multi-Dish Linker (Select 1 or Multiple Dishes for Combos / Promos) */}
          <div className="rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#141413]">
                  Link Menu Dishes ({selectedDishes.length} selected · up to {MAX_LINKED_DISHES})
                </p>
                <p className="text-[11px] text-[#6B6B65]">
                  Select one dish for a single special, or 2–4+ dishes for a combo / B1G1 offer.
                </p>
              </div>
              {selectedDishes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setLinkedDishIds([])}
                  className="text-[11px] font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>

            {/* Selected Dishes Chips */}
            {selectedDishes.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {selectedDishes.map((dish) => (
                    <span
                      key={dish.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#166534]/30 text-xs font-medium text-[#141413]"
                    >
                      <DietIcon isVeg={dish.isVeg} />
                      <span className="max-w-[160px] truncate">{dish.name}</span>
                      <span className="font-mono text-[11px] text-[#575752]">
                        {formatMoney(dish.price, restaurant.currencySymbol)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleLinkedDish(dish.id)}
                        aria-label={`Remove ${dish.name}`}
                        className="text-[#6B6B65] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>

                {combinedRegularPrice > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[11px]">
                    <span className="text-[#166534] font-medium">
                      Combined menu value:{' '}
                      <strong className="font-mono">
                        {formatMoney(combinedRegularPrice, restaurant.currencySymbol)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOriginalPriceStr(String(combinedRegularPrice))}
                      className="font-semibold text-[#166534] underline underline-offset-2 hover:text-[#14532D] cursor-pointer"
                    >
                      Set as Regular Price
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Searchable Dish Checklist */}
            {restaurant.menu.length === 0 ? (
              <p className="text-xs text-[#6B6B65] py-2">
                Add dishes to your menu first to link them to promos.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={dishSearch}
                    onChange={(e) => setDishSearch(e.target.value)}
                    placeholder="Search dishes by name or category..."
                    className="w-full min-h-[36px] pl-8 pr-3 rounded-lg border border-[#E5E5E0] bg-white text-xs text-[#141413] focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div className="max-h-48 overflow-y-auto rounded-lg border border-[#E5E5E0] bg-white divide-y divide-[#F0F0EC]">
                  {filteredMenuDishes.length === 0 ? (
                    <p className="p-3 text-xs text-[#6B6B65] text-center">No matching dishes.</p>
                  ) : (
                    filteredMenuDishes.map((dish) => {
                      const isSelected = linkedDishIds.includes(dish.id);
                      return (
                        <button
                          key={dish.id}
                          type="button"
                          onClick={() => handleToggleLinkedDish(dish.id)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#F0FDF4]/70' : 'hover:bg-[#FAF9F7]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                isSelected
                                  ? 'bg-[#166534] border-[#166534] text-white'
                                  : 'border-[#C5C5BD] bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </span>
                            <DietIcon isVeg={dish.isVeg} />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#141413] truncate">
                                {dish.name}
                              </p>
                              <p className="text-[10px] text-[#6B6B65] truncate">
                                {dish.category}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#141413] shrink-0">
                            {formatMoney(dish.price, restaurant.currencySymbol)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Badge & Headline */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Ribbon Badge *
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="Chef's Pick"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Special Headline *
              </label>
              <input
                type="text"
                required
                maxLength={90}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend Family Combo (3 Rolls + 2 Masala Chai)"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>
          </div>

          {/* Subtitle */}
          <div>
            <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
              Offer Details / Description
            </label>
            <input
              type="text"
              maxLength={180}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Cooked fresh on tawa · Includes complimentary mint chutney"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
            />
          </div>

          {/* Promo Price, Original Price & CTA */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Offer Price ({restaurant.currencySymbol})
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                placeholder="149"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Regular Price ({restaurant.currencySymbol}, optional)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={originalPriceStr}
                onChange={(e) => setOriginalPriceStr(e.target.value)}
                placeholder="199"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Button Text
              </label>
              <input
                type="text"
                maxLength={36}
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Order Now"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>
          </div>

          {/* Manual Banner Image Upload */}
          <div className="rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#141413]">
                  Promotional Banner Image (Recommended 16:9 / 1280×720)
                </p>
                <p className="text-[11px] text-[#6B6B65]">
                  Upload a dish photo or promotional graphic to display in the top-right hero card.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingImg}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[36px] px-3.5 rounded-lg border border-[#D6D6CF] bg-white hover:bg-[#F2F2EE] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {uploadingImg ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploadingImg
                    ? 'Optimizing...'
                    : previewDataUrl
                      ? 'Replace Image'
                      : 'Upload Promo Banner'}
                </button>
                {previewDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveBannerImage}
                    className="min-h-[36px] px-3 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-xs font-semibold text-[#B91C1C] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleUploadCustomFile}
                  className="hidden"
                />
              </div>
            </div>

            {!previewDataUrl && (
              <button
                type="button"
                disabled={uploadingImg}
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed border-[#D6D6CF] bg-white hover:border-[#166534] hover:bg-[#F0FDF4]/40 transition-colors p-5 flex flex-col items-center justify-center gap-1 text-center cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-5 h-5 text-[#6B6B65]" />
                <span className="text-xs font-semibold text-[#141413]">
                  Click to upload banner artwork
                </span>
                <span className="text-[11px] text-[#6B6B65]">
                  JPG, PNG, or WebP · Automatically compressed for fast mobile menus
                </span>
              </button>
            )}
          </div>

          {/* Visibility & Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-[#166534] rounded"
              />
              Show live on Customer Menu
            </label>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving Banner...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  {editingId ? 'Save Banner Changes' : 'Publish to Hero Banner'}
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right Column: Live Hero Preview + Existing Banners List */}
        <div className="xl:col-span-5 space-y-5">
          {/* Live Customer Menu Hero Top-Right Preview */}
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#141413]">
                Live Preview · Customer Menu Top-Right Hero
              </p>
              <span className="text-[11px] font-mono text-[#6B6B65]">
                {selectedDishes.length > 0
                  ? `${selectedDishes.length} ${selectedDishes.length === 1 ? 'dish' : 'dishes'}`
                  : '16:9 Spotlight'}
              </span>
            </div>

            <div className="relative rounded-2xl overflow-hidden border border-[#E5E5E0] aspect-[16/10] bg-[#1C1917]">
              {previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt={title || 'Promo banner preview'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#2A1107] via-[#6C220B] to-[#C2410C] text-white">
                  <ChefHat className="w-7 h-7 text-[#FDBA74] mb-2" />
                  <p className="font-display text-lg font-semibold">
                    {title.trim() || 'Your Daily Special Banner'}
                  </p>
                  <p className="text-xs text-[#FED7AA] mt-1 max-w-xs">
                    Upload a banner image on the left to preview how it appears in the top-right
                    hero.
                  </p>
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#141413]/90 via-[#141413]/45 to-transparent p-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-[#EA580C] text-white text-[10px] font-bold uppercase tracking-wider">
                      {badge || "Today's Special"}
                    </span>
                    {promoTag.trim() && (
                      <span className="inline-block px-1.5 py-0.5 rounded-md bg-white/20 backdrop-blur-xs text-[#FDE68A] text-[10px] font-bold uppercase tracking-wider">
                        {promoTag.trim()}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-display text-base font-semibold text-white truncate">
                    {title.trim() || 'Headline preview'}
                  </p>
                </div>
                <span className="shrink-0 px-3 py-1.5 rounded-lg bg-white text-[#141413] text-xs font-semibold">
                  {ctaLabel.trim() || 'Order Now'}
                </span>
              </div>
            </div>
          </div>

          {/* Saved Banners CRUD List */}
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#141413]">
                Published &amp; Saved Banners ({specials.length})
              </h3>
              {loading && <Loader2 className="w-4 h-4 animate-spin text-[#6B6B65]" />}
            </div>

            {specials.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D6D6CF] bg-[#FAF9F7] p-6 text-center">
                <Tag className="w-6 h-6 text-[#9A9A92] mx-auto mb-2" />
                <p className="text-xs font-semibold text-[#141413]">
                  No Daily Specials published yet
                </p>
                <p className="text-[11px] text-[#6B6B65] mt-1">
                  Create your first promo banner on the left to spotlight daily specials, combos, or
                  chef picks in the top-right hero area.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {specials.map((banner, idx) => {
                  const dishCount =
                    banner.linkedDishIds && banner.linkedDishIds.length > 0
                      ? banner.linkedDishIds.length
                      : banner.linkedDishId
                        ? 1
                        : 0;
                  return (
                    <div
                      key={banner.id}
                      className={`rounded-xl border p-3 transition-colors ${
                        banner.isActive
                          ? 'border-[#E5E5E0] bg-white'
                          : 'border-[#ECECE7] bg-[#FAF9F7] opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-24 h-16 rounded-lg overflow-hidden border border-[#E5E5E0] bg-[#1C1917] shrink-0">
                          {banner.image && !banner.image.startsWith('dishMedia:') ? (
                            <img
                              src={banner.image}
                              alt={banner.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] text-[#A8A29E]">
                              No Image
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-[#FFF7ED] text-[#C2410C] text-[10px] font-bold uppercase">
                              {banner.badge}
                            </span>
                            {banner.promoTag && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold uppercase">
                                {banner.promoTag}
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-semibold ${
                                banner.isActive ? 'text-[#166534]' : 'text-[#6B6B65]'
                              }`}
                            >
                              {banner.isActive ? '● Live' : '○ Paused'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs sm:text-sm font-semibold text-[#141413] truncate">
                            {banner.title}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap mt-0.5">
                            {typeof banner.price === 'number' && banner.price > 0 && (
                              <p className="text-[11px] font-mono text-[#166534] font-semibold">
                                {formatMoney(banner.price, restaurant.currencySymbol)}
                                {typeof banner.originalPrice === 'number' &&
                                  banner.originalPrice > banner.price && (
                                    <span className="ml-1.5 text-[#8E8E87] line-through font-normal">
                                      {formatMoney(banner.originalPrice, restaurant.currencySymbol)}
                                    </span>
                                  )}
                              </p>
                            )}
                            {dishCount > 0 && (
                              <span className="text-[10px] text-[#575752]">
                                · {dishCount} {dishCount === 1 ? 'dish' : 'dishes'} linked
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 pt-2.5 border-t border-[#F0F0EC] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0 || busyRowId === banner.id}
                            onClick={() => void handleMoveOrder(idx, -1)}
                            title="Move up"
                            className="p-1.5 rounded-lg border border-[#E5E5E0] text-[#575752] hover:bg-[#FAF9F7] disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === specials.length - 1 || busyRowId === banner.id}
                            onClick={() => void handleMoveOrder(idx, 1)}
                            title="Move down"
                            className="p-1.5 rounded-lg border border-[#E5E5E0] text-[#575752] hover:bg-[#FAF9F7] disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyRowId === banner.id}
                            onClick={() => void handleToggleActive(banner)}
                            className="min-h-[30px] px-2.5 rounded-lg border border-[#E5E5E0] text-[11px] font-semibold text-[#3F3F3B] hover:bg-[#FAF9F7] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {banner.isActive ? (
                              <>
                                <EyeOff className="w-3 h-3" />
                                Pause
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3" />
                                Activate
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleStartEdit(banner)}
                            title="Edit banner"
                            className="min-h-[30px] px-2.5 rounded-lg border border-[#E5E5E0] text-[11px] font-semibold text-[#141413] hover:bg-[#FAF9F7] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingDelete(banner)}
                            title="Delete banner"
                            className="min-h-[30px] px-2 rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-[#E5E5E0] max-w-md w-full p-5 sm:p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-[#141413]">
              Delete Daily Special Banner?
            </h3>
            <p className="text-xs sm:text-sm text-[#575752]">
              Are you sure you want to permanently remove{' '}
              <span className="font-semibold text-[#141413]">&ldquo;{pendingDelete.title}&rdquo;</span>{' '}
              from {restaurant.name}&apos;s customer menu hero?
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[#E5E5E0] text-xs font-semibold text-[#3F3F3B] hover:bg-[#FAF9F7] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyRowId === pendingDelete.id}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {busyRowId === pendingDelete.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Delete Banner
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
