import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  BellOff,
  ChefHat,
  CheckCircle2,
  Clock,
  MessageSquare,
  Phone,
  Send,
  UserCheck,
  ShieldCheck,
  UtensilsCrossed,
  Plus,
  Trash2,
  XCircle,
  Save,
  Sparkles,
  Eye,
  Pencil,
  X,
  AlertCircle,
  Lock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AddDishInput, UpdateDishInput } from '../hooks/useLiveOrders';
import { ORDER_CANCEL_WINDOW_SECONDS } from '../types/order';
import {
  getElapsedOrderMinutes,
  getKitchenAcceptLockSeconds,
} from '../utils/orderTiming';
import type {
  MenuItem,
  Order,
  OrderStatus,
  PlateSizePricing,
  Restaurant,
  SpiceLevel,
  VenueSettings,
} from '../types/order';
import { formatMoney } from '../utils/format';
import { CategorySelectField } from './CategorySelectField';
import { DietIcon } from './DietIcon';
import { DishImageUploadField } from './DishImageUploadField';
import { MenuCategoriesManager } from './MenuCategoriesManager';
import { MenuPamphletScanner } from './MenuPamphletScanner';
import { PublicKitchenShowcase } from './PublicKitchenShowcase';

import type { KitchenSubTab } from '../utils/routes';

type KitchenSubView = KitchenSubTab;
type KitchenColumn = 'placed' | 'preparing' | 'ready' | 'completed';

interface KitchenDisplayViewProps {
  orders: Order[];
  restaurants: Restaurant[];
  activeRestaurant: Restaurant;
  settings: VenueSettings;
  serverClockOffsetMs?: number;
  activeSubTab?: KitchenSubTab;
  onSubTabChange?: (tab: KitchenSubTab) => void;
  soundEnabled: boolean;
  canManageActiveOutlet: boolean;
  canSwitchOutlets: boolean;
  onSelectRestaurant: (restaurantId: string) => void;
  onToggleSound: () => void;
  onOpenMenu: () => void;
  onSelectItem: (item: MenuItem) => void;
  onQuickAddItem: (item: MenuItem) => void;
  onOrderCombo: (items: MenuItem[]) => void;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<Order>;
  onConfirmOrderPayment?: (orderId: string) => Promise<Order>;
  onPingCustomer: (
    orderId: string,
    payload?: { message?: string; channel?: 'screen' | 'whatsapp' | 'sms' }
  ) => Promise<unknown>;
  onUpdateRestaurant: (restaurantId: string, patch: Partial<Restaurant>) => Promise<Restaurant>;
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
  onDeleteDish: (restaurantId: string, itemId: string) => Promise<Restaurant>;
  onAddCategory: (restaurantId: string, categoryName: string) => Promise<Restaurant>;
  onRenameCategory: (
    restaurantId: string,
    oldName: string,
    newName: string
  ) => Promise<Restaurant>;
  onDeleteCategory: (
    restaurantId: string,
    categoryName: string,
    fallbackCategory?: string
  ) => Promise<Restaurant>;
}

function sanitizePhoneForLinks(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

function getFirstNameOnly(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first || 'Guest';
}

function buildPickupText(order: Order, venueName: string): string {
  if (order.fulfillmentType === 'dine_in' && order.tableNumber) {
    return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${venueName} is ready and coming to Table ${order.tableNumber}!`;
  }
  return `Hey ${order.customerName}, your order #${order.tokenNumber} at ${venueName} is ready! You can pick it up from the counter.`;
}

function formatFulfillmentShort(order: Order): string {
  if (order.fulfillmentType === 'dine_in') {
    return `Table ${order.tableNumber ?? '—'}`;
  }
  if (order.fulfillmentType === 'takeaway') {
    return 'Takeaway';
  }
  return 'Counter Queue';
}

function formatGraceCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseOptionalPlateSizes(
  fullStr: string,
  halfStr: string,
  quarterStr: string
): PlateSizePricing | undefined {
  const full = Number(fullStr);
  const half = Number(halfStr);
  const quarter = Number(quarterStr);
  const result: PlateSizePricing = {};
  if (fullStr.trim() && Number.isFinite(full) && full > 0) result.full = full;
  if (halfStr.trim() && Number.isFinite(half) && half > 0) result.half = half;
  if (quarterStr.trim() && Number.isFinite(quarter) && quarter > 0) result.quarter = quarter;
  return Object.keys(result).length > 0 ? result : undefined;
}

function extractReadableError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as {
        error?: string;
        path?: string | null;
        authInfo?: { email?: string | null; emailVerified?: boolean | null };
      };
      if (parsed?.error) {
        const lower = parsed.error.toLowerCase();
        if (lower.includes('missing or insufficient permissions')) {
          const email = parsed.authInfo?.email;
          if (!email) {
            return 'Your kitchen admin session expired. Please log out and sign in again.';
          }
          if (parsed.authInfo?.emailVerified === false) {
            return `Email ${email} is not verified yet. Verify your email, then sign in again.`;
          }
          return `Permission denied for ${email}${parsed.path ? ` on ${parsed.path}` : ''}. Confirm this email is assigned to this outlet, or log out and sign back in.`;
        }
        return parsed.error;
      }
    } catch {
      // Plain error message
    }
    return err.message || fallback;
  }
  return fallback;
}

export function KitchenDisplayView({
  orders,
  restaurants,
  activeRestaurant,
  settings,
  serverClockOffsetMs = 0,
  activeSubTab,
  onSubTabChange,
  soundEnabled,
  canManageActiveOutlet,
  canSwitchOutlets,
  onSelectRestaurant,
  onToggleSound,
  onOpenMenu,
  onSelectItem,
  onQuickAddItem,
  onOrderCombo,
  onUpdateStatus,
  onConfirmOrderPayment,
  onPingCustomer,
  onUpdateRestaurant,
  onUploadDishImage,
  onAddDish,
  onAddBulkDishes,
  onUpdateDish,
  onDeleteDish,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
}: KitchenDisplayViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [internalKitchenTab, setInternalKitchenTab] = useState<KitchenSubView>('tickets');
  const kitchenTab: KitchenSubView = activeSubTab ?? internalKitchenTab;
  const setKitchenTab = (next: KitchenSubView) => {
    setInternalKitchenTab(next);
    onSubTabChange?.(next);
  };
  const [previewPublicPage, setPreviewPublicPage] = useState(false);
  const [mobileColumn, setMobileColumn] = useState<KitchenColumn>('placed');
  const [showAllOutlets, setShowAllOutlets] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmingPayId, setConfirmingPayId] = useState<string | null>(null);
  const [togglingOrders, setTogglingOrders] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [ticketNotice, setTicketNotice] = useState<string | null>(null);
  const [pingFeedback, setPingFeedback] = useState<Record<string, string>>({});

  const handleConfirmPayment = async (order: Order) => {
    if (!onConfirmOrderPayment || confirmingPayId === order.id) return;
    setConfirmingPayId(order.id);
    setTicketError(null);
    try {
      await onConfirmOrderPayment(order.id);
      setTicketNotice(
        `Payment confirmed for Order #${order.tokenNumber} (${formatMoney(order.total, settings.currencySymbol)}).`
      );
      window.setTimeout(() => setTicketNotice(null), 4000);
    } catch (err) {
      setTicketError(
        extractReadableError(err, 'Could not confirm UPI payment. Please try again.')
      );
    } finally {
      setConfirmingPayId(null);
    }
  };

  const isAcceptingOrders = activeRestaurant.acceptingOrders !== false;

  const handleToggleAcceptingOrders = async () => {
    if (!canManageActiveOutlet || togglingOrders) return;
    const nextValue = !isAcceptingOrders;
    setTogglingOrders(true);
    setTicketError(null);
    try {
      await onUpdateRestaurant(activeRestaurant.id, { acceptingOrders: nextValue });
      setTicketNotice(
        nextValue
          ? `${activeRestaurant.name} is now accepting live customer orders.`
          : `Ordering paused for ${activeRestaurant.name}. Customers can view the menu but cannot place new orders.`
      );
      window.setTimeout(() => setTicketNotice(null), 5000);
    } catch (err) {
      setTicketError(
        extractReadableError(err, 'Could not update order intake status. Please try again.')
      );
    } finally {
      setTogglingOrders(false);
    }
  };

  // Kitchen Menu Add & Edit state (visible only to logged-in admin)
  const dishFormRef = useRef<HTMLFormElement | null>(null);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState('Omelette');
  const [dishDesc, setDishDesc] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCost, setDishCost] = useState('');
  const [dishPrep, setDishPrep] = useState('10');
  const [dishSpice, setDishSpice] = useState<SpiceLevel | ''>('');
  const [plateFull, setPlateFull] = useState('');
  const [plateHalf, setPlateHalf] = useState('');
  const [plateQuarter, setPlateQuarter] = useState('');
  const [dishIsVeg, setDishIsVeg] = useState(false);
  const [dishGhee, setDishGhee] = useState(true);
  const [dishImageRef, setDishImageRef] = useState('');
  const [dishImagePreview, setDishImagePreview] = useState('/assets/dishes/special.jpg');
  const [dishBusy, setDishBusy] = useState(false);
  const [dishNotice, setDishNotice] = useState<string | null>(null);
  const [dishError, setDishError] = useState<string | null>(null);
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('All');
  const [menuRowBusyId, setMenuRowBusyId] = useState<string | null>(null);
  const [menuListError, setMenuListError] = useState<string | null>(null);
  const [menuListNotice, setMenuListNotice] = useState<string | null>(null);

  const existingCategories = useMemo(
    () =>
      Array.from(
        new Set([
          ...(activeRestaurant.customCategories ?? []).map((c) => c.trim()).filter(Boolean),
          ...activeRestaurant.menu.map((m) => m.category.trim()).filter(Boolean),
        ])
      ),
    [activeRestaurant.customCategories, activeRestaurant.menu]
  );

  const filteredKitchenMenu = useMemo(() => {
    if (menuCategoryFilter === 'All') return activeRestaurant.menu;
    return activeRestaurant.menu.filter((item) => item.category === menuCategoryFilter);
  }, [activeRestaurant.menu, menuCategoryFilter]);

  // Chef & Owner Profile editor state
  const [headOfChefName, setHeadOfChefName] = useState(
    activeRestaurant.headOfChefName || 'Master Chef Harish Chandra'
  );
  const [chefName, setChefName] = useState(activeRestaurant.chefName);
  const [chefSpecialty, setChefSpecialty] = useState(activeRestaurant.chefSpecialty);
  const [ownerName, setOwnerName] = useState(activeRestaurant.ownerName);
  const [ownerPhone, setOwnerPhone] = useState(activeRestaurant.ownerPhone);
  const [hygieneNote, setHygieneNote] = useState(activeRestaurant.kitchenHygieneNote);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setHeadOfChefName(activeRestaurant.headOfChefName || 'Master Chef Harish Chandra');
    setChefName(activeRestaurant.chefName);
    setChefSpecialty(activeRestaurant.chefSpecialty);
    setOwnerName(activeRestaurant.ownerName);
    setOwnerPhone(activeRestaurant.ownerPhone);
    setHygieneNote(activeRestaurant.kitchenHygieneNote);
  }, [activeRestaurant]);

  useEffect(() => {
    if (!canManageActiveOutlet && kitchenTab !== 'tickets') {
      setInternalKitchenTab('tickets');
    }
  }, [canManageActiveOutlet, kitchenTab]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Alert kitchen briefly if an incoming ticket is cancelled by the guest within the 90s window
  const prevPlacedIdsRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    const prevMap = prevPlacedIdsRef.current;
    if (prevMap.size > 0) {
      for (const [id, token] of prevMap.entries()) {
        const updated = orders.find((o) => o.id === id);
        if (updated && updated.status === 'cancelled') {
          setTicketNotice(`Order #${token} was cancelled by the customer within the 90s window.`);
          window.setTimeout(() => setTicketNotice(null), 5000);
        }
      }
    }
    const nextMap = new Map<string, number>();
    orders
      .filter((o) => o.status === 'placed')
      .forEach((o) => nextMap.set(o.id, o.tokenNumber));
    prevPlacedIdsRef.current = nextMap;
  }, [orders]);

  const scopeKey = showAllOutlets && canSwitchOutlets ? '__all__' : activeRestaurant.id;
  const scopedOrders = useMemo(
    () =>
      showAllOutlets && canSwitchOutlets
        ? orders
        : orders.filter((o) => o.restaurantId === activeRestaurant.id),
    [orders, showAllOutlets, canSwitchOutlets, activeRestaurant.id]
  );

  // Track newly arriving incoming tickets so active live orders pulse smoothly on arrival
  // without pulsing historical tickets when opening KDS or switching outlets.
  const NEW_ORDER_PULSE_MS = 14_000;
  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const seenScopeKeyRef = useRef<string>('');
  const queuePulseTimerRef = useRef<number | null>(null);
  const [newArrivalExpiryMap, setNewArrivalExpiryMap] = useState<Record<string, number>>({});
  const [incomingQueuePulsing, setIncomingQueuePulsing] = useState(false);

  useEffect(() => {
    return () => {
      if (queuePulseTimerRef.current !== null) {
        window.clearTimeout(queuePulseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const now = Date.now();
    const adjustedNow = now + serverClockOffsetMs;

    const triggerQueuePulse = () => {
      if (queuePulseTimerRef.current !== null) {
        window.clearTimeout(queuePulseTimerRef.current);
      }
      setIncomingQueuePulsing(true);
      queuePulseTimerRef.current = window.setTimeout(() => {
        setIncomingQueuePulsing(false);
        queuePulseTimerRef.current = null;
      }, 3800);
    };

    if (seenScopeKeyRef.current !== scopeKey || seenOrderIdsRef.current === null) {
      seenScopeKeyRef.current = scopeKey;
      seenOrderIdsRef.current = new Set(scopedOrders.map((o) => o.id));

      // If a brand-new placed order arrived within the last 12 seconds right before mounting KDS, pulse it too
      const initialFresh: Record<string, number> = {};
      for (const order of scopedOrders) {
        if (order.status !== 'placed') continue;
        const createdMs = new Date(order.createdAt).getTime();
        if (!Number.isFinite(createdMs)) continue;
        const ageMs = adjustedNow - createdMs;
        if (ageMs >= -5000 && ageMs < 12_000) {
          initialFresh[order.id] = now + Math.max(4000, 12_000 - Math.max(0, ageMs));
        }
      }
      setNewArrivalExpiryMap(initialFresh);
      if (Object.keys(initialFresh).length > 0) {
        triggerQueuePulse();
      } else {
        setIncomingQueuePulsing(false);
      }
      return;
    }

    const freshPlacedIds: string[] = [];
    for (const order of scopedOrders) {
      if (!seenOrderIdsRef.current.has(order.id)) {
        seenOrderIdsRef.current.add(order.id);
        if (order.status === 'placed') {
          freshPlacedIds.push(order.id);
        }
      }
    }

    const activePlacedIds = new Set(
      scopedOrders.filter((o) => o.status === 'placed').map((o) => o.id)
    );

    if (freshPlacedIds.length > 0) {
      triggerQueuePulse();
    }

    setNewArrivalExpiryMap((prev) => {
      let changed = freshPlacedIds.length > 0;
      const next: Record<string, number> = {};
      for (const [id, expiry] of Object.entries(prev)) {
        if (expiry > now && activePlacedIds.has(id)) {
          next[id] = expiry;
        } else {
          changed = true;
        }
      }
      for (const id of freshPlacedIds) {
        next[id] = now + NEW_ORDER_PULSE_MS;
      }
      return changed ? next : prev;
    });
  }, [scopedOrders, scopeKey, serverClockOffsetMs]);

  // Order-wise FIFO sorting for active columns; Completed column tracks today's count
  // while keeping the latest 4 cards pinned and auto-hiding older cards after 2 minutes.
  const {
    placedOrders,
    preparingOrders,
    readyOrders,
    completedTodayOrders,
    visibleCompletedOrders,
  } = useMemo(() => {
    const byOldest = (a: Order, b: Order) => a.tokenNumber - b.tokenNumber;
    const getCompletedTimeMs = (order: Order) => {
      const ts = new Date(order.completedAt || order.createdAt).getTime();
      return Number.isFinite(ts) ? ts : 0;
    };
    const byCompletedNewest = (a: Order, b: Order) => {
      const diff = getCompletedTimeMs(b) - getCompletedTimeMs(a);
      return diff !== 0 ? diff : b.tokenNumber - a.tokenNumber;
    };

    const todayStart = new Date(nowMs);
    todayStart.setHours(0, 0, 0, 0);
    const startOfTodayMs = todayStart.getTime();
    const twoMinutesMs = 2 * 60 * 1000;

    const completedToday = scopedOrders
      .filter((o) => o.status === 'completed' && getCompletedTimeMs(o) >= startOfTodayMs)
      .sort(byCompletedNewest);

    const visibleCompleted = completedToday.filter((order, index) => {
      if (index < 4) return true;
      return nowMs - getCompletedTimeMs(order) < twoMinutesMs;
    });

    return {
      placedOrders: scopedOrders.filter((o) => o.status === 'placed').sort(byOldest),
      preparingOrders: scopedOrders.filter((o) => o.status === 'preparing').sort(byOldest),
      readyOrders: scopedOrders.filter((o) => o.status === 'ready').sort(byOldest),
      completedTodayOrders: completedToday,
      visibleCompletedOrders: visibleCompleted,
    };
  }, [scopedOrders, nowMs]);

  const resetDishForm = () => {
    setEditingDishId(null);
    setDishName('');
    setDishCategory(existingCategories[0] || 'Omelette');
    setDishDesc('');
    setDishPrice('');
    setDishCost('');
    setDishPrep('10');
    setDishSpice('');
    setPlateFull('');
    setPlateHalf('');
    setPlateQuarter('');
    setDishIsVeg(false);
    setDishGhee(true);
    setDishImageRef('');
    setDishImagePreview('/assets/dishes/special.jpg');
    setDishError(null);
  };

  const handleStartEditDish = (item: MenuItem) => {
    setEditingDishId(item.id);
    setDishName(item.name);
    setDishCategory(item.category);
    setDishDesc(item.description || '');
    setDishPrice(String(item.price));
    setDishCost(item.costPrice ? String(item.costPrice) : '');
    setDishPrep(String(item.prepMinutes || 10));
    setDishSpice(item.spiceLevel ?? '');
    setPlateFull(item.plateSizes?.full ? String(item.plateSizes.full) : '');
    setPlateHalf(item.plateSizes?.half ? String(item.plateSizes.half) : '');
    setPlateQuarter(item.plateSizes?.quarter ? String(item.plateSizes.quarter) : '');
    setDishIsVeg(item.isVeg);
    setDishGhee(
      Array.isArray(item.modifiers) && item.modifiers.some((g) => g.id === 'cooking-medium')
    );
    setDishImageRef('');
    setDishImagePreview(item.image || '/assets/dishes/special.jpg');
    setDishNotice(null);
    setDishError(null);
    dishFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleKitchenDishPhotoUpload = async (file: File) => {
    const imageRef = await onUploadDishImage(activeRestaurant.id, file);
    const previewDataUrl = URL.createObjectURL(file);
    setDishImageRef(imageRef);
    setDishImagePreview(previewDataUrl);
    return { imageRef, previewDataUrl };
  };

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (
      targetOrder &&
      targetOrder.status === 'placed' &&
      (nextStatus === 'preparing' || nextStatus === 'ready' || nextStatus === 'completed')
    ) {
      const lockSeconds = getKitchenAcceptLockSeconds(
        targetOrder.createdAt,
        Date.now(),
        serverClockOffsetMs
      );
      if (lockSeconds > 0) {
        setTicketError(
          `Order #${targetOrder.tokenNumber} is locked for ${formatGraceCountdown(lockSeconds)} while the customer's 90-second cancellation window is active.`
        );
        return;
      }
    }
    setBusyId(orderId);
    setTicketError(null);
    setTicketNotice(null);
    try {
      await onUpdateStatus(orderId, nextStatus);
      const stageLabel =
        nextStatus === 'preparing'
          ? 'Preparing'
          : nextStatus === 'ready'
            ? 'Ready to Pick'
            : nextStatus === 'completed'
              ? 'Order Complete'
              : 'Incoming Queue';
      if (targetOrder) {
        setTicketNotice(`Order #${targetOrder.tokenNumber} moved to ${stageLabel}.`);
        window.setTimeout(() => setTicketNotice(null), 3000);
      }
      if (nextStatus === 'ready') {
        setPingFeedback((prev) => ({ ...prev, [orderId]: 'Ready alert sent to phone' }));
        window.setTimeout(() => {
          setPingFeedback((prev) => {
            const copy = { ...prev };
            delete copy[orderId];
            return copy;
          });
        }, 3500);
      }
    } catch (err) {
      setTicketError(
        extractReadableError(
          err,
          `Could not move order${targetOrder ? ` #${targetOrder.tokenNumber}` : ''} to ${nextStatus}. Please try again.`
        )
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleScreenPing = async (order: Order) => {
    setBusyId(order.id);
    setTicketError(null);
    try {
      await onPingCustomer(order.id, {
        message: buildPickupText(order, settings.venueName),
        channel: 'screen',
      });
      setPingFeedback((prev) => ({ ...prev, [order.id]: 'Pinged customer screen' }));
      window.setTimeout(() => {
        setPingFeedback((prev) => {
          const copy = { ...prev };
          delete copy[order.id];
          return copy;
        });
      }, 3000);
    } catch (err) {
      setTicketError(
        extractReadableError(err, `Could not send ping for order #${order.tokenNumber}.`)
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleKitchenSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const plateSizes = parseOptionalPlateSizes(plateFull, plateHalf, plateQuarter);
    const parsedPrice = Number(dishPrice);
    const derivedMinPlatePrice = plateSizes
      ? Math.min(
          ...Object.values(plateSizes).filter((v): v is number => typeof v === 'number' && v > 0)
        )
      : 0;
    const effectivePrice =
      Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : derivedMinPlatePrice;

    if (!dishName.trim() || !Number.isFinite(effectivePrice) || effectivePrice <= 0) {
      setDishError('Please enter a dish name and a valid price (or at least one plate size price).');
      return;
    }

    setDishBusy(true);
    setDishNotice(null);
    setDishError(null);
    try {
      const costVal = Number(dishCost);
      const effectiveCost =
        Number.isFinite(costVal) && costVal > 0 ? costVal : Math.round(effectivePrice * 0.4);
      const effectivePrep = Math.max(1, Math.min(60, Math.round(Number(dishPrep) || 10)));

      if (editingDishId) {
        await onUpdateDish(activeRestaurant.id, editingDishId, {
          name: dishName.trim(),
          category: dishCategory.trim() || 'Specials',
          description: dishDesc.trim() || 'Freshly prepared to order in our live kitchen.',
          price: effectivePrice,
          costPrice: effectiveCost,
          plateSizes: plateSizes ?? null,
          prepMinutes: effectivePrep,
          spiceLevel: dishSpice === '' ? null : dishSpice,
          isVeg: dishIsVeg,
          image: dishImageRef || undefined,
          includeDesiGheeOption: dishGhee,
        });
        setDishNotice(`Saved changes to "${dishName.trim()}" on the live menu.`);
        resetDishForm();
      } else {
        await onAddDish(activeRestaurant.id, {
          name: dishName.trim(),
          category: dishCategory.trim() || 'Specials',
          description: dishDesc.trim() || 'Freshly prepared to order in our live kitchen.',
          price: effectivePrice,
          costPrice: effectiveCost,
          prepMinutes: effectivePrep,
          spiceLevel: dishSpice === '' ? undefined : dishSpice,
          plateSizes,
          isVeg: dishIsVeg,
          image: dishImageRef || '/assets/dishes/special.jpg',
          includeDesiGheeOption: dishGhee,
        });
        setDishNotice(`Published "${dishName.trim()}" to the live menu.`);
        resetDishForm();
      }
      window.setTimeout(() => setDishNotice(null), 3500);
    } catch (err) {
      setDishError(
        extractReadableError(err, 'Could not save this menu item. Please try again.')
      );
    } finally {
      setDishBusy(false);
    }
  };

  const handleKitchenToggleAvailability = async (item: MenuItem) => {
    const nextAvailable = item.isAvailable === false;
    setMenuRowBusyId(item.id);
    setMenuListError(null);
    setMenuListNotice(null);
    try {
      await onUpdateDish(activeRestaurant.id, item.id, { isAvailable: nextAvailable });
      setMenuListNotice(
        nextAvailable ? `"${item.name}" is back in stock.` : `"${item.name}" paused on live menu.`
      );
      window.setTimeout(() => setMenuListNotice(null), 2500);
    } catch (err) {
      setMenuListError(
        extractReadableError(err, `Could not update availability for "${item.name}".`)
      );
    } finally {
      setMenuRowBusyId(null);
    }
  };

  const handleKitchenDeleteDish = async (item: MenuItem) => {
    setMenuRowBusyId(item.id);
    setMenuListError(null);
    setMenuListNotice(null);
    try {
      await onDeleteDish(activeRestaurant.id, item.id);
      if (editingDishId === item.id) resetDishForm();
      setMenuListNotice(`Removed "${item.name}" from the live menu.`);
      window.setTimeout(() => setMenuListNotice(null), 2500);
    } catch (err) {
      setMenuListError(
        extractReadableError(err, `Could not remove "${item.name}". Please try again.`)
      );
    } finally {
      setMenuRowBusyId(null);
    }
  };

  const handleSaveKitchenProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileSaved(false);
    try {
      await onUpdateRestaurant(activeRestaurant.id, {
        headOfChefName: headOfChefName.trim(),
        chefName: chefName.trim(),
        chefSpecialty: chefSpecialty.trim(),
        ownerName: ownerName.trim(),
        ownerPhone: ownerPhone.trim(),
        kitchenHygieneNote: hygieneNote.trim(),
      });
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 3000);
    } finally {
      setProfileSaving(false);
    }
  };

  // Public visitors (and admins in preview mode) see the editorial Public Kitchen Sales & Showcase Page
  if (!canManageActiveOutlet || previewPublicPage) {
    return (
      <PublicKitchenShowcase
        restaurant={activeRestaurant}
        restaurants={restaurants}
        orders={orders}
        canSwitchOutlets={canSwitchOutlets}
        isAdminPreview={canManageActiveOutlet && previewPublicPage}
        onExitPreview={() => setPreviewPublicPage(false)}
        onSelectRestaurant={onSelectRestaurant}
        onOpenMenu={onOpenMenu}
        onSelectItem={onSelectItem}
        onQuickAddItem={onQuickAddItem}
        onOrderCombo={onOrderCombo}
      />
    );
  }

  const hasAnyPlateSizeEntered = Boolean(
    parseOptionalPlateSizes(plateFull, plateHalf, plateQuarter)
  );

  const renderTicket = (order: Order) => {
    const elapsedMin = getElapsedOrderMinutes(order.createdAt, nowMs, serverClockOffsetMs);
    const cancelGraceLeft =
      order.status === 'placed'
        ? getKitchenAcceptLockSeconds(order.createdAt, nowMs, serverClockOffsetMs)
        : 0;
    const isAcceptLocked = order.status === 'placed' && cancelGraceLeft > 0;
    const gracePct = Math.max(
      0,
      Math.min(100, (cancelGraceLeft / ORDER_CANCEL_WINDOW_SECONDS) * 100)
    );
    const isUrgent = elapsedMin >= 10 && order.status !== 'ready' && order.status !== 'completed';
    const isBusy = busyId === order.id;
    const cleanPhone = sanitizePhoneForLinks(order.customerPhone);
    const readyText = buildPickupText(order, settings.venueName);
    const whatsappHref = `https://wa.me/${cleanPhone.replace(/\+/g, '')}?text=${encodeURIComponent(
      readyText
    )}`;
    const smsHref = `sms:${cleanPhone}?body=${encodeURIComponent(readyText)}`;
    const isCompleted = order.status === 'completed';
    const isNewlyArrived =
      order.status === 'placed' && (newArrivalExpiryMap[order.id] ?? 0) > nowMs;

    return (
      <motion.article
        key={order.id}
        layout="position"
        initial={{ opacity: 0, y: -14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.95 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className={`kds-ticket-card rounded-2xl border p-4 space-y-3.5 text-[#F3F3EF] ${
          isCompleted
            ? 'bg-[#171917] border-[#262926] opacity-90'
            : isNewlyArrived
              ? 'bg-[#211E17] border-[#F59E0B] kds-ticket-new-pulse'
              : 'bg-[#1B1D1B] border-[#2D302D]'
        }`}
      >
        {/* Ticket Header */}
        <div className="flex items-start justify-between gap-2.5 pb-3 border-b border-[#2A2D2A]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono tabular-nums text-xl font-semibold text-white tracking-tight leading-none">
                #{order.tokenNumber}
              </span>
              {isNewlyArrived && (
                <span
                  aria-label="New order arrived"
                  className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest text-[#FBBF24]"
                >
                  <span className="relative inline-flex h-2 w-2">
                    <span className="kds-live-dot-ring absolute inset-0 rounded-full bg-[#FBBF24]" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#F59E0B]" />
                  </span>
                  NEW
                </span>
              )}
              <span className="text-[11px] font-semibold text-[#A6D5B4]">
                {formatFulfillmentShort(order)}
              </span>
            </div>
            {canManageActiveOutlet ? (
              <p className="mt-1 text-xs text-[#A3A6A1] truncate">
                {order.customerName} ·{' '}
                <span className="font-mono tabular-nums text-[#D4D6D2]">
                  {order.customerPhone}
                </span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#A3A6A1]">
                Guest: {getFirstNameOnly(order.customerName)}
              </p>
            )}
          </div>

          <div className="text-right shrink-0">
            {isCompleted ? (
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-semibold text-[#86EFAC]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {order.completedAt
                  ? new Date(order.completedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Done'}
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-semibold ${
                  isUrgent ? 'text-[#FBBF24]' : 'text-[#A3A6A1]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {elapsedMin}m / {order.estimatedMinutes || settings.estimatedPrepMinutes}m
              </span>
            )}
            {canManageActiveOutlet && (
              <p className="text-[11px] text-[#838781] mt-0.5">
                <span
                  className={
                    order.paymentStatus === 'paid'
                      ? 'text-[#86EFAC] font-medium'
                      : order.paymentStatus === 'pending_verification'
                        ? 'text-[#FBBF24] font-semibold'
                        : 'text-[#A3A6A1]'
                  }
                >
                  {order.paymentStatus === 'paid'
                    ? 'Paid'
                    : order.paymentStatus === 'pending_verification'
                      ? 'UPI · Verify'
                      : 'Counter'}
                </span>{' '}
                ·{' '}
                <span className="font-mono tabular-nums text-[#D4D6D2]">
                  {formatMoney(order.total, settings.currencySymbol)}
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Itemized Kitchen Prep List */}
        <ul className="space-y-2.5">
          {order.items.map((item) => {
            const hasGhee = item.selectedModifiers.some((m) =>
              m.optionLabel.toLowerCase().includes('desi ghee')
            );
            return (
              <li key={item.cartItemId} className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap text-xs sm:text-sm">
                  <DietIcon isVeg={item.isVeg} />
                  <span className="font-mono tabular-nums font-semibold text-[#FBBF24] shrink-0">
                    {item.quantity}x
                  </span>
                  <span className="font-semibold text-white leading-snug">{item.name}</span>
                  {item.promoTag && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#EA580C]/25 border border-[#FB923C]/50 text-[#FDBA74] text-[10px] font-bold uppercase tracking-wide leading-none">
                      {item.promoTag}
                    </span>
                  )}
                </div>
                {item.selectedModifiers.length > 0 && (
                  <p
                    className={`pl-6 text-[11px] leading-relaxed ${
                      hasGhee ? 'text-[#FDE68A] font-medium' : 'text-[#B6B9B4]'
                    }`}
                  >
                    {item.selectedModifiers.map((m) => m.optionLabel).join(' · ')}
                  </p>
                )}
                {canManageActiveOutlet && item.specialInstructions && (
                  <p className="pl-6 text-[11px] font-medium text-[#FCD34D]">
                    Note: {item.specialInstructions}
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        {/* Direct UPI Payment Verification Bar — Always clickable immediately */}
        {canManageActiveOutlet &&
          onConfirmOrderPayment &&
          order.status !== 'cancelled' &&
          order.paymentStatus === 'pending_verification' && (
            <div className="rounded-xl bg-[#2B2214] border border-[#92400E] px-3 py-2.5 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#FDE68A] leading-tight">
                  UPI · Verify {formatMoney(order.total, settings.currencySymbol)}
                </p>
                <p className="text-[10px] text-[#FCD34D]/80 mt-0.5 font-mono truncate">
                  {order.upiRefLast4
                    ? `UTR ••••${order.upiRefLast4}`
                    : 'Check UPI app / soundbox'}
                </p>
              </div>
              <button
                type="button"
                disabled={confirmingPayId === order.id}
                onClick={() => void handleConfirmPayment(order)}
                className="min-h-[34px] px-3 rounded-lg bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {confirmingPayId === order.id ? 'Saving...' : 'Confirm Paid'}
              </button>
            </div>
          )}

        {/* Ping Feedback */}
        {pingFeedback[order.id] && (
          <p className="text-xs font-medium text-[#86EFAC]">{pingFeedback[order.id]}</p>
        )}

        {/* Action Controls — Visible ONLY to Logged-In Restaurant/Super Admin */}
        {canManageActiveOutlet && !isCompleted && (
          <div className="pt-3 border-t border-[#2A2D2A] space-y-2">
            {order.status === 'placed' && (
              <div className="space-y-2">
                {isAcceptLocked && (
                  <div className="rounded-xl bg-[#2B2214] border border-[#6B4E1B] px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#FDE68A] font-medium inline-flex items-center gap-1.5">
                        <Lock className="w-3 h-3 text-[#FBBF24]" />
                        90s Cancel Window Active
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#FBBF24]">
                        {formatGraceCountdown(cancelGraceLeft)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#171917] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F59E0B] transition-[width] duration-1000 ease-linear"
                        style={{ width: `${gracePct}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isBusy || isAcceptLocked}
                  aria-disabled={isBusy || isAcceptLocked}
                  onClick={() => {
                    if (isBusy || isAcceptLocked) return;
                    void handleStatusChange(order.id, 'preparing');
                  }}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                    isAcceptLocked
                      ? 'bg-[#262926] border border-[#363A36] text-[#8E938C] cursor-not-allowed opacity-75 pointer-events-none select-none'
                      : 'bg-[#D97706] hover:bg-[#B45309] disabled:opacity-60 text-white cursor-pointer'
                  }`}
                >
                  {isAcceptLocked ? (
                    <Lock className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChefHat className="w-4 h-4 shrink-0" />
                  )}
                  {isBusy
                    ? 'Moving to Preparing...'
                    : isAcceptLocked
                      ? `Locked · Accept in ${formatGraceCountdown(cancelGraceLeft)}`
                      : 'Start Preparing'}
                </button>
              </div>
            )}

            {order.status === 'preparing' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleStatusChange(order.id, 'ready')}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isBusy ? 'Updating...' : 'Mark Ready & Ping'}
              </button>
            )}

            {order.status === 'ready' && (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleScreenPing(order)}
                    className="min-h-[40px] px-2 rounded-xl bg-[#166534] hover:bg-[#15803D] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3 h-3 shrink-0" />
                    Ping
                  </button>
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() =>
                      onPingCustomer(order.id, { message: readyText, channel: 'whatsapp' })
                    }
                    className="min-h-[40px] px-2 rounded-xl bg-[#272B27] hover:bg-[#323732] border border-[#3A3F3A] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <MessageSquare className="w-3 h-3 shrink-0" />
                    WA
                  </a>
                  <a
                    href={smsHref}
                    onClick={() => onPingCustomer(order.id, { message: readyText, channel: 'sms' })}
                    className="min-h-[40px] px-2 rounded-xl bg-[#272B27] hover:bg-[#323732] border border-[#3A3F3A] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-3 h-3 shrink-0" />
                    SMS
                  </a>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleStatusChange(order.id, 'completed')}
                  className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#272B27] hover:bg-[#353A35] disabled:opacity-60 text-[#D4D6D2] text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isBusy ? 'Completing...' : 'Mark Order Complete'}
                </button>

                {order.pings.length > 0 && (
                  <p className="text-[11px] text-[#8E938C] font-mono tabular-nums text-center">
                    Last pinged{' '}
                    {new Date(order.pings[0].sentAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    ({order.pings.length})
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {isCompleted && (
          <div className="pt-2.5 border-t border-[#262926] flex items-center justify-between text-[11px] text-[#8E938C]">
            <span>Handed over to guest</span>
            <span className="uppercase font-mono">{order.paymentMethod}</span>
          </div>
        )}
      </motion.article>
    );
  };

  const hasFreshIncomingOrders = placedOrders.some(
    (o) => (newArrivalExpiryMap[o.id] ?? 0) > nowMs
  );

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#121312] text-[#F3F3EF] pb-24 lg:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* KDS Control Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#252825]">
          <div>
            <p className="text-xs font-medium text-[#9B9F99]">
              {activeRestaurant.name} · Admin Kitchen Operations &amp; Menu Control
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
              Kitchen Control Desk
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {restaurants.length > 1 && canSwitchOutlets && (
              <select
                aria-label="Select kitchen outlet"
                value={showAllOutlets ? '__all__' : activeRestaurant.id}
                onChange={(e) => {
                  if (e.target.value === '__all__') {
                    setShowAllOutlets(true);
                  } else {
                    setShowAllOutlets(false);
                    onSelectRestaurant(e.target.value);
                  }
                }}
                className="w-full sm:w-auto min-h-[44px] px-3 rounded-xl bg-[#1B1D1B] border border-[#2D302D] text-xs font-semibold text-[#E5E7E3]"
              >
                <option value="__all__">All Kitchens ({restaurants.length})</option>
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setPreviewPublicPage(true)}
              className="flex-1 sm:flex-initial min-h-[44px] px-3.5 rounded-xl bg-[#1B1D1B] border border-[#2D302D] hover:border-[#454A45] text-xs font-semibold text-[#E5E7E3] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Eye className="w-4 h-4 text-[#86EFAC]" />
              Public Page
            </button>

            <button
              type="button"
              disabled={!canManageActiveOutlet || togglingOrders}
              onClick={handleToggleAcceptingOrders}
              title={
                isAcceptingOrders
                  ? 'Click to pause customer ordering from the menu'
                  : 'Click to resume accepting customer orders'
              }
              className={`flex-1 sm:flex-initial min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 ${
                canManageActiveOutlet ? 'cursor-pointer' : 'cursor-not-allowed'
              } ${
                isAcceptingOrders
                  ? 'bg-[#166534]/20 border-[#166534] hover:bg-[#166534]/30 text-[#86EFAC]'
                  : 'bg-[#7F1D1D]/30 border-[#DC2626] hover:bg-[#7F1D1D]/45 text-[#FCA5A5]'
              }`}
            >
              {isAcceptingOrders ? (
                <>
                  <Bell className="w-4 h-4 text-[#86EFAC]" />
                  {togglingOrders ? 'Pausing...' : 'Orders Open'}
                </>
              ) : (
                <>
                  <BellOff className="w-4 h-4 text-[#FCA5A5]" />
                  {togglingOrders ? 'Resuming...' : 'Orders Paused'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              title={
                soundEnabled
                  ? 'Mute kitchen alert chime sound on this screen'
                  : 'Unmute kitchen alert chime sound on this screen'
              }
              className="flex-1 sm:flex-initial min-h-[44px] px-3.5 rounded-xl bg-[#1B1D1B] border border-[#2D302D] hover:border-[#454A45] text-xs font-semibold text-[#E5E7E3] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-[#86EFAC]" />
                  Chime On
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-[#9B9F99]" />
                  Chime Off
                </>
              )}
            </button>
          </div>
        </div>

        {!isAcceptingOrders && (
          <div
            role="status"
            className="rounded-2xl bg-[#7F1D1D]/25 border border-[#DC2626]/60 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#FECACA]">
              <BellOff className="w-4 h-4 text-[#FCA5A5] shrink-0 mt-0.5" />
              <p>
                <span className="font-semibold text-white">Customer ordering is paused</span> — guests can still browse the menu, but adding dishes and placing new orders are blocked until you resume.
              </p>
            </div>
            {canManageActiveOutlet && (
              <button
                type="button"
                disabled={togglingOrders}
                onClick={handleToggleAcceptingOrders}
                className="min-h-[38px] px-4 rounded-xl bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {togglingOrders ? 'Resuming...' : 'Resume Orders'}
              </button>
            )}
          </div>
        )}

        {/* Chef & Owner Quick Strip */}
        <section
          aria-label="Chef and owner details"
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#D97706]/20 text-[#FBBF24] flex items-center justify-center shrink-0">
              <ChefHat className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9B9F99]">
                Head Chef on Duty
              </p>
              <p className="mt-0.5 text-base font-semibold text-white">
                {activeRestaurant.chefName}
              </p>
              <p className="mt-1 text-xs text-[#B6B9B4] leading-relaxed">
                {activeRestaurant.chefSpecialty}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#166534]/25 text-[#86EFAC] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9B9F99]">
                Restaurant Owner
              </p>
              <p className="mt-0.5 text-base font-semibold text-white">
                {activeRestaurant.ownerName}
              </p>
              <p className="mt-1 text-xs text-[#D4D6D2] font-mono tabular-nums">
                {activeRestaurant.ownerPhone}
              </p>
              <p className="mt-0.5 text-[11px] text-[#8E938C] truncate">
                {activeRestaurant.address}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#272B27] text-[#86EFAC] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9B9F99]">
                Kitchen Standard
              </p>
              <p className="mt-0.5 text-sm font-semibold text-white leading-snug">
                {activeRestaurant.kitchenHygieneNote}
              </p>
              <p className="mt-1.5 text-xs text-[#9B9F99] font-mono tabular-nums">
                Avg cook time: {activeRestaurant.estimatedPrepMinutes} min ·{' '}
                {activeRestaurant.menu.filter((m) => m.isAvailable !== false).length} dishes active
              </p>
            </div>
          </div>
        </section>

        {/* Admin Kitchen Sub-Navigation (Tickets / Customize Menu / Edit Chef & Owner) */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#1B1D1B] border border-[#2D302D] w-full sm:w-fit max-w-full overflow-x-auto no-scrollbar">
          {(
            [
              {
                id: 'tickets',
                label: `Live Orders (${placedOrders.length + preparingOrders.length + readyOrders.length})`,
                icon: ChefHat,
              },
              {
                id: 'menu',
                label: `Customize Menu (${activeRestaurant.menu.length})`,
                icon: UtensilsCrossed,
              },
              { id: 'profile', label: 'Edit Chef & Owner', icon: ShieldCheck },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKitchenTab(tab.id)}
                className={`min-h-[42px] px-3.5 sm:px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  kitchenTab === tab.id
                    ? 'bg-[#F3F3EF] text-[#121312]'
                    : 'text-[#A3A6A1] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ── VIEW 1: 4-COLUMN LIVE KITCHEN QUEUE BOARD ──────────────────── */}
        {kitchenTab === 'tickets' && (
          <>
            {/* 4-Column Summary Metrics Bar */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div
                className={`rounded-xl border px-3.5 sm:px-4 py-3 sm:py-3.5 transition-[border-color,background-color,box-shadow] duration-300 ${
                  incomingQueuePulsing
                    ? 'bg-[#211E17] border-[#F59E0B] kds-queue-kpi-pulse'
                    : 'bg-[#1B1D1B] border-[#2D302D]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] sm:text-xs text-[#9B9F99]">1. Incoming Queue</p>
                  {hasFreshIncomingOrders && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-[#FBBF24]">
                      <span className="relative inline-flex h-2 w-2">
                        <span className="kds-live-dot-ring absolute inset-0 rounded-full bg-[#FBBF24]" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-[#F59E0B]" />
                      </span>
                      Live
                    </span>
                  )}
                </div>
                <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-white">
                  {placedOrders.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-3.5 sm:px-4 py-3 sm:py-3.5">
                <p className="text-[11px] sm:text-xs text-[#9B9F99]">2. Preparing</p>
                <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-[#FBBF24]">
                  {preparingOrders.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-3.5 sm:px-4 py-3 sm:py-3.5">
                <p className="text-[11px] sm:text-xs text-[#9B9F99]">3. Ready to Pick</p>
                <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-[#86EFAC]">
                  {readyOrders.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#1B1D1B] border border-[#2D302D] px-3.5 sm:px-4 py-3 sm:py-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[11px] sm:text-xs text-[#9B9F99]">4. Order Complete</p>
                  <span className="text-[10px] font-medium text-[#86EFAC]">Today</span>
                </div>
                <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-[#D4D6D2]">
                  {completedTodayOrders.length}
                </p>
              </div>
            </div>

            {/* Mobile 4-Column Switcher */}
            <div className="xl:hidden grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#1B1D1B] border border-[#2D302D]">
              {(
                [
                  { key: 'placed', label: 'Queue', count: placedOrders.length },
                  { key: 'preparing', label: 'Prep', count: preparingOrders.length },
                  { key: 'ready', label: 'Ready', count: readyOrders.length },
                  { key: 'completed', label: 'Done', count: completedTodayOrders.length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setMobileColumn(tab.key)}
                  className={`min-h-[44px] px-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                    mobileColumn === tab.key
                      ? 'bg-[#F3F3EF] text-[#121312]'
                      : 'text-[#A3A6A1] hover:text-white'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>

            {/* Ticket Status Feedback / Error Banner */}
            <AnimatePresence initial={false}>
              {ticketError && (
                <motion.div
                  key="kds-ticket-error"
                  role="alert"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl bg-[#450A0A] border border-[#7F1D1D] px-4 py-3 text-xs text-[#FCA5A5] flex items-center justify-between gap-3"
                >
                  <span>{ticketError}</span>
                  <button
                    type="button"
                    onClick={() => setTicketError(null)}
                    aria-label="Dismiss error"
                    className="text-[#FCA5A5] hover:text-white shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </motion.div>
              )}

              {ticketNotice && (
                <motion.div
                  key="kds-ticket-notice"
                  role="status"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl bg-[#14532D]/40 border border-[#166534] px-4 py-2.5 text-xs font-medium text-[#BBF7D0]"
                >
                  {ticketNotice}
                </motion.div>
              )}
            </AnimatePresence>

            {/* 4-Column Kitchen Board */}
            <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
              {/* Column 1: Incoming Queue */}
              <div className={`space-y-4 ${mobileColumn !== 'placed' ? 'hidden xl:block' : ''}`}>
                <div className="flex items-baseline justify-between">
                  <h2 className="font-sans text-sm font-semibold text-white">
                    01. Incoming Queue
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-[#9B9F99]">
                    {placedOrders.length}
                  </span>
                </div>
                <div className="space-y-4">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {placedOrders.length === 0 ? (
                      <motion.div
                        key="empty-placed"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="rounded-2xl border border-dashed border-[#2D302D] p-7 text-center text-xs text-[#838781]"
                      >
                        No new tickets waiting right now.
                      </motion.div>
                    ) : (
                      placedOrders.map(renderTicket)
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Column 2: Preparing */}
              <div className={`space-y-4 ${mobileColumn !== 'preparing' ? 'hidden xl:block' : ''}`}>
                <div className="flex items-baseline justify-between">
                  <h2 className="font-sans text-sm font-semibold text-[#FBBF24]">
                    02. Preparing
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-[#9B9F99]">
                    {preparingOrders.length}
                  </span>
                </div>
                <div className="space-y-4">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {preparingOrders.length === 0 ? (
                      <motion.div
                        key="empty-preparing"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="rounded-2xl border border-dashed border-[#2D302D] p-7 text-center text-xs text-[#838781]"
                      >
                        No orders currently on the tawa.
                      </motion.div>
                    ) : (
                      preparingOrders.map(renderTicket)
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Column 3: Ready to Pick */}
              <div className={`space-y-4 ${mobileColumn !== 'ready' ? 'hidden xl:block' : ''}`}>
                <div className="flex items-baseline justify-between">
                  <h2 className="font-sans text-sm font-semibold text-[#86EFAC]">
                    03. Ready to Pick
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-[#9B9F99]">
                    {readyOrders.length}
                  </span>
                </div>
                <div className="space-y-4">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {readyOrders.length === 0 ? (
                      <motion.div
                        key="empty-ready"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="rounded-2xl border border-dashed border-[#2D302D] p-7 text-center text-xs text-[#838781]"
                      >
                        Ready orders appear here as soon as the chef completes them.
                      </motion.div>
                    ) : (
                      readyOrders.map(renderTicket)
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Column 4: Order Complete (Completed Order) */}
              <div className={`space-y-4 ${mobileColumn !== 'completed' ? 'hidden xl:block' : ''}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-sans text-sm font-semibold text-[#D4D6D2]">
                    04. Order Complete
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-[#86EFAC]">
                    {completedTodayOrders.length} today
                  </span>
                </div>
                <div className="space-y-4">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {completedTodayOrders.length === 0 ? (
                      <motion.div
                        key="empty-completed"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="rounded-2xl border border-dashed border-[#2D302D] p-7 text-center text-xs text-[#838781]"
                      >
                        Handed-over orders appear here for quick kitchen reference.
                      </motion.div>
                    ) : (
                      visibleCompletedOrders.map(renderTicket)
                    )}
                  </AnimatePresence>
                  {completedTodayOrders.length > 0 && (
                    <p className="text-[11px] text-[#838781] leading-relaxed px-1">
                      Showing the latest 4 completed orders (extra cards auto-hide after 2 mins).
                      Full records stay in Restro Admin &rarr; Order History.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* ── VIEW 2: INLINE KITCHEN MENU CUSTOMIZATION (SCANNER + CATEGORIES + ADD + EDIT) ── */}
        {kitchenTab === 'menu' && (
          <div className="space-y-6">
            <MenuPamphletScanner
              restaurantName={activeRestaurant.name}
              existingCategories={existingCategories}
              onImportDishes={(items) => onAddBulkDishes(activeRestaurant.id, items)}
              tone="dark"
            />

            <MenuCategoriesManager
              menu={activeRestaurant.menu}
              customCategories={activeRestaurant.customCategories}
              selectedCategoryFilter={menuCategoryFilter}
              onSelectCategoryFilter={setMenuCategoryFilter}
              onAddCategory={(name) => onAddCategory(activeRestaurant.id, name)}
              onRenameCategory={(oldName, newName) =>
                onRenameCategory(activeRestaurant.id, oldName, newName)
              }
              onDeleteCategory={(name) => onDeleteCategory(activeRestaurant.id, name)}
              tone="dark"
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              ref={dishFormRef}
              onSubmit={handleKitchenSaveDish}
              className="lg:col-span-5 rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold text-white">
                    {editingDishId ? 'Edit Menu Dish' : 'Add Dish from Kitchen'}
                  </h2>
                  <p className="text-xs text-[#9B9F99] mt-0.5">
                    {editingDishId
                      ? `Updating dish live on ${activeRestaurant.name}'s QR customer menu.`
                      : `Instantly publishes to ${activeRestaurant.name}'s QR customer menu.`}
                  </p>
                </div>
                {editingDishId && (
                  <button
                    type="button"
                    onClick={resetDishForm}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#272B27] hover:bg-[#353A35] text-xs font-semibold text-[#E5E7E3] inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    Cancel
                  </button>
                )}
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#9B9F99] mb-1">
                    Dish Name
                  </label>
                  <input
                    type="text"
                    required
                    value={dishName}
                    onChange={(e) => setDishName(e.target.value)}
                    placeholder="Dish name (e.g. Cheese Paneer Omelette)"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white placeholder:text-[#6B6F6A]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CategorySelectField
                    value={dishCategory}
                    onChange={setDishCategory}
                    existingCategories={existingCategories}
                    tone="dark"
                  />
                  <div>
                    <label className="block text-[11px] font-medium text-[#9B9F99] mb-1">
                      Dietary Type
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#121312] border border-[#2D302D]">
                      <button
                        type="button"
                        onClick={() => setDishIsVeg(true)}
                        className={`min-h-[32px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          dishIsVeg ? 'bg-[#166534] text-white' : 'text-[#9B9F99]'
                        }`}
                      >
                        Veg
                      </button>
                      <button
                        type="button"
                        onClick={() => setDishIsVeg(false)}
                        className={`min-h-[32px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          !dishIsVeg ? 'bg-[#991B1B] text-white' : 'text-[#9B9F99]'
                        }`}
                      >
                        Non-Veg
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[#9B9F99] mb-1">
                      {hasAnyPlateSizeEntered ? 'Base ₹ (Auto)' : 'Price ₹'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      required={!hasAnyPlateSizeEntered}
                      value={dishPrice}
                      onChange={(e) => setDishPrice(e.target.value)}
                      placeholder={hasAnyPlateSizeEntered ? 'Auto' : '140'}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#9B9F99] mb-1">
                      Cost ₹
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={dishCost}
                      onChange={(e) => setDishCost(e.target.value)}
                      placeholder="55"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#9B9F99] mb-1">
                      Cook (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={dishPrep}
                      onChange={(e) => setDishPrep(e.target.value)}
                      placeholder="10"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] font-mono text-xs text-white"
                    />
                  </div>
                </div>

                {/* Optional Spicy Level + Upload Dish Photo (Max 500 KB) */}
                <div>
                  <label className="block text-[11px] font-medium text-[#9B9F99] mb-1">
                    Spicy Level (Optional)
                  </label>
                  <select
                    value={dishSpice}
                    onChange={(e) => setDishSpice(e.target.value as SpiceLevel | '')}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#121312] border border-[#2D302D] text-xs text-white"
                  >
                    <option value="">Not specified (Optional)</option>
                    <option value="Non-Spicy">Non-Spicy</option>
                    <option value="Mild">Mild</option>
                    <option value="Medium">Medium</option>
                    <option value="Spicy">Spicy</option>
                  </select>
                </div>

                <DishImageUploadField
                  previewUrl={dishImagePreview}
                  hasCustomImage={
                    Boolean(dishImageRef) ||
                    (dishImagePreview !== '/assets/dishes/special.jpg' &&
                      !dishImagePreview.endsWith('/special.jpg'))
                  }
                  onUploadFile={handleKitchenDishPhotoUpload}
                  onClear={() => {
                    setDishImageRef('/assets/dishes/special.jpg');
                    setDishImagePreview('/assets/dishes/special.jpg');
                  }}
                  tone="dark"
                />

                {/* Optional Plate Size Pricing (Full / Half / Quarter) */}
                <div className="rounded-xl bg-[#121312] border border-[#2D302D] p-3.5 space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-[#E5E7E3]">
                      Plate Size Prices (Optional)
                    </span>
                    <span className="text-[11px] text-[#8E938C]">Full · Half · Quarter</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-[#9B9F99] mb-1">Full Plate ₹</label>
                      <input
                        type="number"
                        min={1}
                        value={plateFull}
                        onChange={(e) => setPlateFull(e.target.value)}
                        placeholder="Optional"
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#1B1D1B] border border-[#2D302D] font-mono text-xs text-white placeholder:text-[#6B6F6A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9B9F99] mb-1">Half Plate ₹</label>
                      <input
                        type="number"
                        min={1}
                        value={plateHalf}
                        onChange={(e) => setPlateHalf(e.target.value)}
                        placeholder="Optional"
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#1B1D1B] border border-[#2D302D] font-mono text-xs text-white placeholder:text-[#6B6F6A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9B9F99] mb-1">
                        Quarter Plate ₹
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={plateQuarter}
                        onChange={(e) => setPlateQuarter(e.target.value)}
                        placeholder="Optional"
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#1B1D1B] border border-[#2D302D] font-mono text-xs text-white placeholder:text-[#6B6F6A]"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-[#838781]">
                    Leave blank for a single standard price, or enter any size prices to let guests
                    pick Full, Half, or Quarter when ordering.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#9B9F99] mb-1">
                    Short Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={dishDesc}
                    onChange={(e) => setDishDesc(e.target.value)}
                    placeholder="Key ingredients or tawa style..."
                    className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-xs text-white placeholder:text-[#6B6F6A]"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-[#D4D6D2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dishGhee}
                    onChange={(e) => setDishGhee(e.target.checked)}
                    className="w-4 h-4 accent-[#166534]"
                  />
                  Offer &ldquo;Prepared in Pure Desi Ghee (+₹20)&rdquo; option
                </label>
              </div>

              {dishError && (
                <div className="flex items-start gap-2 rounded-xl border border-[#7F1D1D] bg-[#450A0A]/60 px-3 py-2.5 text-xs text-[#FCA5A5]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{dishError}</span>
                </div>
              )}

              {dishNotice && <p className="text-xs font-medium text-[#86EFAC]">{dishNotice}</p>}

              <button
                type="submit"
                disabled={dishBusy}
                className="w-full min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#15803D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {editingDishId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {dishBusy
                  ? editingDishId
                    ? 'Saving Changes...'
                    : 'Adding...'
                  : editingDishId
                    ? 'Save Dish Changes'
                    : 'Add Dish to Live Menu'}
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <h2 className="font-display text-xl font-semibold text-white">
                  Active Kitchen Menu ({filteredKitchenMenu.length}
                  {menuCategoryFilter !== 'All' ? ` of ${activeRestaurant.menu.length}` : ''})
                </h2>
                <span className="text-xs text-[#9B9F99]">
                  {menuCategoryFilter !== 'All'
                    ? `Filtered by: ${menuCategoryFilter}`
                    : 'Edit, pause out-of-stock, or remove'}
                </span>
              </div>

              {menuListError && (
                <div className="flex items-start gap-2 rounded-xl border border-[#7F1D1D] bg-[#450A0A]/60 px-3 py-2.5 text-xs text-[#FCA5A5]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{menuListError}</span>
                </div>
              )}

              {menuListNotice && (
                <p className="text-xs font-medium text-[#86EFAC]">{menuListNotice}</p>
              )}

              <div className="divide-y divide-[#252825] max-h-[600px] overflow-y-auto pr-1">
                {filteredKitchenMenu.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#838781]">
                    No dishes found in this category. Add one on the left or switch to All Dishes.
                  </p>
                ) : (
                  filteredKitchenMenu.map((item) => {
                    const available = item.isAvailable !== false;
                    const isBeingEdited = editingDishId === item.id;
                    const isRowBusy = menuRowBusyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`py-3.5 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-xs rounded-lg transition-colors ${
                          isBeingEdited ? 'bg-[#232923] px-2.5 -mx-2.5' : ''
                        }`}
                      >
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                          <div className="pt-0.5 sm:pt-0 shrink-0">
                            <DietIcon isVeg={item.isVeg} />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-white leading-snug">{item.name}</p>
                            <p className="text-[11px] text-[#9B9F99] mt-0.5">
                              {item.category} ·{' '}
                              {item.price > 0 ? (
                                item.priceLabel ?? formatMoney(item.price, settings.currencySymbol)
                              ) : (
                                <span className="text-[#F59E0B] font-semibold">
                                  Price not set
                                </span>
                              )}
                              {item.spiceLevel ? ` · ${item.spiceLevel}` : ''} · {item.prepMinutes}m
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => handleStartEditDish(item)}
                            className={`min-h-[38px] sm:min-h-[34px] px-3 sm:px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                              isBeingEdited
                                ? 'bg-[#F3F3EF] text-[#121312]'
                                : 'bg-[#272B27] hover:bg-[#353A35] text-[#E5E7E3]'
                            }`}
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => void handleKitchenToggleAvailability(item)}
                            className={`min-h-[38px] sm:min-h-[34px] px-3 sm:px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                              available
                                ? 'bg-[#166534]/25 text-[#86EFAC]'
                                : 'bg-[#272B27] text-[#9B9F99]'
                            }`}
                          >
                            {available ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                In Stock
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3 h-3" />
                                Paused
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isRowBusy}
                            aria-label={`Remove ${item.name}`}
                            onClick={() => void handleKitchenDeleteDish(item)}
                            className="min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg flex items-center justify-center text-[#9B9F99] hover:text-[#FCA5A5] hover:bg-[#450A0A]/40 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            </div>
          </div>
        )}

        {/* ── VIEW 3: EDIT CHEF & OWNER DETAILS (ADMIN ONLY) ─────────────── */}
        {kitchenTab === 'profile' && (
          <form
            onSubmit={handleSaveKitchenProfile}
            className="max-w-2xl rounded-2xl bg-[#1B1D1B] border border-[#2D302D] p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Public Chef &amp; Owner Details
              </h2>
              <p className="text-xs text-[#9B9F99] mt-0.5">
                These details are displayed publicly on the Open Kitchen screen for customer trust.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#B6B9B4] mb-1">
                  Head of Chef (Culinary Director)
                </label>
                <input
                  type="text"
                  required
                  value={headOfChefName}
                  onChange={(e) => setHeadOfChefName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B6B9B4] mb-1">Head Chef on Duty</label>
                <input
                  type="text"
                  required
                  value={chefName}
                  onChange={(e) => setChefName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B6B9B4] mb-1">Owner Name</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B6B9B4] mb-1">Owner Contact Phone</label>
                <input
                  type="tel"
                  required
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] font-mono text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#B6B9B4] mb-1">
                Kitchen Standard / Hygiene Note
              </label>
              <input
                type="text"
                value={hygieneNote}
                onChange={(e) => setHygieneNote(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-[#B6B9B4] mb-1">Chef Specialty &amp; Bio</label>
              <input
                type="text"
                value={chefSpecialty}
                onChange={(e) => setChefSpecialty(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#121312] border border-[#2D302D] text-sm text-white"
              />
            </div>

            {profileSaved && (
              <p className="text-xs font-medium text-[#86EFAC]">
                Chef &amp; Owner details updated live.
              </p>
            )}

            <button
              type="submit"
              disabled={profileSaving}
              className="min-h-[44px] px-5 rounded-xl bg-[#166534] hover:bg-[#15803D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {profileSaving ? 'Saving...' : 'Save Kitchen Profile'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
