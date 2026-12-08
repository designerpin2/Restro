import { useMemo, useState } from 'react';
import { Minus, Plus, X, Check, Clock, Flame, BellOff } from 'lucide-react';
import type { CartItem, MenuItem, SelectedModifier } from '../types/order';
import { formatMoney } from '../utils/format';
import { DietIcon } from './DietIcon';

interface MenuItemModalProps {
  item: MenuItem;
  currencySymbol: string;
  acceptingOrders?: boolean;
  onClose: () => void;
  onAddToCart: (cartItem: CartItem) => void;
}

export function MenuItemModal({
  item,
  currencySymbol,
  acceptingOrders = true,
  onClose,
  onAddToCart,
}: MenuItemModalProps) {
  const initialSelections = useMemo(() => {
    const defaults: Record<string, string[]> = {};
    item.modifiers.forEach((group) => {
      if (group.required && group.options.length > 0) {
        defaults[group.id] = [group.options[0].id];
      } else {
        defaults[group.id] = [];
      }
    });
    return defaults;
  }, [item]);

  const [selections, setSelections] = useState<Record<string, string[]>>(initialSelections);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const toggleOption = (
    groupId: string,
    optionId: string,
    multiSelect: boolean,
    required: boolean
  ) => {
    setSelections((prev) => {
      const current = prev[groupId] ?? [];
      if (multiSelect) {
        const exists = current.includes(optionId);
        return {
          ...prev,
          [groupId]: exists ? current.filter((id) => id !== optionId) : [...current, optionId],
        };
      }
      if (current.includes(optionId) && !required) {
        return { ...prev, [groupId]: [] };
      }
      return { ...prev, [groupId]: [optionId] };
    });
  };

  const selectedModifiers: SelectedModifier[] = useMemo(() => {
    const list: SelectedModifier[] = [];
    item.modifiers.forEach((group) => {
      const chosenIds = selections[group.id] ?? [];
      group.options.forEach((opt) => {
        if (chosenIds.includes(opt.id)) {
          list.push({
            groupId: group.id,
            groupName: group.name,
            optionId: opt.id,
            optionLabel: opt.label,
            priceDelta: opt.priceDelta,
          });
        }
      });
    });
    return list;
  }, [item.modifiers, selections]);

  const modifiersTotal = selectedModifiers.reduce((sum, mod) => sum + mod.priceDelta, 0);
  const unitPrice = item.price + modifiersTotal;
  const lineTotal = unitPrice * quantity;

  const handleConfirm = () => {
    if (!acceptingOrders) return;
    const unitCost = Math.round(
      (item.costPrice || Math.round(item.price * 0.4)) + modifiersTotal * 0.45
    );
    const cartItem: CartItem = {
      cartItemId: `${item.id}-${Date.now().toString(36)}`,
      menuItemId: item.id,
      name: item.name,
      basePrice: item.price,
      unitPrice,
      unitCost,
      prepMinutes: item.prepMinutes,
      isVeg: item.isVeg,
      quantity,
      selectedModifiers,
      specialInstructions: notes.trim(),
    };
    onAddToCart(cartItem);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#141413]/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-item-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E5E5E0] max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-[#D6D6D0]" aria-hidden="true" />
        </div>

        <div className="relative">
          {item.image && !imgFailed ? (
            <div className="h-44 sm:h-48 w-full bg-[#EFECE5] overflow-hidden">
              <img
                src={item.image}
                alt={item.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="h-24 w-full bg-[#ECECE7] flex items-end px-6 pb-4">
              <span className="text-xs font-medium text-[#575752]">
                {item.category} · {item.prepMinutes} min
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization"
            className="absolute top-3 right-3 min-h-[44px] min-w-[44px] rounded-full bg-white/90 text-[#141413] border border-[#E5E5E0] flex items-center justify-center hover:bg-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          <div>
            <div className="flex items-start justify-between gap-4">
              <h2
                id="customize-item-title"
                className="font-display text-xl sm:text-2xl font-semibold text-[#141413] leading-snug"
              >
                {item.name}
              </h2>
              <span className="font-mono tabular-nums text-base font-semibold text-[#141413] shrink-0 pt-1">
                {item.priceLabel ?? formatMoney(item.price, currencySymbol)}
              </span>
            </div>
            <p className="mt-2 text-sm text-[#575752] leading-relaxed">{item.description}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#575752]">
              <DietIcon isVeg={item.isVeg} showLabel />
              <span aria-hidden="true">·</span>
              <span>{item.category}</span>
              {item.spiceLevel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#141413]">
                    <Flame
                      className={`w-3.5 h-3.5 ${
                        item.spiceLevel === 'Spicy'
                          ? 'text-[#B91C1C]'
                          : item.spiceLevel === 'Medium'
                            ? 'text-[#B45309]'
                            : 'text-[#6B6B65]'
                      }`}
                    />
                    {item.spiceLevel}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {item.prepMinutes} min cook time
              </span>
            </div>
          </div>

          {item.modifiers.map((group) => {
            const chosen = selections[group.id] ?? [];
            return (
              <div key={group.id} className="pt-5 border-t border-[#ECECE7]">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-[#141413]">{group.name}</h3>
                  <span className="text-xs text-[#6B6B65]">
                    {group.required
                      ? 'Choose 1'
                      : group.multiSelect
                        ? 'Optional · Multiple'
                        : 'Optional'}
                  </span>
                </div>

                <div className="space-y-2">
                  {group.options.map((opt) => {
                    const isSelected = chosen.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          toggleOption(group.id, opt.id, group.multiSelect, group.required)
                        }
                        className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#166534] bg-[#166534]/[0.05] text-[#141413]'
                            : 'border-[#E5E5E0] bg-white text-[#141413] hover:border-[#C5C5BD]'
                        }`}
                      >
                        <span className="flex items-center gap-3 text-sm font-medium">
                          <span
                            className={`w-5 h-5 flex items-center justify-center border transition-colors shrink-0 ${
                              group.multiSelect ? 'rounded-md' : 'rounded-full'
                            } ${
                              isSelected
                                ? 'bg-[#166534] border-[#166534] text-white'
                                : 'border-[#C8C8C0] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>{opt.label}</span>
                        </span>

                        {opt.priceDelta > 0 && (
                          <span className="font-mono tabular-nums text-xs text-[#575752] shrink-0">
                            +{formatMoney(opt.priceDelta, currencySymbol)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="pt-5 border-t border-[#ECECE7]">
            <label
              htmlFor="kitchen-notes"
              className="block text-sm font-semibold text-[#141413] mb-2"
            >
              Kitchen note
            </label>
            <input
              id="kitchen-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={140}
              placeholder="Less onion, well-done yolk, extra green chutney..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] placeholder:text-[#8E8E87] focus:bg-white focus:border-[#166534] focus:outline-none"
            />
          </div>
        </div>

        <div className="p-4 sm:px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-[#E5E5E0] bg-white space-y-2.5">
          {!acceptingOrders && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-medium text-[#991B1B] flex items-center gap-2"
            >
              <BellOff className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
              <span>Ordering is currently paused by the kitchen.</span>
            </div>
          )}
          <div className="flex items-center gap-3">
            <div className="flex items-center border border-[#E5E5E0] rounded-xl bg-[#F7F7F5]">
              <button
                type="button"
                disabled={!acceptingOrders}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="min-h-[46px] min-w-[44px] flex items-center justify-center text-[#141413] hover:bg-[#ECECE7] disabled:opacity-50 rounded-l-xl transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-8 text-center font-mono tabular-nums text-sm font-semibold text-[#141413]">
                {quantity}
              </span>
              <button
                type="button"
                disabled={!acceptingOrders}
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                aria-label="Increase quantity"
                className="min-h-[46px] min-w-[44px] flex items-center justify-center text-[#141413] hover:bg-[#ECECE7] disabled:opacity-50 rounded-r-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!acceptingOrders}
              onClick={handleConfirm}
              className={`flex-1 min-h-[48px] px-5 rounded-xl text-sm font-semibold flex items-center justify-between transition-all ${
                acceptingOrders
                  ? 'bg-[#166534] hover:bg-[#14532D] active:scale-[0.99] text-white cursor-pointer'
                  : 'bg-[#E5E5E0] text-[#6B6B65] cursor-not-allowed'
              }`}
            >
              <span>{acceptingOrders ? 'Add to Order' : 'Ordering Paused'}</span>
              <span className="font-mono tabular-nums">
                {formatMoney(lineTotal, currencySymbol)}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
