import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Check,
  CheckCircle2,
  ExternalLink,
  Layers,
  Mail,
  Plus,
  QrCode,
  Save,
  ScanLine,
  Search,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  getRestaurantLoginUrl,
  getRestaurantPublicUrl,
  LIVE_APP_URL,
  sanitizeHttpUrl,
  sanitizeUsername,
} from '../firebase';
import { formatMoney } from '../utils/format';
import { getUpiIdError, normalizeUpiId } from '../utils/validation';
import { CategorySelectField } from './CategorySelectField';
import { DietIcon } from './DietIcon';
import { DishImageUploadField } from './DishImageUploadField';
import { MenuPamphletScanner } from './MenuPamphletScanner';
import type { AddDishInput, CreateRestaurantInput } from '../hooks/useLiveOrders';
import type {
  MenuItem,
  Restaurant,
  RestaurantDietaryType,
  SpiceLevel,
  VenueMode,
} from '../types/order';

export interface RestaurantOverlayPrefill {
  name?: string;
  address?: string;
  phone?: string;
  ownerName?: string;
  ownerPhone?: string;
  restaurantEmail?: string;
  adminEmail?: string;
  username?: string;
  venueMode?: VenueMode;
  dietaryType?: RestaurantDietaryType;
  upiId?: string;
  upiPayeeName?: string;
}

interface SuperAdminAddRestaurantOverlayProps {
  open: boolean;
  editingRestaurant: Restaurant | null;
  prefill?: RestaurantOverlayPrefill | null;
  restaurants: Restaurant[];
  onClose: () => void;
  onCreateRestaurant: (input: CreateRestaurantInput) => Promise<Restaurant>;
  onUpdateRestaurant: (restaurantId: string, patch: Partial<Restaurant>) => Promise<Restaurant>;
  onUploadDishImage: (restaurantId: string, file: File) => Promise<string>;
  onAddDish: (restaurantId: string, input: AddDishInput) => Promise<Restaurant>;
  onAddBulkDishes: (
    restaurantId: string,
    items: AddDishInput[]
  ) => Promise<{ restaurant: Restaurant; addedCount: number }>;
  onRestaurantSavedNotice?: (message: string) => void;
  onRestaurantCreated?: (created: Restaurant) => void;
  onOpenRestaurantMenu?: (restaurantId: string) => void;
}

type OverlayStep = 'outlet_details' | 'add_dishes';
type DishEntryMode = 'single_dish' | 'scan_pamphlet' | 'map_dishes';

const DIETARY_OPTIONS: Array<{
  value: RestaurantDietaryType;
  label: string;
  sublabel: string;
}> = [
  { value: 'veg', label: 'Pure Veg', sublabel: '100% Vegetarian kitchen' },
  { value: 'non_veg', label: 'Non-Veg', sublabel: 'Primarily Non-Veg kitchen' },
  { value: 'both', label: 'Both (Veg & Non-Veg)', sublabel: 'Serves Veg & Non-Veg' },
];

export function formatDietaryTypeLabel(type?: RestaurantDietaryType): string {
  if (type === 'veg') return 'Pure Veg';
  if (type === 'non_veg') return 'Non-Veg';
  return 'Veg & Non-Veg';
}

export function SuperAdminAddRestaurantOverlay({
  open,
  editingRestaurant,
  prefill,
  restaurants,
  onClose,
  onCreateRestaurant,
  onUpdateRestaurant,
  onUploadDishImage,
  onAddDish,
  onAddBulkDishes,
  onRestaurantSavedNotice,
  onRestaurantCreated,
  onOpenRestaurantMenu,
}: SuperAdminAddRestaurantOverlayProps) {
  const [step, setStep] = useState<OverlayStep>('outlet_details');
  const [dishEntryMode, setDishEntryMode] = useState<DishEntryMode>('single_dish');

  // Track active outlet (either being edited or just created in Step 1)
  const [activeOutletId, setActiveOutletId] = useState<string | null>(null);
  const [createdFallbackOutlet, setCreatedFallbackOutlet] = useState<Restaurant | null>(null);

  // Step 1: Restaurant profile state
  const [rName, setRName] = useState('');
  const [rSubtitle, setRSubtitle] = useState('');
  const [rAddress, setRAddress] = useState('');
  const [rPhone, setRPhone] = useState('');
  const [rOwnerName, setROwnerName] = useState('');
  const [rOwnerPhone, setROwnerPhone] = useState('');
  const [rHeadOfChef, setRHeadOfChef] = useState('');
  const [rChefName, setRChefName] = useState('');
  const [rChefSpecialty, setRChefSpecialty] = useState('');
  const [rHygieneNote, setRHygieneNote] = useState('');
  const [rRestaurantEmail, setRRestaurantEmail] = useState('');
  const [rAdminEmail, setRAdminEmail] = useState('');
  const [rUsername, setRUsername] = useState('');
  const [rCustomUrl, setRCustomUrl] = useState('');
  const [rMode, setRMode] = useState<VenueMode>('hybrid');
  const [rDietaryType, setRDietaryType] = useState<RestaurantDietaryType>('both');
  const [rPrep, setRPrep] = useState('10');
  const [rUpiId, setRUpiId] = useState('');
  const [rUpiPayeeName, setRUpiPayeeName] = useState('');
  const [rIsActive, setRIsActive] = useState(true);
  const [rBusy, setRBusy] = useState(false);
  const [rError, setRError] = useState<string | null>(null);

  // Step 2: Add Dish to the Menu state
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState('Specials');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCost, setDishCost] = useState('');
  const [dishPrep, setDishPrep] = useState('10');
  const [dishIsVeg, setDishIsVeg] = useState(true);
  const [dishSpice, setDishSpice] = useState<SpiceLevel>('Medium');
  const [dishDesc, setDishDesc] = useState('');
  const [dishImageRef, setDishImageRef] = useState('');
  const [dishImagePreview, setDishImagePreview] = useState('/assets/dishes/special.jpg');
  const [dishGhee, setDishGhee] = useState(false);
  const [dishBusy, setDishBusy] = useState(false);
  const [dishFeedback, setDishFeedback] = useState<string | null>(null);
  const [dishError, setDishError] = useState<string | null>(null);

  // Step 2 (Tab 3): Map Dishes from Existing Restaurants state
  const [mapSourceRestaurantId, setMapSourceRestaurantId] = useState<string>('all');
  const [mapSearch, setMapSearch] = useState('');
  const [mapCategory, setMapCategory] = useState<string>('all');
  const [mapDietFilter, setMapDietFilter] = useState<'all' | 'veg' | 'non_veg'>('all');
  const [selectedMapKeys, setSelectedMapKeys] = useState<string[]>([]);
  const [mapBusy, setMapBusy] = useState(false);

  // Sync live outlet data from Firestore restaurants array
  const activeOutlet = useMemo(() => {
    const id = activeOutletId ?? editingRestaurant?.id ?? null;
    if (!id) return createdFallbackOutlet;
    return restaurants.find((r) => r.id === id) ?? editingRestaurant ?? createdFallbackOutlet;
  }, [activeOutletId, editingRestaurant, restaurants, createdFallbackOutlet]);

  // Reset / hydrate form whenever overlay opens or target changes
  useEffect(() => {
    if (!open) return;

    setStep('outlet_details');
    setDishEntryMode('single_dish');
    setRError(null);
    setDishError(null);
    setDishFeedback(null);

    if (editingRestaurant) {
      setActiveOutletId(editingRestaurant.id);
      setCreatedFallbackOutlet(editingRestaurant);
      setRName(editingRestaurant.name);
      setRSubtitle(editingRestaurant.subtitle);
      setRAddress(editingRestaurant.address);
      setRPhone(editingRestaurant.phoneNumbers[0] ?? '');
      setROwnerName(editingRestaurant.ownerName);
      setROwnerPhone(editingRestaurant.ownerPhone);
      setRHeadOfChef(editingRestaurant.headOfChefName ?? '');
      setRChefName(editingRestaurant.chefName);
      setRChefSpecialty(editingRestaurant.chefSpecialty);
      setRHygieneNote(editingRestaurant.kitchenHygieneNote);
      setRRestaurantEmail(editingRestaurant.restaurantEmail ?? '');
      setRAdminEmail(editingRestaurant.adminEmail ?? '');
      setRUsername(editingRestaurant.username ?? '');
      setRCustomUrl(
        sanitizeHttpUrl(editingRestaurant.customUrl) ||
          getRestaurantPublicUrl(undefined, editingRestaurant.id, editingRestaurant.username)
      );
      setRMode(editingRestaurant.venueMode);
      const nextDiet = editingRestaurant.dietaryType ?? 'both';
      setRDietaryType(nextDiet);
      setDishIsVeg(nextDiet !== 'non_veg');
      setRPrep(String(editingRestaurant.estimatedPrepMinutes));
      setRUpiId(editingRestaurant.upiId ?? '');
      setRUpiPayeeName(editingRestaurant.upiPayeeName ?? '');
      setRIsActive(editingRestaurant.isActive !== false);
    } else {
      setActiveOutletId(null);
      setCreatedFallbackOutlet(null);
      setRName(prefill?.name ?? '');
      setRSubtitle('');
      setRAddress(prefill?.address ?? '');
      setRPhone(prefill?.phone ?? '');
      setROwnerName(prefill?.ownerName ?? '');
      setROwnerPhone(prefill?.ownerPhone ?? prefill?.phone ?? '');
      setRHeadOfChef('');
      setRChefName('');
      setRChefSpecialty('');
      setRHygieneNote('');
      setRRestaurantEmail(prefill?.restaurantEmail ?? '');
      setRAdminEmail(prefill?.adminEmail ?? '');
      setRUsername(prefill?.username ?? '');
      setRCustomUrl('');
      setRMode(prefill?.venueMode ?? 'hybrid');
      const nextDiet = prefill?.dietaryType ?? 'both';
      setRDietaryType(nextDiet);
      setDishIsVeg(nextDiet !== 'non_veg');
      setRPrep('10');
      setRUpiId(prefill?.upiId ?? '');
      setRUpiPayeeName(prefill?.upiPayeeName ?? '');
      setRIsActive(true);
    }

    setDishName('');
    setDishCategory('Specials');
    setDishPrice('');
    setDishCost('');
    setDishPrep('10');
    setDishSpice('Medium');
    setDishDesc('');
    setDishImageRef('');
    setDishImagePreview('/assets/dishes/special.jpg');
    setDishGhee(false);
    setMapSourceRestaurantId('all');
    setMapSearch('');
    setMapCategory('all');
    setMapDietFilter('all');
    setSelectedMapKeys([]);
  }, [open, editingRestaurant, prefill]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !rBusy && !dishBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, rBusy, dishBusy, onClose]);

  const isEditingMode = Boolean(editingRestaurant || activeOutletId);
  const previewCleanUsername = sanitizeUsername(rUsername);
  const previewStorefrontUrl = getRestaurantPublicUrl(
    rCustomUrl.trim() || LIVE_APP_URL,
    activeOutletId || editingRestaurant?.id || 'new-outlet',
    previewCleanUsername || undefined
  );
  const previewLoginUrl = getRestaurantLoginUrl(
    rCustomUrl.trim() || LIVE_APP_URL,
    activeOutletId || editingRestaurant?.id || 'new-outlet',
    previewCleanUsername || undefined
  );

  const handleSaveOutletStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rName.trim()) return;

    const upiErr = getUpiIdError(rUpiId);
    if (upiErr) {
      setRError(upiErr);
      return;
    }

    setRBusy(true);
    setRError(null);
    try {
      const cleanedUsername = rUsername.trim();
      const cleanedUpiId = normalizeUpiId(rUpiId);
      const cleanedUpiPayee = rUpiPayeeName.trim();
      const targetId = activeOutletId ?? editingRestaurant?.id ?? null;
      const computedCustomUrl = cleanedUsername
        ? getRestaurantPublicUrl(
            rCustomUrl.trim() || LIVE_APP_URL,
            targetId || 'outlet',
            sanitizeUsername(cleanedUsername) || undefined
          )
        : rCustomUrl.trim();

      if (targetId) {
        const updated = await onUpdateRestaurant(targetId, {
          name: rName.trim(),
          subtitle: rSubtitle.trim() || 'Freshly prepared Indian kitchen · Live QR Ordering',
          venueMode: rMode,
          dietaryType: rDietaryType,
          estimatedPrepMinutes: Math.max(2, Math.round(Number(rPrep) || 10)),
          address: rAddress.trim() || 'New Delhi, India',
          phoneNumbers: rPhone.trim() ? [rPhone.trim()] : [],
          ownerName: rOwnerName.trim() || 'Outlet Owner',
          ownerPhone: rOwnerPhone.trim() || rPhone.trim() || '—',
          headOfChefName: rHeadOfChef.trim() || undefined,
          chefName: rChefName.trim() || 'Head Kitchen Chef',
          chefSpecialty: rChefSpecialty.trim() || 'Fresh Indian Tawa Kitchen',
          kitchenHygieneNote:
            rHygieneNote.trim() || 'Open Hygienic Kitchen · Prepared Fresh on Order',
          restaurantEmail: rRestaurantEmail.trim(),
          adminEmail: rAdminEmail.trim(),
          username: cleanedUsername,
          customUrl: computedCustomUrl,
          upiId: cleanedUpiId,
          upiPayeeName: cleanedUpiPayee,
          isActive: rIsActive,
        });
        setCreatedFallbackOutlet(updated);
        onRestaurantSavedNotice?.(
          `Saved changes for "${updated.name}" (${formatDietaryTypeLabel(updated.dietaryType)} · profile & URLs synced).`
        );
        if (editingRestaurant) {
          onClose();
        } else {
          setStep('add_dishes');
        }
      } else {
        const created = await onCreateRestaurant({
          name: rName.trim(),
          subtitle: rSubtitle.trim() || undefined,
          address: rAddress.trim() || undefined,
          phone: rPhone.trim() || undefined,
          ownerName: rOwnerName.trim() || undefined,
          ownerPhone: rOwnerPhone.trim() || rPhone.trim() || undefined,
          headOfChefName: rHeadOfChef.trim() || undefined,
          chefName: rChefName.trim() || undefined,
          chefSpecialty: rChefSpecialty.trim() || undefined,
          kitchenHygieneNote: rHygieneNote.trim() || undefined,
          restaurantEmail: rRestaurantEmail.trim() || undefined,
          adminEmail: rAdminEmail.trim() || undefined,
          username: cleanedUsername || undefined,
          customUrl: computedCustomUrl || undefined,
          upiId: cleanedUpiId || undefined,
          upiPayeeName: cleanedUpiPayee || undefined,
          venueMode: rMode,
          dietaryType: rDietaryType,
          estimatedPrepMinutes: Math.max(2, Math.round(Number(rPrep) || 10)),
        });

        setActiveOutletId(created.id);
        setCreatedFallbackOutlet(created);
        setDishIsVeg(rDietaryType !== 'non_veg');
        setDishFeedback(
          `"${created.name}" is created! Now complete Step 2 by adding dishes to its live menu.`
        );
        onRestaurantCreated?.(created);
        onRestaurantSavedNotice?.(
          `Onboarded "${created.name}" (${formatDietaryTypeLabel(created.dietaryType)}) — ready for menu dishes.`
        );
        setStep('add_dishes');
      }
    } catch (err) {
      setRError(err instanceof Error ? err.message : 'Could not save restaurant.');
    } finally {
      setRBusy(false);
    }
  };

  const handleUploadNewDishPhoto = async (file: File) => {
    if (!activeOutlet) throw new Error('Create the restaurant in Step 1 first.');
    const mediaRef = await onUploadDishImage(activeOutlet.id, file);
    const localPreview = URL.createObjectURL(file);
    setDishImageRef(mediaRef);
    setDishImagePreview(localPreview);
    return { imageRef: mediaRef, previewDataUrl: localPreview };
  };

  const handleAddSingleDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOutlet) return;
    const price = Number(dishPrice);
    if (!dishName.trim() || !Number.isFinite(price) || price <= 0) {
      setDishError('Please enter a valid dish name and selling price.');
      return;
    }

    setDishBusy(true);
    setDishError(null);
    setDishFeedback(null);
    try {
      const updated = await onAddDish(activeOutlet.id, {
        name: dishName.trim(),
        category: dishCategory.trim() || 'Specials',
        description: dishDesc.trim() || 'Freshly prepared signature dish',
        price,
        costPrice: Math.max(0, Number(dishCost) || Math.round(price * 0.42)),
        prepMinutes: Math.max(1, Math.min(60, Math.round(Number(dishPrep) || 10))),
        spiceLevel: dishSpice,
        isVeg: dishIsVeg,
        image: dishImageRef || '/assets/dishes/special.jpg',
        includeDesiGheeOption: dishGhee,
      });
      setCreatedFallbackOutlet(updated);
      setDishFeedback(
        `Added "${dishName.trim()}" (${formatMoney(price, updated.currencySymbol)}) to ${updated.name}. Total live dishes: ${updated.menu.length}.`
      );
      setDishName('');
      setDishPrice('');
      setDishCost('');
      setDishDesc('');
      setDishImageRef('');
      setDishImagePreview('/assets/dishes/special.jpg');
      setDishGhee(false);
    } catch (err) {
      setDishError(err instanceof Error ? err.message : 'Could not add dish.');
    } finally {
      setDishBusy(false);
    }
  };

  const existingCategories = useMemo(
    () =>
      activeOutlet
        ? Array.from(new Set(activeOutlet.menu.map((m) => m.category).filter(Boolean)))
        : [],
    [activeOutlet]
  );

  // Source restaurants & catalog for Tab 3: Map Dishes to Restaurant
  const sourceRestaurants = useMemo(
    () => restaurants.filter((r) => r.id !== activeOutlet?.id && (r.menu?.length ?? 0) > 0),
    [restaurants, activeOutlet?.id]
  );

  const existingDishNamesSet = useMemo(
    () => new Set((activeOutlet?.menu ?? []).map((m) => m.name.trim().toLowerCase())),
    [activeOutlet?.menu]
  );

  const isTargetPureVeg = activeOutlet?.dietaryType === 'veg';

  const allMappableDishes = useMemo(() => {
    const entries: Array<{
      key: string;
      sourceRestaurantId: string;
      sourceRestaurantName: string;
      item: MenuItem;
    }> = [];
    for (const r of sourceRestaurants) {
      for (const item of r.menu) {
        if (isTargetPureVeg && !item.isVeg) continue;
        entries.push({
          key: `${r.id}::${item.id}`,
          sourceRestaurantId: r.id,
          sourceRestaurantName: r.name,
          item,
        });
      }
    }
    return entries;
  }, [sourceRestaurants, isTargetPureVeg]);

  const mappableCategories = useMemo(
    () => Array.from(new Set(allMappableDishes.map((d) => d.item.category).filter(Boolean))).sort(),
    [allMappableDishes]
  );

  const filteredMappableDishes = useMemo(() => {
    const q = mapSearch.trim().toLowerCase();
    return allMappableDishes.filter((entry) => {
      if (mapSourceRestaurantId !== 'all' && entry.sourceRestaurantId !== mapSourceRestaurantId) {
        return false;
      }
      if (mapCategory !== 'all' && entry.item.category !== mapCategory) {
        return false;
      }
      if (!isTargetPureVeg) {
        if (mapDietFilter === 'veg' && !entry.item.isVeg) return false;
        if (mapDietFilter === 'non_veg' && entry.item.isVeg) return false;
      }
      if (!q) return true;
      return (
        entry.item.name.toLowerCase().includes(q) ||
        entry.item.category.toLowerCase().includes(q) ||
        entry.item.description.toLowerCase().includes(q) ||
        entry.sourceRestaurantName.toLowerCase().includes(q)
      );
    });
  }, [
    allMappableDishes,
    mapSourceRestaurantId,
    mapCategory,
    mapDietFilter,
    isTargetPureVeg,
    mapSearch,
  ]);

  const toggleMapSelection = (key: string) => {
    setSelectedMapKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSelectAllVisibleNew = () => {
    const newKeys = filteredMappableDishes
      .filter((entry) => !existingDishNamesSet.has(entry.item.name.trim().toLowerCase()))
      .map((entry) => entry.key);
    setSelectedMapKeys((prev) => Array.from(new Set([...prev, ...newKeys])));
  };

  const handleMapSelectedDishes = async () => {
    if (!activeOutlet || selectedMapKeys.length === 0) return;
    const keySet = new Set(selectedMapKeys);
    const chosen = allMappableDishes.filter((entry) => keySet.has(entry.key));
    if (chosen.length === 0) return;

    const payload: AddDishInput[] = chosen.map(({ item }) => ({
      name: item.name,
      category: item.category || 'Specials',
      description: item.description || 'Freshly prepared signature dish',
      price: item.price,
      costPrice: item.costPrice,
      prepMinutes: item.prepMinutes,
      spiceLevel: item.spiceLevel,
      plateSizes: item.plateSizes,
      isVeg: isTargetPureVeg ? true : item.isVeg,
      image: item.image || '/assets/dishes/special.jpg',
      includeDesiGheeOption: Boolean(
        item.modifiers?.some((g) =>
          g.options.some((o) => o.label.toLowerCase().includes('ghee'))
        )
      ),
    }));

    setMapBusy(true);
    setDishError(null);
    setDishFeedback(null);
    try {
      const res = await onAddBulkDishes(activeOutlet.id, payload);
      setCreatedFallbackOutlet(res.restaurant);
      setSelectedMapKeys([]);
      setDishFeedback(
        `Mapped ${res.addedCount} ${res.addedCount === 1 ? 'dish' : 'dishes'} onto ${res.restaurant.name}. Total live dishes: ${res.restaurant.menu.length}.`
      );
    } catch (err) {
      setDishError(err instanceof Error ? err.message : 'Could not map selected dishes.');
    } finally {
      setMapBusy(false);
    }
  };

  const outletMenuCount = activeOutlet?.menu.length ?? 0;
  const menuGoalProgress = Math.min(100, Math.round((outletMenuCount / 5) * 100));

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            editingRestaurant ? `Edit Restaurant ${editingRestaurant.name}` : 'Onboard New Restaurant'
          }
          className="fixed inset-0 z-50 flex justify-start"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => {
              if (!rBusy && !dishBusy) onClose();
            }}
            className="fixed inset-0 bg-[#141413]/45 backdrop-blur-[2px]"
          />

          {/* 80% Left-to-Right Slide-Over Sheet */}
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className="relative z-10 w-[95vw] sm:w-[80vw] max-w-[1280px] h-[100dvh] bg-[#FAF9F7] border-r border-[#E5E5E0] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Sticky Header & 2-Step Onboarding Stepper */}
            <header className="shrink-0 bg-white border-b border-[#E5E5E0] px-5 sm:px-7 py-4 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#166534]">
                    {editingRestaurant ? 'Super Admin Outlet Editor' : 'Super Admin Onboarding Flow'}
                  </p>
                  <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-semibold text-[#141413] truncate">
                    {step === 'add_dishes' && activeOutlet
                      ? `Add Dish to the Menu · ${activeOutlet.name}`
                      : editingRestaurant
                        ? `Edit Restaurant · ${editingRestaurant.name}`
                        : 'Onboard New Restaurant'}
                  </h2>
                  <p className="text-xs text-[#6B6B65] mt-0.5">
                    {step === 'outlet_details'
                      ? 'Configure restaurant profile, dietary type, admin login email, and kasaqr.in storefront URL.'
                      : 'Complete onboarding Step 2 by adding menu dishes individually or scanning a printed menu card.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={rBusy || dishBusy}
                  onClick={onClose}
                  aria-label="Close onboarding overlay"
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-[#575752] hover:text-[#141413] inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 2-Step Progress Stepper */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep('outlet_details')}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    step === 'outlet_details'
                      ? 'bg-[#166534]/8 border-[#166534] text-[#141413]'
                      : 'bg-[#FAF9F7] border-[#E5E5E0] text-[#575752] hover:bg-white'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-mono font-semibold inline-flex items-center justify-center shrink-0 ${
                      activeOutletId
                        ? 'bg-[#166534] text-white'
                        : step === 'outlet_details'
                          ? 'bg-[#141413] text-white'
                          : 'bg-[#E5E5E0] text-[#575752]'
                    }`}
                  >
                    {activeOutletId ? <Check className="w-3.5 h-3.5" /> : '1'}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      Step 1 · Onboard New Restaurant
                    </p>
                    <p className="text-[11px] text-[#6B6B65] truncate">
                      {activeOutletId ? 'Outlet profile saved' : 'Profile, Veg/Non-Veg & URL'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!activeOutlet}
                  onClick={() => {
                    if (activeOutlet) setStep('add_dishes');
                  }}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                    step === 'add_dishes'
                      ? 'bg-[#166534]/8 border-[#166534] text-[#141413] cursor-pointer'
                      : activeOutlet
                        ? 'bg-[#FAF9F7] border-[#E5E5E0] text-[#575752] hover:bg-white cursor-pointer'
                        : 'bg-[#FAF9F7] border-[#ECECE7] text-[#9E9E96] opacity-70 cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-mono font-semibold inline-flex items-center justify-center shrink-0 ${
                      outletMenuCount >= 5
                        ? 'bg-[#166534] text-white'
                        : step === 'add_dishes'
                          ? 'bg-[#141413] text-white'
                          : 'bg-[#E5E5E0] text-[#575752]'
                    }`}
                  >
                    {outletMenuCount >= 5 ? <Check className="w-3.5 h-3.5" /> : '2'}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      Step 2 · Add Dish to the Menu
                    </p>
                    <p className="text-[11px] text-[#6B6B65] truncate">
                      {activeOutlet
                        ? `${outletMenuCount} ${outletMenuCount === 1 ? 'dish' : 'dishes'} live on menu`
                        : 'Unlocks after creating outlet'}
                    </p>
                  </div>
                </button>
              </div>
            </header>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6">
              {step === 'outlet_details' ? (
                <form id="overlay-outlet-form" onSubmit={handleSaveOutletStep} className="space-y-5">
                  {rError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]"
                    >
                      {rError}
                    </div>
                  )}

                  {/* Section 1: Primary Access, Username URL & Emails */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E5E5E0] space-y-3.5">
                    <p className="text-xs font-semibold text-[#141413] flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#166534]" />
                      Username URL, Emails &amp; Restaurant Portal Link
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Restaurant Username (URL Handle)
                        </label>
                        <div className="relative">
                          <AtSign className="w-3.5 h-3.5 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={rUsername}
                            onChange={(e) =>
                              setRUsername(
                                e.target.value
                                  .toLowerCase()
                                  .replace(/[^a-z0-9_-]/g, '')
                                  .slice(0, 40)
                              )
                            }
                            placeholder="e.g. swad41nangloi"
                            className="w-full min-h-[42px] pl-8 pr-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs text-[#141413]"
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-[#6B6B65]">
                          Menu{' '}
                          <span className="font-mono">
                            /{previewCleanUsername || 'username'}/menu
                          </span>{' '}
                          · Admin login{' '}
                          <span className="font-mono text-[#166534]">
                            /{previewCleanUsername || 'username'}/login
                          </span>
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Base Domain / Storefront URL
                        </label>
                        <input
                          type="text"
                          value={rCustomUrl}
                          onChange={(e) => setRCustomUrl(e.target.value)}
                          placeholder="https://kasaqr.in"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs text-[#141413]"
                        />
                        <p className="mt-1 text-[11px] text-[#166534] font-mono break-all">
                          Menu: {previewStorefrontUrl}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#575752] font-mono break-all">
                          Login: {previewLoginUrl}
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Restaurant Contact Email
                        </label>
                        <input
                          type="email"
                          value={rRestaurantEmail}
                          onChange={(e) => setRRestaurantEmail(e.target.value)}
                          placeholder="contact@restaurant.com"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Primary Restaurant Admin Email
                        </label>
                        <input
                          type="email"
                          value={rAdminEmail}
                          onChange={(e) => setRAdminEmail(e.target.value)}
                          placeholder="owner@restaurant.com"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413]"
                        />
                        <p className="mt-1 text-[11px] text-[#6B6B65]">
                          Auto-grants Restro Admin dashboard access for this email.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Outlet Identity & Dietary Preference */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E5E5E0] space-y-4">
                    <p className="text-xs font-semibold text-[#141413] flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#166534]" />
                      Outlet Identity, Dietary Type &amp; Service Layout
                    </p>

                    {/* Veg / Non-Veg / Both Selector */}
                    <div>
                      <label className="block text-xs font-medium text-[#575752] mb-1.5">
                        Kitchen Dietary Type *
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {DIETARY_OPTIONS.map((opt) => {
                          const selected = rDietaryType === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setRDietaryType(opt.value)}
                              className={`px-3.5 py-3 rounded-xl border text-left transition-colors flex items-start gap-2.5 cursor-pointer ${
                                selected
                                  ? 'bg-[#166534]/8 border-[#166534] text-[#141413]'
                                  : 'bg-[#FAF9F7] border-[#E5E5E0] text-[#575752] hover:border-[#C9C9C2]'
                              }`}
                            >
                              <span className="mt-0.5 inline-flex items-center gap-1 shrink-0">
                                {opt.value === 'veg' && <DietIcon isVeg={true} />}
                                {opt.value === 'non_veg' && <DietIcon isVeg={false} />}
                                {opt.value === 'both' && (
                                  <>
                                    <DietIcon isVeg={true} />
                                    <DietIcon isVeg={false} />
                                  </>
                                )}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold text-[#141413]">
                                  {opt.label}
                                </span>
                                <span className="block text-[11px] text-[#6B6B65]">
                                  {opt.sublabel}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Restaurant Name *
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
                          <option value="street_counter">
                            Street Counter Only (No Seating Queue)
                          </option>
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
                            Outlet Phone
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
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Owner Phone
                        </label>
                        <input
                          type="tel"
                          value={rOwnerPhone}
                          onChange={(e) => setROwnerPhone(e.target.value)}
                          placeholder="+91 98110 XXXXX"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Head of Chef
                        </label>
                        <input
                          type="text"
                          value={rHeadOfChef}
                          onChange={(e) => setRHeadOfChef(e.target.value)}
                          placeholder="e.g. Master Chef Harish"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Head Chef on Duty
                        </label>
                        <input
                          type="text"
                          value={rChefName}
                          onChange={(e) => setRChefName(e.target.value)}
                          placeholder="e.g. Chef Arvind Kumar"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Chef Specialty
                        </label>
                        <input
                          type="text"
                          value={rChefSpecialty}
                          onChange={(e) => setRChefSpecialty(e.target.value)}
                          placeholder="e.g. Desi Ghee Tawa & Rolls"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Kitchen Standard Note
                        </label>
                        <input
                          type="text"
                          value={rHygieneNote}
                          onChange={(e) => setRHygieneNote(e.target.value)}
                          placeholder="e.g. Open Hygienic Live Kitchen"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                        />
                      </div>
                    </div>

                    {isEditingMode && (
                      <label className="flex items-center gap-2.5 pt-1 text-xs font-medium text-[#141413] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rIsActive}
                          onChange={(e) => setRIsActive(e.target.checked)}
                          className="w-4 h-4 accent-[#166534]"
                        />
                        Restaurant is active &amp; visible to public QR customers
                      </label>
                    )}
                  </div>

                  {/* Section 3: Direct UPI ID Payment Collection (0% Fee) */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#166534]/30 space-y-3.5">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <p className="text-xs font-semibold text-[#141413] flex items-center gap-1.5">
                          <QrCode className="w-3.5 h-3.5 text-[#166534]" />
                          Direct UPI Payment Collection (0% Transaction Fee)
                        </p>
                        <p className="text-[11px] text-[#6B6B65] mt-0.5">
                          Optional — if configured, guests see a live exact-amount UPI QR code at
                          checkout and money settles directly into the owner&apos;s bank account.
                        </p>
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534]">
                        Instant QR
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          Restaurant UPI ID (VPA)
                        </label>
                        <input
                          type="text"
                          value={rUpiId}
                          onChange={(e) => setRUpiId(e.target.value)}
                          placeholder="e.g. cafeowner@okicici or 9811012345@ybl"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-[#6B6B65]">
                          Accepts GPay, PhonePe, Paytm, BHIM, or any bank VPA.
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#575752] mb-1">
                          UPI Payee Display Name
                        </label>
                        <input
                          type="text"
                          value={rUpiPayeeName}
                          onChange={(e) => setRUpiPayeeName(e.target.value)}
                          placeholder={rName.trim() || 'e.g. Sharma Ji Chai & Paratha'}
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-[#6B6B65]">
                          Shown to guests inside their UPI app (defaults to Restaurant Name).
                        </p>
                      </div>
                    </div>
                  </div>
                </form>
              ) : activeOutlet ? (
                <div className="space-y-5">
                  {/* Outlet Onboarding Progress Summary */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#166534]/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#166534]">
                          <CheckCircle2 className="w-4 h-4" />
                          {activeOutlet.name}
                        </span>
                        <span className="text-[11px] font-medium text-[#575752] px-2 py-0.5 rounded-md bg-[#FAF9F7] border border-[#E5E5E0]">
                          {formatDietaryTypeLabel(activeOutlet.dietaryType)}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-[#575752] break-all">
                        {getRestaurantPublicUrl(
                          activeOutlet.customUrl,
                          activeOutlet.id,
                          activeOutlet.username
                        )}
                      </p>
                    </div>

                    <div className="w-full md:w-64 shrink-0 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#575752]">Menu Onboarding Target</span>
                        <span className="font-mono tabular-nums font-semibold text-[#166534]">
                          {outletMenuCount} / 5 dishes
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#ECECE7] overflow-hidden">
                        <div
                          className="h-full bg-[#166534] transition-all duration-300"
                          style={{ width: `${menuGoalProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {dishFeedback && (
                    <div className="p-3.5 rounded-xl bg-[#166534]/10 border border-[#166534]/25 text-xs font-medium text-[#14532D]">
                      {dishFeedback}
                    </div>
                  )}
                  {dishError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]"
                    >
                      {dishError}
                    </div>
                  )}

                  {/* Mode Switcher: Manual vs Scan Printed Menu Card vs Map Dishes to Restaurant */}
                  <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#ECECE7] w-full sm:w-fit">
                    <button
                      type="button"
                      onClick={() => setDishEntryMode('single_dish')}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        dishEntryMode === 'single_dish'
                          ? 'bg-white text-[#141413] shadow-xs'
                          : 'text-[#575752] hover:text-[#141413]'
                      }`}
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5" />
                      Add Dish Manually
                    </button>
                    <button
                      type="button"
                      onClick={() => setDishEntryMode('scan_pamphlet')}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        dishEntryMode === 'scan_pamphlet'
                          ? 'bg-white text-[#141413] shadow-xs'
                          : 'text-[#575752] hover:text-[#141413]'
                      }`}
                    >
                      <ScanLine className="w-3.5 h-3.5" />
                      Scan Printed Menu Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setDishEntryMode('map_dishes')}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        dishEntryMode === 'map_dishes'
                          ? 'bg-white text-[#141413] shadow-xs'
                          : 'text-[#575752] hover:text-[#141413]'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Map Dishes to Restaurant
                    </button>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                    {/* Left Column: Add Dish Form, Scanner, or Map Dishes Catalog */}
                    <div className="xl:col-span-7">
                      {dishEntryMode === 'single_dish' ? (
                        <form
                          onSubmit={handleAddSingleDish}
                          className="bg-white rounded-2xl border border-[#E5E5E0] p-5 space-y-4"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block text-xs font-medium text-[#575752] mb-1">
                                Dish Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={dishName}
                                onChange={(e) => setDishName(e.target.value)}
                                placeholder="e.g. Paneer Tikka Roll"
                                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                              />
                            </div>
                            <CategorySelectField
                              value={dishCategory}
                              onChange={setDishCategory}
                              existingCategories={existingCategories}
                              tone="light"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-[#575752] mb-1">
                                Selling Price ({activeOutlet.currencySymbol}) *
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
                                Food Cost ({activeOutlet.currencySymbol})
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
                              <label className="block text-xs font-medium text-[#575752] mb-1">
                                Cook Time (min)
                              </label>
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
                                Dish Type (Veg / Non-Veg)
                              </label>
                              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F2F2EE]">
                                <button
                                  type="button"
                                  onClick={() => setDishIsVeg(true)}
                                  className={`min-h-[34px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                                    dishIsVeg
                                      ? 'bg-white text-[#15803D] shadow-xs'
                                      : 'text-[#575752]'
                                  }`}
                                >
                                  <DietIcon isVeg={true} />
                                  Veg
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDishIsVeg(false)}
                                  className={`min-h-[34px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                                    !dishIsVeg
                                      ? 'bg-white text-[#B91C1C] shadow-xs'
                                      : 'text-[#575752]'
                                  }`}
                                >
                                  <DietIcon isVeg={false} />
                                  Non-Veg
                                </button>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#575752] mb-1">
                                Spice Level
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
                            <label className="block text-xs font-medium text-[#575752] mb-1">
                              Short Description
                            </label>
                            <input
                              type="text"
                              value={dishDesc}
                              onChange={(e) => setDishDesc(e.target.value)}
                              placeholder="e.g. Charcoal-grilled cottage cheese wrapped in flaky paratha"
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
                            className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            {dishBusy ? 'Adding Dish...' : 'Add Dish to Menu'}
                          </button>
                        </form>
                      ) : dishEntryMode === 'scan_pamphlet' ? (
                        <MenuPamphletScanner
                          restaurantName={activeOutlet.name}
                          existingCategories={existingCategories}
                          onImportDishes={async (items) => {
                            const res = await onAddBulkDishes(activeOutlet.id, items);
                            setCreatedFallbackOutlet(res.restaurant);
                            setDishFeedback(
                              `Imported ${res.addedCount} dishes into ${res.restaurant.name}. Total live dishes: ${res.restaurant.menu.length}.`
                            );
                            return res;
                          }}
                          tone="light"
                        />
                      ) : (
                        <div className="bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden flex flex-col">
                          <div className="p-4 sm:p-5 border-b border-[#ECECE7] space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <h3 className="text-sm font-semibold text-[#141413]">
                                  Map Existing Dishes to {activeOutlet.name}
                                </h3>
                                <p className="text-xs text-[#6B6B65]">
                                  Pick ready-made dishes from other KasaQR outlets to copy onto this
                                  menu in one click.
                                </p>
                              </div>
                              {isTargetPureVeg && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] font-semibold text-[#15803D]">
                                  <DietIcon isVeg={true} />
                                  Pure Veg Only
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="search"
                                  value={mapSearch}
                                  onChange={(e) => setMapSearch(e.target.value)}
                                  placeholder="Search dish, category, outlet..."
                                  className="w-full min-h-[38px] pl-8 pr-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                                />
                              </div>
                              <select
                                value={mapSourceRestaurantId}
                                onChange={(e) => setMapSourceRestaurantId(e.target.value)}
                                className="w-full min-h-[38px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-medium text-[#141413]"
                              >
                                <option value="all">
                                  All Source Outlets ({sourceRestaurants.length})
                                </option>
                                {sourceRestaurants.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.name} ({r.menu.length} dishes)
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={mapCategory}
                                  onChange={(e) => setMapCategory(e.target.value)}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white text-xs text-[#141413]"
                                >
                                  <option value="all">All Categories</option>
                                  {mappableCategories.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                </select>

                                {!isTargetPureVeg && (
                                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F2F2EE]">
                                    {(['all', 'veg', 'non_veg'] as const).map((mode) => (
                                      <button
                                        key={mode}
                                        type="button"
                                        onClick={() => setMapDietFilter(mode)}
                                        className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                                          mapDietFilter === mode
                                            ? 'bg-white text-[#141413] shadow-xs'
                                            : 'text-[#575752]'
                                        }`}
                                      >
                                        {mode === 'all'
                                          ? 'All'
                                          : mode === 'veg'
                                            ? 'Veg'
                                            : 'Non-Veg'}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-2 text-[11px]">
                                <button
                                  type="button"
                                  onClick={handleSelectAllVisibleNew}
                                  className="font-semibold text-[#166534] hover:underline cursor-pointer"
                                >
                                  Select All New
                                </button>
                                {selectedMapKeys.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedMapKeys([])}
                                    className="font-semibold text-[#6B6B65] hover:text-[#141413] cursor-pointer"
                                  >
                                    Clear ({selectedMapKeys.length})
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {filteredMappableDishes.length === 0 ? (
                            <div className="p-6 text-center space-y-1.5">
                              <Layers className="w-6 h-6 text-[#A3A39B] mx-auto" />
                              <p className="text-xs font-semibold text-[#141413]">
                                No matching dishes found
                              </p>
                              <p className="text-[11px] text-[#6B6B65]">
                                Try clearing your search filter or add a dish manually first.
                              </p>
                            </div>
                          ) : (
                            <ul className="divide-y divide-[#ECECE7] max-h-[380px] overflow-y-auto">
                              {filteredMappableDishes.map((entry) => {
                                const checked = selectedMapKeys.includes(entry.key);
                                const alreadyOnMenu = existingDishNamesSet.has(
                                  entry.item.name.trim().toLowerCase()
                                );
                                return (
                                  <li key={entry.key}>
                                    <label
                                      className={`px-4 py-3 flex items-center gap-3 cursor-pointer transition-colors ${
                                        checked
                                          ? 'bg-[#F0FDF4]'
                                          : 'hover:bg-[#FAF9F7]'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleMapSelection(entry.key)}
                                        className="w-4 h-4 accent-[#166534] shrink-0 cursor-pointer"
                                      />
                                      <DietIcon isVeg={entry.item.isVeg} />
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <p className="text-xs font-semibold text-[#141413] truncate">
                                            {entry.item.name}
                                          </p>
                                          {alreadyOnMenu && (
                                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#ECECE7] text-[#575752]">
                                              Already on menu
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[11px] text-[#6B6B65] truncate">
                                          {entry.item.category} · From {entry.sourceRestaurantName} ·{' '}
                                          {entry.item.prepMinutes}m
                                        </p>
                                      </div>
                                      <span className="font-mono tabular-nums text-xs font-semibold text-[#141413] shrink-0">
                                        {formatMoney(entry.item.price, activeOutlet.currencySymbol)}
                                      </span>
                                    </label>
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          <div className="p-4 border-t border-[#ECECE7] bg-[#FAF9F7] flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs text-[#575752]">
                              <strong className="font-mono text-[#141413]">
                                {selectedMapKeys.length}
                              </strong>{' '}
                              {selectedMapKeys.length === 1 ? 'dish' : 'dishes'} selected from{' '}
                              {filteredMappableDishes.length} shown
                            </p>
                            <button
                              type="button"
                              disabled={mapBusy || selectedMapKeys.length === 0}
                              onClick={() => void handleMapSelectedDishes()}
                              className="min-h-[40px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              {mapBusy
                                ? 'Mapping Dishes...'
                                : `Map ${selectedMapKeys.length || ''} Selected ${
                                    selectedMapKeys.length === 1 ? 'Dish' : 'Dishes'
                                  }`}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Column: Live Added Dishes List */}
                    <div className="xl:col-span-5 bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden">
                      <div className="px-4 py-3.5 border-b border-[#ECECE7] flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-[#141413]">
                          Live Menu on {activeOutlet.name}
                        </h3>
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-[#166534]">
                          {activeOutlet.menu.length} items
                        </span>
                      </div>

                      {activeOutlet.menu.length === 0 ? (
                        <div className="p-6 text-center space-y-1.5">
                          <UtensilsCrossed className="w-6 h-6 text-[#A3A39B] mx-auto" />
                          <p className="text-xs font-semibold text-[#141413]">No dishes added yet</p>
                          <p className="text-[11px] text-[#6B6B65]">
                            Add at least 5 dishes here (or scan the printed menu card) so the menu
                            milestone checks off automatically.
                          </p>
                        </div>
                      ) : (
                        <ul className="divide-y divide-[#ECECE7] max-h-[460px] overflow-y-auto">
                          {activeOutlet.menu.map((item) => (
                            <li
                              key={item.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <DietIcon isVeg={item.isVeg} />
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#141413] truncate">
                                    {item.name}
                                  </p>
                                  <p className="text-[11px] text-[#6B6B65] truncate">
                                    {item.category} · {item.prepMinutes}m
                                  </p>
                                </div>
                              </div>
                              <span className="font-mono tabular-nums font-semibold text-[#141413] shrink-0">
                                {formatMoney(item.price, activeOutlet.currencySymbol)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Sticky Footer */}
            <footer className="shrink-0 bg-white border-t border-[#E5E5E0] px-5 sm:px-7 py-3.5 flex flex-wrap items-center justify-between gap-3">
              {step === 'outlet_details' ? (
                <>
                  <button
                    type="button"
                    disabled={rBusy}
                    onClick={onClose}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-xs font-semibold text-[#575752] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeOutlet && (
                      <button
                        type="button"
                        onClick={() => setStep('add_dishes')}
                        className="min-h-[42px] px-4 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UtensilsCrossed className="w-3.5 h-3.5 text-[#166534]" />
                        Step 2: Add Dishes ({outletMenuCount})
                      </button>
                    )}
                    <button
                      type="submit"
                      form="overlay-outlet-form"
                      disabled={rBusy}
                      className="min-h-[42px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {editingRestaurant ? (
                        <>
                          <Save className="w-4 h-4" />
                          {rBusy ? 'Saving Changes...' : 'Save Restaurant Changes'}
                        </>
                      ) : activeOutletId ? (
                        <>
                          <Save className="w-4 h-4" />
                          {rBusy ? 'Updating...' : 'Save & Continue to Add Dishes'}
                          <ArrowRight className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          {rBusy
                            ? 'Creating Restaurant...'
                            : 'Create Restaurant & Add Dishes'}
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setStep('outlet_details')}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-xs font-semibold text-[#575752] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Outlet Details
                  </button>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeOutlet && onOpenRestaurantMenu && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = activeOutlet.id;
                          onClose();
                          onOpenRestaurantMenu(target);
                        }}
                        className="min-h-[42px] px-4 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#166534]" />
                        Preview Live Menu
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[42px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {outletMenuCount > 0 ? 'Done & Close' : 'Skip Dishes for Now'}
                    </button>
                  </div>
                </>
              )}
            </footer>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
