import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CopyPlus,
  List,
  Pencil,
  Plus,
  ScanLine,
  Search,
  Send,
  X,
} from 'lucide-react';
import { formatMoney } from '../utils/format';
import { CategorySelectField } from './CategorySelectField';
import { DietIcon } from './DietIcon';
import { DishImageUploadField } from './DishImageUploadField';
import { MenuPamphletScanner } from './MenuPamphletScanner';
import type { AddDishInput, UpdateDishInput } from '../hooks/useLiveOrders';
import type { MenuItem, Restaurant, SpiceLevel } from '../types/order';

interface SuperAdminDishCatalogPanelProps {
  restaurants: Restaurant[];
  targetRestroId: string;
  onSelectTargetRestroId: (restaurantId: string) => void;
  onUploadDishImage: (restaurantId: string, file: File) => Promise<string>;
  onAddDish: (restaurantId: string, input: AddDishInput) => Promise<Restaurant>;
  onAddBulkDishes: (
    restaurantId: string,
    items: AddDishInput[]
  ) => Promise<{ restaurant: Restaurant; addedCount: number }>;
  onUpdateDish: (
    restaurantId: string,
    itemId: string,
    patch: UpdateDishInput
  ) => Promise<Restaurant>;
}

interface FlatDishRow {
  rowKey: string;
  normalizedName: string;
  dish: MenuItem;
  restaurantId: string;
  restaurantName: string;
  currencySymbol: string;
  hasDesiGheeModifier: boolean;
}

type PublisherTabMode = 'dish_list' | 'create_dish' | 'scan_pamphlet';
type DietFilter = 'all' | 'veg' | 'non_veg';

function normalizeDishName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function dishHasDesiGhee(item: MenuItem): boolean {
  return item.modifiers.some(
    (g) =>
      g.id.toLowerCase().includes('ghee') ||
      g.name.toLowerCase().includes('ghee') ||
      g.options.some((o) => o.label.toLowerCase().includes('ghee'))
  );
}

export function SuperAdminDishCatalogPanel({
  restaurants,
  targetRestroId,
  onSelectTargetRestroId,
  onUploadDishImage,
  onAddDish,
  onAddBulkDishes,
  onUpdateDish,
}: SuperAdminDishCatalogPanelProps) {
  const [tabMode, setTabMode] = useState<PublisherTabMode>('dish_list');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // ── Dish List & Single-Restaurant Mapping Mode state ──────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [outletFilterId, setOutletFilterId] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dietFilter, setDietFilter] = useState<DietFilter>('all');

  const [isMappingMode, setIsMappingMode] = useState(false);
  const [mapDestinationRestroId, setMapDestinationRestroId] = useState<string>(
    restaurants[0]?.id ?? ''
  );
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [mappedPriceOverrides, setMappedPriceOverrides] = useState<Record<string, string>>({});
  const [mappingBusy, setMappingBusy] = useState(false);

  // ── Inline Price Edit state on Dish List ──────────────────────────
  const [editingPriceRowKey, setEditingPriceRowKey] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState('');
  const [editingPriceBusy, setEditingPriceBusy] = useState(false);

  // ── Create Dish form state (Super Admin & Restaurant Admin can set prices) ──
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState('Specials');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCost, setDishCost] = useState('');
  const [dishPrep, setDishPrep] = useState('10');
  const [dishSpice, setDishSpice] = useState<SpiceLevel>('Medium');
  const [dishIsVeg, setDishIsVeg] = useState(true);
  const [dishGhee, setDishGhee] = useState(false);
  const [dishImageRef, setDishImageRef] = useState('');
  const [dishImagePreview, setDishImagePreview] = useState('/assets/dishes/special.jpg');
  const [dishDesc, setDishDesc] = useState('');
  const [dishBusy, setDishBusy] = useState(false);

  const selectedTargetRestaurant =
    restaurants.find((r) => r.id === targetRestroId) ?? restaurants[0];

  const destinationRestaurant =
    restaurants.find((r) => r.id === mapDestinationRestroId) ?? restaurants[0];

  const destinationDishNameSet = useMemo(() => {
    const set = new Set<string>();
    (destinationRestaurant?.menu ?? []).forEach((item) => {
      set.add(normalizeDishName(item.name));
    });
    return set;
  }, [destinationRestaurant]);

  const allDishes = useMemo<FlatDishRow[]>(() => {
    const rows: FlatDishRow[] = [];
    restaurants.forEach((restro) => {
      restro.menu.forEach((dish) => {
        rows.push({
          rowKey: `${restro.id}::${dish.id}`,
          normalizedName: normalizeDishName(dish.name),
          dish,
          restaurantId: restro.id,
          restaurantName: restro.name,
          currencySymbol: restro.currencySymbol,
          hasDesiGheeModifier: dishHasDesiGhee(dish),
        });
      });
    });
    return rows.sort((a, b) => a.dish.name.localeCompare(b.dish.name));
  }, [restaurants]);

  const allCategories = useMemo(() => {
    const set = new Set<string>();
    restaurants.forEach((r) => {
      r.menu.forEach((m) => {
        if (m.category?.trim()) set.add(m.category.trim());
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [restaurants]);

  const filteredDishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDishes.filter((row) => {
      if (outletFilterId !== 'all' && row.restaurantId !== outletFilterId) return false;
      if (categoryFilter !== 'all' && row.dish.category !== categoryFilter) return false;
      if (dietFilter === 'veg' && !row.dish.isVeg) return false;
      if (dietFilter === 'non_veg' && row.dish.isVeg) return false;
      if (!q) return true;
      return (
        row.dish.name.toLowerCase().includes(q) ||
        row.restaurantName.toLowerCase().includes(q) ||
        row.dish.category.toLowerCase().includes(q) ||
        (row.dish.isVeg ? 'veg' : 'non-veg').includes(q)
      );
    });
  }, [allDishes, searchQuery, outletFilterId, categoryFilter, dietFilter]);

  const showNotice = (message: string) => {
    setErrorMsg(null);
    setFeedback(message);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === message ? null : curr));
    }, 5500);
  };

  const handleOpenMappingMode = () => {
    setErrorMsg(null);
    setEditingPriceRowKey(null);
    setIsMappingMode(true);
    setSelectedRowKeys([]);
    setMappedPriceOverrides({});
    if (!mapDestinationRestroId && restaurants[0]) {
      setMapDestinationRestroId(restaurants[0].id);
    }
  };

  const handleCancelMappingMode = () => {
    setIsMappingMode(false);
    setSelectedRowKeys([]);
    setMappedPriceOverrides({});
  };

  const toggleSelectRow = (rowKey: string) => {
    setSelectedRowKeys((prev) =>
      prev.includes(rowKey) ? prev.filter((k) => k !== rowKey) : [...prev, rowKey]
    );
  };

  const selectableVisibleKeys = useMemo(
    () =>
      filteredDishes
        .filter((row) => row.restaurantId !== destinationRestaurant?.id)
        .map((row) => row.rowKey),
    [filteredDishes, destinationRestaurant?.id]
  );

  const allVisibleSelected =
    selectableVisibleKeys.length > 0 &&
    selectableVisibleKeys.every((key) => selectedRowKeys.includes(key));

  const handleToggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedRowKeys((prev) => prev.filter((k) => !selectableVisibleKeys.includes(k)));
    } else {
      setSelectedRowKeys((prev) => Array.from(new Set([...prev, ...selectableVisibleKeys])));
    }
  };

  const handleTransferMappedDishes = async () => {
    if (!destinationRestaurant || selectedRowKeys.length === 0) return;

    const chosenRows = allDishes.filter((row) => selectedRowKeys.includes(row.rowKey));
    if (chosenRows.length === 0) return;

    const seenNames = new Set<string>();
    const payloads: AddDishInput[] = [];
    for (const row of chosenRows) {
      if (seenNames.has(row.normalizedName)) continue;
      seenNames.add(row.normalizedName);
      const overrideVal = Number(mappedPriceOverrides[row.rowKey]);
      const resolvedPrice =
        Number.isFinite(overrideVal) && overrideVal > 0
          ? Math.round(overrideVal)
          : row.dish.price > 0
            ? row.dish.price
            : 100;
      const resolvedCost =
        row.dish.costPrice > 0 && resolvedPrice === row.dish.price
          ? row.dish.costPrice
          : Math.round(resolvedPrice * 0.4);
      payloads.push({
        name: row.dish.name,
        category: row.dish.category || 'Specials',
        description: row.dish.description || 'Freshly prepared to order.',
        price: resolvedPrice,
        costPrice: resolvedCost,
        prepMinutes: row.dish.prepMinutes || 10,
        spiceLevel: row.dish.spiceLevel,
        plateSizes: resolvedPrice === row.dish.price ? row.dish.plateSizes : undefined,
        isVeg: row.dish.isVeg,
        image: row.dish.image || '/assets/dishes/special.jpg',
        includeDesiGheeOption: row.hasDesiGheeModifier,
      });
    }

    setMappingBusy(true);
    setErrorMsg(null);
    try {
      const result = await onAddBulkDishes(destinationRestaurant.id, payloads);
      setIsMappingMode(false);
      setSelectedRowKeys([]);
      setMappedPriceOverrides({});
      showNotice(
        `Transferred ${result.addedCount} ${result.addedCount === 1 ? 'dish' : 'dishes'} to ${destinationRestaurant.name}. Both Super Admin and Restaurant Admin can adjust pricing anytime.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to map selected dishes.');
    } finally {
      setMappingBusy(false);
    }
  };

  const handleStartInlinePriceEdit = (row: FlatDishRow) => {
    setErrorMsg(null);
    setEditingPriceRowKey(row.rowKey);
    setEditingPriceValue(row.dish.price > 0 ? String(row.dish.price) : '');
  };

  const handleSaveInlinePrice = async (row: FlatDishRow) => {
    const parsedPrice = Number(editingPriceValue);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorMsg('Please enter a valid price greater than 0.');
      return;
    }
    setEditingPriceBusy(true);
    setErrorMsg(null);
    try {
      await onUpdateDish(row.restaurantId, row.dish.id, {
        price: Math.round(parsedPrice),
        costPrice:
          row.dish.costPrice > 0 ? row.dish.costPrice : Math.round(parsedPrice * 0.4),
      });
      setEditingPriceRowKey(null);
      setEditingPriceValue('');
      showNotice(
        `Updated "${row.dish.name}" price at ${row.restaurantName} to ${formatMoney(Math.round(parsedPrice), row.currencySymbol)}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update dish price.');
    } finally {
      setEditingPriceBusy(false);
    }
  };

  const handleUploadNewDishPhoto = async (file: File) => {
    const id = selectedTargetRestaurant?.id ?? targetRestroId;
    const imageRef = await onUploadDishImage(id, file);
    const previewDataUrl = URL.createObjectURL(file);
    setDishImageRef(imageRef);
    setDishImagePreview(previewDataUrl);
    return { imageRef, previewDataUrl };
  };

  const handleCreateDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(dishPrice);
    if (!selectedTargetRestaurant || !dishName.trim() || !Number.isFinite(price) || price <= 0) {
      setErrorMsg('Please enter a dish name and a valid selling price.');
      return;
    }
    setDishBusy(true);
    setErrorMsg(null);
    try {
      const costVal = Number(dishCost);
      await onAddDish(selectedTargetRestaurant.id, {
        name: dishName.trim(),
        category: dishCategory.trim() || 'Specials',
        description: dishDesc.trim() || 'Freshly prepared to order.',
        price: Math.round(price),
        costPrice:
          Number.isFinite(costVal) && costVal > 0 ? Math.round(costVal) : Math.round(price * 0.4),
        prepMinutes: Math.max(1, Math.round(Number(dishPrep) || 10)),
        spiceLevel: dishSpice,
        isVeg: dishIsVeg,
        image: dishImageRef || '/assets/dishes/special.jpg',
        includeDesiGheeOption: dishGhee,
      });
      showNotice(
        `Published "${dishName.trim()}" (${formatMoney(Math.round(price), selectedTargetRestaurant.currencySymbol)}) to ${selectedTargetRestaurant.name}.`
      );
      setDishName('');
      setDishPrice('');
      setDishCost('');
      setDishDesc('');
      setDishImageRef('');
      setDishImagePreview('/assets/dishes/special.jpg');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create dish.');
    } finally {
      setDishBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Three Mode Tabs directly below top KPI nuggets */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#ECECE7] w-full sm:w-fit overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'dish_list', label: 'Dish List', icon: List },
              { id: 'create_dish', label: 'Create Dish', icon: Plus },
              { id: 'scan_pamphlet', label: 'Scan Menu Pamphlet', icon: ScanLine },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = tabMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTabMode(tab.id);
                  if (tab.id !== 'dish_list') {
                    setIsMappingMode(false);
                    setSelectedRowKeys([]);
                    setMappedPriceOverrides({});
                    setEditingPriceRowKey(null);
                  }
                }}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-[#575752]">
          Both Super Admin and Restaurant Admin can edit dish prices per outlet
        </p>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#166534]/10 border border-[#166534]/25 text-xs font-medium text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]"
        >
          {errorMsg}
        </div>
      )}

      {/* ── TAB 1: DISH LIST & SINGLE-RESTAURANT MAPPING FLOW ────────── */}
      {tabMode === 'dish_list' && (
        <section className="bg-white rounded-xl border border-[#E5E5E0] overflow-hidden">
          {/* Header with Primary CTA "Map Dishes to Restaurant" */}
          <div className="px-4 sm:px-5 py-4 border-b border-[#ECECE7] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#141413]">
                  Dish List
                </h2>
                <p className="text-xs text-[#6B6B65] mt-0.5">
                  All dishes across your outlets with type, outlet name, category, and editable
                  price.
                </p>
              </div>

              {!isMappingMode ? (
                <button
                  type="button"
                  onClick={handleOpenMappingMode}
                  className="min-h-[40px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <CopyPlus className="w-4 h-4" />
                  Map Dishes to Restaurant
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCancelMappingMode}
                  className="min-h-[38px] px-3.5 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#575752] hover:text-[#141413] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel Mapping
                </button>
              )}
            </div>

            {/* Single-Restaurant Mapping Picker Bar (Shown when CTA is clicked) */}
            {isMappingMode && (
              <div className="rounded-xl border border-[#166534]/35 bg-[#166534]/5 p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                  <div className="flex-1 max-w-md space-y-1">
                    <label
                      htmlFor="map-single-restaurant-select"
                      className="block text-xs font-semibold text-[#141413]"
                    >
                      Select One Destination Restaurant (1 outlet per transfer)
                    </label>
                    <select
                      id="map-single-restaurant-select"
                      value={destinationRestaurant?.id ?? ''}
                      onChange={(e) => {
                        setMapDestinationRestroId(e.target.value);
                        setSelectedRowKeys([]);
                        setMappedPriceOverrides({});
                      }}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#166534]/40 bg-white text-xs font-semibold text-[#141413]"
                    >
                      {restaurants.map((r, index) => (
                        <option key={r.id} value={r.id}>
                          {index + 1}. {r.name} ({r.menu.length} dishes)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#166534]">
                      {selectedRowKeys.length} selected
                    </span>
                    {selectedRowKeys.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRowKeys([]);
                          setMappedPriceOverrides({});
                        }}
                        className="min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-white text-xs font-medium text-[#575752] hover:text-[#141413] cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={mappingBusy || selectedRowKeys.length === 0 || !destinationRestaurant}
                      onClick={handleTransferMappedDishes}
                      className="min-h-[38px] px-4 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {mappingBusy
                        ? 'Transferring...'
                        : `Transfer ${selectedRowKeys.length} ${
                            selectedRowKeys.length === 1 ? 'Dish' : 'Dishes'
                          } to ${destinationRestaurant?.name ?? 'Restaurant'}`}
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-[#14532D]">
                  Check any dishes below to map them to{' '}
                  <span className="font-semibold">{destinationRestaurant?.name}</span> (1 outlet at
                  a time). You can customize each dish&apos;s price before transferring, and both
                  Super Admin and Restaurant Admin can change prices anytime.
                </p>
              </div>
            )}

            {/* Search & Filters (Outlet, Category, Type) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dish name, outlet, or category..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] placeholder:text-[#6B6B65]"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter by outlet name"
                  value={outletFilterId}
                  onChange={(e) => setOutletFilterId(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-medium text-[#141413]"
                >
                  <option value="all">All Outlets ({restaurants.length})</option>
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.menu.length})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-medium text-[#141413]"
                >
                  <option value="all">All Categories ({allCategories.length})</option>
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 flex items-center gap-1 p-1 rounded-lg bg-[#F2F2EE]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'veg', label: 'Veg' },
                    { id: 'non_veg', label: 'Non-Veg' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDietFilter(opt.id)}
                    className={`flex-1 min-h-[30px] rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      dietFilter === opt.id
                        ? 'bg-white text-[#141413] shadow-xs'
                        : 'text-[#575752]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Dish List Table */}
          {filteredDishes.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <p className="text-sm font-medium text-[#141413]">No dishes match your filters</p>
              <p className="text-xs text-[#6B6B65]">
                Clear your search or filter selections, or add a dish from the Create Dish tab.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[#ECECE7] bg-[#FAF9F7] text-[11px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                    {isMappingMode && (
                      <th scope="col" className="py-3 pl-5 pr-2 w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all visible dishes"
                          checked={allVisibleSelected}
                          onChange={handleToggleSelectAllVisible}
                          className="w-4 h-4 accent-[#166534] cursor-pointer"
                        />
                      </th>
                    )}
                    <th scope="col" className={`py-3 ${isMappingMode ? 'px-3' : 'pl-5 pr-3'}`}>
                      Dish Name
                    </th>
                    <th scope="col" className="py-3 px-3">
                      Type
                    </th>
                    <th scope="col" className="py-3 px-3">
                      Outlet Name
                    </th>
                    <th scope="col" className="py-3 px-3">
                      Category
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-5 text-right">
                      {isMappingMode ? 'Target Price (₹)' : 'Price'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECE7] text-xs">
                  {filteredDishes.map((row) => {
                    const isChecked = selectedRowKeys.includes(row.rowKey);
                    const isSameOutlet =
                      isMappingMode && row.restaurantId === destinationRestaurant?.id;
                    const alreadyExistsOnDestination =
                      isMappingMode &&
                      !isSameOutlet &&
                      destinationDishNameSet.has(row.normalizedName);
                    const isEditingThisPrice = editingPriceRowKey === row.rowKey;

                    return (
                      <tr
                        key={row.rowKey}
                        onClick={() => {
                          if (isMappingMode && !isSameOutlet) {
                            toggleSelectRow(row.rowKey);
                          }
                        }}
                        className={`transition-colors ${
                          isMappingMode && !isSameOutlet ? 'cursor-pointer' : ''
                        } ${
                          isChecked
                            ? 'bg-[#166534]/5'
                            : isSameOutlet
                              ? 'bg-[#FAF9F7]/60 opacity-65'
                              : 'hover:bg-[#FAF9F7]'
                        }`}
                      >
                        {isMappingMode && (
                          <td
                            className="py-3 pl-5 pr-2 align-middle"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              disabled={isSameOutlet}
                              aria-label={`Select ${row.dish.name}`}
                              checked={isChecked}
                              onChange={() => toggleSelectRow(row.rowKey)}
                              className="w-4 h-4 accent-[#166534] cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>
                        )}

                        {/* 1. Dish Name */}
                        <td
                          className={`py-3 ${isMappingMode ? 'px-3' : 'pl-5 pr-3'} align-middle`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={row.dish.image || '/assets/dishes/special.jpg'}
                              alt={row.dish.name}
                              className="h-9 w-9 rounded-lg object-cover border border-[#E5E5E0] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#141413] truncate">
                                {row.dish.name}
                              </p>
                              <p className="text-[11px] text-[#6B6B65] truncate">
                                {row.dish.prepMinutes}m prep
                                {row.dish.spiceLevel ? ` · ${row.dish.spiceLevel}` : ''}
                                {isSameOutlet && (
                                  <span className="ml-1.5 font-medium text-[#575752]">
                                    · Current outlet
                                  </span>
                                )}
                                {alreadyExistsOnDestination && (
                                  <span className="ml-1.5 font-semibold text-[#166534]">
                                    · Already on {destinationRestaurant?.name}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* 2. Type of Dish */}
                        <td className="py-3 px-3 align-middle whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#141413]">
                            <DietIcon isVeg={row.dish.isVeg} />
                            <span>{row.dish.isVeg ? 'Veg' : 'Non-Veg'}</span>
                          </span>
                        </td>

                        {/* 3. Outlet Name */}
                        <td className="py-3 px-3 align-middle font-medium text-[#141413] whitespace-nowrap">
                          {row.restaurantName}
                        </td>

                        {/* 4. Category */}
                        <td className="py-3 px-3 align-middle text-[#575752] whitespace-nowrap">
                          {row.dish.category}
                        </td>

                        {/* 5. Price (Editable for Super Admin & Customizable When Mapping) */}
                        <td
                          className="py-3 pl-3 pr-5 align-middle text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isMappingMode ? (
                            isChecked ? (
                              <div className="inline-flex items-center gap-1">
                                <span className="text-xs text-[#6B6B65]">
                                  {destinationRestaurant?.currencySymbol || '₹'}
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  aria-label={`Price for ${row.dish.name}`}
                                  value={
                                    mappedPriceOverrides[row.rowKey] ??
                                    (row.dish.price > 0 ? String(row.dish.price) : '100')
                                  }
                                  onChange={(e) =>
                                    setMappedPriceOverrides((prev) => ({
                                      ...prev,
                                      [row.rowKey]: e.target.value,
                                    }))
                                  }
                                  className="w-20 min-h-[32px] px-2 rounded-lg border border-[#166534]/40 bg-white font-mono tabular-nums text-xs font-semibold text-[#141413] text-right"
                                />
                              </div>
                            ) : (
                              <span className="font-mono tabular-nums font-semibold text-[#141413]">
                                {row.dish.price > 0
                                  ? row.dish.priceLabel ||
                                    formatMoney(row.dish.price, row.currencySymbol)
                                  : '—'}
                              </span>
                            )
                          ) : isEditingThisPrice ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <span className="text-xs text-[#6B6B65]">{row.currencySymbol}</span>
                              <input
                                type="number"
                                min={1}
                                autoFocus
                                value={editingPriceValue}
                                onChange={(e) => setEditingPriceValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSaveInlinePrice(row);
                                  } else if (e.key === 'Escape') {
                                    setEditingPriceRowKey(null);
                                  }
                                }}
                                className="w-20 min-h-[32px] px-2 rounded-lg border border-[#166534] bg-white font-mono tabular-nums text-xs font-semibold text-[#141413] text-right"
                              />
                              <button
                                type="button"
                                disabled={editingPriceBusy}
                                onClick={() => void handleSaveInlinePrice(row)}
                                aria-label="Save dish price"
                                className="min-h-[32px] min-w-[32px] rounded-lg bg-[#166534] hover:bg-[#14532D] text-white inline-flex items-center justify-center cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={editingPriceBusy}
                                onClick={() => setEditingPriceRowKey(null)}
                                aria-label="Cancel price edit"
                                className="min-h-[32px] min-w-[32px] rounded-lg border border-[#E5E5E0] bg-white text-[#575752] hover:text-[#141413] inline-flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-2">
                              {row.dish.price > 0 ? (
                                <span className="font-mono tabular-nums font-semibold text-[#141413]">
                                  {row.dish.priceLabel ||
                                    formatMoney(row.dish.price, row.currencySymbol)}
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium text-[#B45309]">
                                  Price not set
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleStartInlinePriceEdit(row)}
                                aria-label={`Edit price for ${row.dish.name}`}
                                title="Edit price"
                                className="min-h-[30px] px-2 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[11px] font-semibold text-[#575752] hover:text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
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
          )}
        </section>
      )}

      {/* ── TAB 2: CREATE DISH (WITH PRICE & COST INPUTS) ── */}
      {tabMode === 'create_dish' && selectedTargetRestaurant && (
        <form
          onSubmit={handleCreateDish}
          className="bg-white rounded-xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4 max-w-3xl"
        >
          <div>
            <h2 className="font-display text-xl font-semibold text-[#141413]">Create Dish</h2>
            <p className="text-xs text-[#6B6B65] mt-0.5">
              Publish a new dish directly to any outlet&apos;s live menu with selling price and
              food cost.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575752] mb-1">
              Target Restaurant
            </label>
            <select
              value={selectedTargetRestaurant.id}
              onChange={(e) => onSelectTargetRestroId(e.target.value)}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm font-semibold text-[#141413]"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.menu.length} dishes)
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
            <CategorySelectField
              value={dishCategory}
              onChange={setDishCategory}
              existingCategories={Array.from(
                new Set(selectedTargetRestaurant.menu.map((m) => m.category).filter(Boolean))
              )}
              tone="light"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#575752] mb-1">
                Selling Price ({selectedTargetRestaurant.currencySymbol})
              </label>
              <input
                type="number"
                required
                min={1}
                value={dishPrice}
                onChange={(e) => setDishPrice(e.target.value)}
                placeholder="140"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575752] mb-1">
                Food Cost ({selectedTargetRestaurant.currencySymbol})
              </label>
              <input
                type="number"
                min={0}
                value={dishCost}
                onChange={(e) => setDishCost(e.target.value)}
                placeholder="55"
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
              <label className="block text-xs font-medium text-[#575752] mb-1">
                Type (Veg / Non-Veg)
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
              <label className="block text-xs font-medium text-[#575752] mb-1">Spicy Level</label>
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

          <DishImageUploadField
            previewUrl={dishImagePreview}
            hasCustomImage={Boolean(dishImageRef)}
            onUploadFile={handleUploadNewDishPhoto}
            onClear={() => {
              setDishImageRef('');
              setDishImagePreview('/assets/dishes/special.jpg');
            }}
            tone="light"
          />

          <div>
            <label className="block text-xs font-medium text-[#575752] mb-1">Description</label>
            <input
              type="text"
              value={dishDesc}
              onChange={(e) => setDishDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs"
            />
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

          <button
            type="submit"
            disabled={dishBusy}
            className="min-h-[44px] px-6 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {dishBusy ? 'Publishing...' : `Create Dish for ${selectedTargetRestaurant.name}`}
          </button>
        </form>
      )}

      {/* ── TAB 3: SCAN MENU PAMPHLET (FULL PRICE EDITING ENABLED) ── */}
      {tabMode === 'scan_pamphlet' && selectedTargetRestaurant && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#E5E5E0] p-4 max-w-md">
            <label className="block text-xs font-semibold text-[#141413] mb-1.5">
              Target Restaurant for Scanned Dishes
            </label>
            <select
              value={selectedTargetRestaurant.id}
              onChange={(e) => onSelectTargetRestroId(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413]"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.menu.length} dishes)
                </option>
              ))}
            </select>
          </div>

          <MenuPamphletScanner
            restaurantName={selectedTargetRestaurant.name}
            existingCategories={Array.from(
              new Set(selectedTargetRestaurant.menu.map((m) => m.category).filter(Boolean))
            )}
            onImportDishes={(items) => onAddBulkDishes(selectedTargetRestaurant.id, items)}
            tone="light"
          />
        </div>
      )}
    </div>
  );
}
