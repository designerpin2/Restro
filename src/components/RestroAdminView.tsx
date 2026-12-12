import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Download,
  TrendingUp,
  TrendingDown,
  Search,
  CheckCircle2,
  XCircle,
  QrCode,
  Receipt,
  UtensilsCrossed,
  IndianRupee,
  BarChart3,
  Pencil,
  Save,
  X,
  Users,
  Copy,
  Check,
  ShieldCheck,
  Sparkles,
  ExternalLink,
  Rocket,
  Smartphone,
} from 'lucide-react';
import { getRestaurantLoginUrl } from '../firebase';
import { getUpiIdError, normalizeUpiId } from '../utils/validation';
import { useRestaurantOnboardingTracker } from '../hooks/useOnboarding';
import {
  getChecklistProgress,
  ONBOARDING_CHECKLIST_STEPS,
  ONBOARDING_STAGE_MAP,
} from '../utils/onboarding';
import { formatMoney } from '../utils/format';
import { CategorySelectField } from './CategorySelectField';
import { DailySpecialsManager } from './DailySpecialsManager';
import { OrderItemListInline } from './OrderItemListInline';
import { DietIcon } from './DietIcon';
import { DishImageUploadField } from './DishImageUploadField';
import { MenuCategoriesManager } from './MenuCategoriesManager';
import { MenuPamphletScanner } from './MenuPamphletScanner';
import { QrPitchStudio } from './QrPitchStudio';
import { SalesReportPanel } from './SalesReportPanel';
import type { AddDishInput, UpdateDishInput } from '../hooks/useLiveOrders';
import type {
  AdminEmailGrant,
  AuthRole,
  ExpenseCategory,
  FulfillmentType,
  MenuItem,
  Order,
  OrderStatus,
  PlateSizePricing,
  Restaurant,
  SpiceLevel,
  StaffTitle,
  VenueSettings,
} from '../types/order';

import type { RestroAdminSubTab } from '../utils/routes';

type AdminSubTab = RestroAdminSubTab;

interface RestroAdminViewProps {
  restaurants: Restaurant[];
  activeRestaurant: Restaurant;
  orders: Order[];
  adminEmailGrants: AdminEmailGrant[];
  currentUserEmail?: string;
  canSwitchOutlets?: boolean;
  activeSubTab?: RestroAdminSubTab;
  onSubTabChange?: (tab: RestroAdminSubTab) => void;
  onSelectRestaurant: (restaurantId: string) => void;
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
  onAddAdminEmailGrant: (input: {
    email: string;
    role: AuthRole;
    restaurantId?: string;
    displayName?: string;
    staffTitle?: StaffTitle;
  }) => Promise<void>;
  onRemoveAdminEmailGrant: (email: string) => Promise<void>;
  onAddExpense: (
    restaurantId: string,
    input: { category: ExpenseCategory; description: string; amount: number }
  ) => Promise<Restaurant>;
  onDeleteExpense: (restaurantId: string, expenseId: string) => Promise<Restaurant>;
  onSimulateScan: (restaurantId: string, fulfillment: FulfillmentType, tableNumber?: string) => void;
  onConfirmOrderPayment?: (orderId: string) => Promise<Order>;
  onOpenOnboardingTracker?: (trackingCode: string) => void;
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
            return 'Your admin sign-in session expired. Please log out and sign in again.';
          }
          if (parsed.authInfo?.emailVerified === false) {
            return `Email ${email} is not verified yet. Verify your email, then sign in again.`;
          }
          return `Permission denied for ${email}${parsed.path ? ` on ${parsed.path}` : ''}. Confirm this email is assigned to this outlet in Super Admin → Outlets & Team, or log out and sign back in.`;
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

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  placed: {
    label: 'Incoming Queue',
    dotClass: 'bg-[#B91C1C]',
    badgeClass: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  },
  preparing: {
    label: 'Preparing',
    dotClass: 'bg-[#D97706]',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
  ready: {
    label: 'Ready to Pick',
    dotClass: 'bg-[#166534]',
    badgeClass: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  },
  completed: {
    label: 'Order Complete',
    dotClass: 'bg-[#141413]',
    badgeClass: 'bg-[#F2F2EE] text-[#141413] border-[#D6D6CF]',
  },
  cancelled: {
    label: 'Cancelled',
    dotClass: 'bg-[#991B1B]',
    badgeClass: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
};

const ORDER_FILTER_OPTIONS: { key: 'all' | OrderStatus; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'placed', label: 'Incoming Queue' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready to Pick' },
  { key: 'completed', label: 'Order Complete' },
  { key: 'cancelled', label: 'Cancelled' },
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Raw Ingredients',
  'Staff Wages',
  'Gas & Utilities',
  'Packaging',
  'Rent & Misc',
];

export function RestroAdminView({
  restaurants,
  activeRestaurant,
  orders,
  adminEmailGrants,
  currentUserEmail,
  canSwitchOutlets = false,
  activeSubTab,
  onSubTabChange,
  onSelectRestaurant,
  onUpdateRestaurant,
  onUploadDishImage,
  onAddDish,
  onAddBulkDishes,
  onUpdateDish,
  onDeleteDish,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
  onAddAdminEmailGrant,
  onRemoveAdminEmailGrant,
  onAddExpense,
  onDeleteExpense,
  onSimulateScan,
  onConfirmOrderPayment,
  onOpenOnboardingTracker,
}: RestroAdminViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<AdminSubTab>('pnl');
  const subTab: AdminSubTab = activeSubTab ?? internalSubTab;
  const setSubTab = (next: AdminSubTab) => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
  };
  const onboardingTracker = useRestaurantOnboardingTracker(activeRestaurant.id, true);
  const [dismissedLiveOnboardingBanner, setDismissedLiveOnboardingBanner] = useState(false);

  // Direct UPI ID settings (0% fee checkout QR)
  const [upiIdInput, setUpiIdInput] = useState(activeRestaurant.upiId ?? '');
  const [upiPayeeInput, setUpiPayeeInput] = useState(
    activeRestaurant.upiPayeeName ?? activeRestaurant.name
  );
  const [upiSaving, setUpiSaving] = useState(false);
  const [upiNotice, setUpiNotice] = useState<string | null>(null);
  const [upiError, setUpiError] = useState<string | null>(null);
  const [confirmingPayId, setConfirmingPayId] = useState<string | null>(null);
  const [orderPayNotice, setOrderPayNotice] = useState<string | null>(null);
  const [orderPayError, setOrderPayError] = useState<string | null>(null);

  useEffect(() => {
    setUpiIdInput(activeRestaurant.upiId ?? '');
    setUpiPayeeInput(activeRestaurant.upiPayeeName ?? activeRestaurant.name);
    setUpiNotice(null);
    setUpiError(null);
  }, [activeRestaurant.id, activeRestaurant.upiId, activeRestaurant.upiPayeeName, activeRestaurant.name]);

  const handleSaveDirectUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpiError(null);
    setUpiNotice(null);
    const cleanedUpi = normalizeUpiId(upiIdInput);
    const err = getUpiIdError(cleanedUpi, false);
    if (err) {
      setUpiError(err);
      return;
    }
    setUpiSaving(true);
    try {
      await onUpdateRestaurant(activeRestaurant.id, {
        upiId: cleanedUpi,
        upiPayeeName: upiPayeeInput.trim() || activeRestaurant.name,
      });
      setUpiNotice(
        cleanedUpi
          ? `Direct UPI active (${cleanedUpi}). Customers now get an exact-amount UPI QR at checkout.`
          : 'Direct UPI ID cleared.'
      );
      window.setTimeout(() => setUpiNotice(null), 5000);
    } catch (saveErr) {
      setUpiError(extractReadableError(saveErr, 'Could not save UPI settings. Please try again.'));
    } finally {
      setUpiSaving(false);
    }
  };

  const handleConfirmOrderPaid = async (ord: Order) => {
    if (!onConfirmOrderPayment || confirmingPayId === ord.id) return;
    setConfirmingPayId(ord.id);
    setOrderPayError(null);
    try {
      await onConfirmOrderPayment(ord.id);
      setOrderPayNotice(
        `Order #${ord.tokenNumber} marked Paid (${formatMoney(ord.total, activeRestaurant.currencySymbol)}).`
      );
      window.setTimeout(() => setOrderPayNotice(null), 4000);
    } catch (err) {
      setOrderPayError(extractReadableError(err, 'Could not confirm payment. Please try again.'));
    } finally {
      setConfirmingPayId(null);
    }
  };

  // Expense form state
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Raw Ingredients');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expBusy, setExpBusy] = useState(false);

  // Add / Edit dish form state
  const dishFormRef = useRef<HTMLFormElement | null>(null);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState('Omelette');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCost, setDishCost] = useState('');
  const [dishPrep, setDishPrep] = useState('10');
  const [dishSpice, setDishSpice] = useState<SpiceLevel | ''>('');
  const [plateFull, setPlateFull] = useState('');
  const [plateHalf, setPlateHalf] = useState('');
  const [plateQuarter, setPlateQuarter] = useState('');
  const [dishIsVeg, setDishIsVeg] = useState(true);
  const [dishGhee, setDishGhee] = useState(true);
  const [dishImageRef, setDishImageRef] = useState('');
  const [dishImagePreview, setDishImagePreview] = useState('/assets/dishes/special.jpg');
  const [dishDesc, setDishDesc] = useState('');
  const [dishBusy, setDishBusy] = useState(false);
  const [dishNotice, setDishNotice] = useState<string | null>(null);
  const [dishError, setDishError] = useState<string | null>(null);
  const [menuRowBusyId, setMenuRowBusyId] = useState<string | null>(null);
  const [menuListError, setMenuListError] = useState<string | null>(null);
  const [menuListNotice, setMenuListNotice] = useState<string | null>(null);

  // Multi-Chef / Kitchen Team access state
  const [teamEmail, setTeamEmail] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teamTitle, setTeamTitle] = useState<StaffTitle>('Kitchen Chef');
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamNotice, setTeamNotice] = useState<string | null>(null);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [copiedLoginLink, setCopiedLoginLink] = useState(false);

  // Filters
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');

  const existingCategories = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const addUnique = (val?: string) => {
      const cleaned = (val ?? '').trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(cleaned);
    };
    (activeRestaurant.customCategories ?? []).forEach(addUnique);
    activeRestaurant.menu.forEach((m) => addUnique(m.category));
    return out;
  }, [activeRestaurant.customCategories, activeRestaurant.menu]);

  const outletTeamGrants = useMemo(
    () =>
      adminEmailGrants.filter(
        (g) => g.role === 'restro_admin' && g.restaurantId === activeRestaurant.id
      ),
    [adminEmailGrants, activeRestaurant.id]
  );

  const partnerLoginUrl = useMemo(
    () =>
      getRestaurantLoginUrl(
        activeRestaurant.customUrl,
        activeRestaurant.id,
        activeRestaurant.username
      ),
    [activeRestaurant.customUrl, activeRestaurant.id, activeRestaurant.username]
  );

  const restaurantOrders = useMemo(
    () => orders.filter((o) => o.restaurantId === activeRestaurant.id),
    [orders, activeRestaurant.id]
  );

  const todayOrders = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return restaurantOrders.filter(
      (o) => o.status !== 'cancelled' && new Date(o.createdAt).getTime() >= start.getTime()
    );
  }, [restaurantOrders]);

  const todayExpenses = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return activeRestaurant.expenses.filter(
      (e) => new Date(e.createdAt).getTime() >= start.getTime()
    );
  }, [activeRestaurant.expenses]);

  // P&L calculations for the day
  const pnl = useMemo(() => {
    const grossRevenue = todayOrders.reduce((sum, o) => sum + o.total, 0);
    const dishCostOfGoods = todayOrders.reduce(
      (sum, o) => sum + (o.estimatedCost || Math.round(o.total * 0.4)),
      0
    );
    const operatingExpenses = todayExpenses.reduce((sum, e) => sum + e.amount, 0);
    const totalCosts = dishCostOfGoods + operatingExpenses;
    const netProfit = grossRevenue - totalCosts;
    const marginPct = grossRevenue > 0 ? Math.round((netProfit / grossRevenue) * 100) : 0;
    const avgOrderValue =
      todayOrders.length > 0 ? Math.round(grossRevenue / todayOrders.length) : 0;

    const upiSales = todayOrders
      .filter((o) => o.paymentMethod === 'upi')
      .reduce((s, o) => s + o.total, 0);
    const cardSales = todayOrders
      .filter((o) => o.paymentMethod === 'card')
      .reduce((s, o) => s + o.total, 0);
    const counterSales = todayOrders
      .filter((o) => o.paymentMethod === 'counter')
      .reduce((s, o) => s + o.total, 0);

    const dishSalesMap = new Map<string, { name: string; qty: number; revenue: number; isVeg: boolean }>();
    todayOrders.forEach((o) => {
      o.items.forEach((item) => {
        const prev = dishSalesMap.get(item.name) ?? {
          name: item.name,
          qty: 0,
          revenue: 0,
          isVeg: item.isVeg,
        };
        prev.qty += item.quantity;
        prev.revenue += item.unitPrice * item.quantity;
        dishSalesMap.set(item.name, prev);
      });
    });
    const topDishes = Array.from(dishSalesMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    return {
      grossRevenue,
      dishCostOfGoods,
      operatingExpenses,
      totalCosts,
      netProfit,
      marginPct,
      avgOrderValue,
      upiSales,
      cardSales,
      counterSales,
      topDishes,
    };
  }, [todayOrders, todayExpenses]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return activeRestaurant.menu.filter((item) => {
      const matchesCat =
        menuCategoryFilter === 'All' ||
        item.category.toLowerCase() === menuCategoryFilter.toLowerCase();
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [activeRestaurant.menu, menuSearch, menuCategoryFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return restaurantOrders.filter((ord) => {
      const matchStatus = orderStatusFilter === 'all' || ord.status === orderStatusFilter;
      const matchQuery =
        !q ||
        ord.customerName.toLowerCase().includes(q) ||
        ord.customerPhone.toLowerCase().includes(q) ||
        String(ord.tokenNumber).includes(q);
      return matchStatus && matchQuery;
    });
  }, [restaurantOrders, orderStatusFilter, orderSearch]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    setExpBusy(true);
    try {
      await onAddExpense(activeRestaurant.id, {
        category: expCategory,
        description: expDesc.trim() || expCategory,
        amount,
      });
      setExpDesc('');
      setExpAmount('');
    } finally {
      setExpBusy(false);
    }
  };

  const resetDishForm = () => {
    setEditingDishId(null);
    setDishName('');
    setDishCategory(existingCategories[0] || 'Omelette');
    setDishPrice('');
    setDishCost('');
    setDishPrep('10');
    setDishSpice('');
    setPlateFull('');
    setPlateHalf('');
    setPlateQuarter('');
    setDishIsVeg(true);
    setDishGhee(true);
    setDishImageRef('');
    setDishImagePreview('/assets/dishes/special.jpg');
    setDishDesc('');
  };

  const startEditDish = (item: MenuItem) => {
    setEditingDishId(item.id);
    setDishName(item.name);
    setDishCategory(item.category);
    setDishPrice(String(item.price));
    setDishCost(item.costPrice ? String(item.costPrice) : '');
    setDishPrep(String(item.prepMinutes));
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
    setDishDesc(item.description);
    setDishNotice(null);
    setDishError(null);
    dishFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleDishAvailability = async (item: MenuItem) => {
    const nextAvailable = item.isAvailable === false;
    setMenuRowBusyId(item.id);
    setMenuListError(null);
    setMenuListNotice(null);
    try {
      await onUpdateDish(activeRestaurant.id, item.id, { isAvailable: nextAvailable });
      setMenuListNotice(
        `"${item.name}" marked ${nextAvailable ? 'In Stock' : 'Paused'}.`
      );
      window.setTimeout(() => setMenuListNotice(null), 2800);
    } catch (err) {
      setMenuListError(
        extractReadableError(err, `Could not update availability for "${item.name}".`)
      );
    } finally {
      setMenuRowBusyId(null);
    }
  };

  const handleDeleteDishItem = async (item: MenuItem) => {
    setMenuRowBusyId(item.id);
    setMenuListError(null);
    setMenuListNotice(null);
    try {
      if (editingDishId === item.id) resetDishForm();
      await onDeleteDish(activeRestaurant.id, item.id);
      setMenuListNotice(`Deleted "${item.name}" from the live menu.`);
      window.setTimeout(() => setMenuListNotice(null), 2800);
    } catch (err) {
      setMenuListError(extractReadableError(err, `Could not delete "${item.name}".`));
    } finally {
      setMenuRowBusyId(null);
    }
  };

  const handleUploadDishPhoto = async (file: File) => {
    const imageRef = await onUploadDishImage(activeRestaurant.id, file);
    const previewDataUrl = URL.createObjectURL(file);
    setDishImageRef(imageRef);
    setDishImagePreview(previewDataUrl);
    return { imageRef, previewDataUrl };
  };

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamEmail.trim()) return;
    setTeamBusy(true);
    setTeamError(null);
    setTeamNotice(null);
    try {
      await onAddAdminEmailGrant({
        email: teamEmail.trim(),
        role: 'restro_admin',
        restaurantId: activeRestaurant.id,
        displayName: teamName.trim() || undefined,
        staffTitle: teamTitle,
      });
      setTeamNotice(
        `Added ${teamEmail.trim().toLowerCase()} as ${teamTitle} for ${activeRestaurant.name}. They can now log in via Password or Email OTP.`
      );
      setTeamEmail('');
      setTeamName('');
      window.setTimeout(() => setTeamNotice(null), 5000);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Could not add kitchen staff member.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleRemoveTeamMember = async (email: string) => {
    setTeamError(null);
    setTeamNotice(null);
    try {
      await onRemoveAdminEmailGrant(email);
      setTeamNotice(`Removed ${email} from ${activeRestaurant.name}'s team.`);
      window.setTimeout(() => setTeamNotice(null), 4000);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Could not remove team member.');
    }
  };

  const handleCopyPartnerLogin = async () => {
    try {
      await navigator.clipboard.writeText(partnerLoginUrl);
      setCopiedLoginLink(true);
      window.setTimeout(() => setCopiedLoginLink(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const buildPlateSizesInput = (): PlateSizePricing | undefined => {
    const f = Number(plateFull);
    const h = Number(plateHalf);
    const q = Number(plateQuarter);
    const sizes: PlateSizePricing = {};
    if (Number.isFinite(f) && f > 0) sizes.full = Math.round(f);
    if (Number.isFinite(h) && h > 0) sizes.half = Math.round(h);
    if (Number.isFinite(q) && q > 0) sizes.quarter = Math.round(q);
    return Object.keys(sizes).length > 0 ? sizes : undefined;
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const plateSizes = buildPlateSizesInput();
    const rawPrice = Number(dishPrice);
    const fallbackSizePrice = plateSizes
      ? Math.min(...Object.values(plateSizes).filter((v): v is number => typeof v === 'number' && v > 0))
      : NaN;
    const price = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : fallbackSizePrice;
    if (!dishName.trim() || !Number.isFinite(price) || price <= 0) return;

    setDishBusy(true);
    setDishNotice(null);
    setDishError(null);
    try {
      const costVal = Number(dishCost);
      const resolvedCost =
        Number.isFinite(costVal) && costVal > 0 ? costVal : Math.round(price * 0.4);
      const prepMinutes = Math.max(1, Math.round(Number(dishPrep) || 10));

      if (editingDishId) {
        await onUpdateDish(activeRestaurant.id, editingDishId, {
          name: dishName.trim(),
          category: dishCategory.trim() || 'Specials',
          description:
            dishDesc.trim() || 'Freshly prepared to order in our hygienic kitchen.',
          price,
          costPrice: resolvedCost,
          plateSizes: plateSizes ?? null,
          prepMinutes,
          spiceLevel: dishSpice || null,
          isVeg: dishIsVeg,
          image: dishImageRef || undefined,
          includeDesiGheeOption: dishGhee,
        });
        setDishNotice(`Updated "${dishName.trim()}" live on ${activeRestaurant.name}'s menu.`);
        resetDishForm();
      } else {
        await onAddDish(activeRestaurant.id, {
          name: dishName.trim(),
          category: dishCategory.trim() || 'Specials',
          description:
            dishDesc.trim() || 'Freshly prepared to order in our hygienic kitchen.',
          price,
          costPrice: resolvedCost,
          prepMinutes,
          spiceLevel: dishSpice || undefined,
          plateSizes,
          isVeg: dishIsVeg,
          image: dishImageRef || '/assets/dishes/special.jpg',
          includeDesiGheeOption: dishGhee,
        });
        setDishNotice(`Added "${dishName.trim()}" live to ${activeRestaurant.name}'s menu.`);
        resetDishForm();
      }
      window.setTimeout(() => setDishNotice(null), 3500);
    } catch (err) {
      setDishError(
        extractReadableError(
          err,
          editingDishId ? 'Could not save dish changes.' : 'Could not publish dish.'
        )
      );
    } finally {
      setDishBusy(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Token',
      'Time',
      'Customer',
      'Phone',
      'Mode',
      'Status',
      'Payment',
      'Items',
      'Revenue (INR)',
      'Est. Food Cost (INR)',
      'Est. Gross Profit (INR)',
    ];
    const rows = restaurantOrders.map((o) => {
      const cost = o.estimatedCost || Math.round(o.total * 0.4);
      return [
        `#${o.tokenNumber}`,
        new Date(o.createdAt).toLocaleString('en-IN'),
        `"${o.customerName.replace(/"/g, '""')}"`,
        `"${o.customerPhone}"`,
        o.fulfillmentType === 'dine_in' ? `Table ${o.tableNumber ?? ''}` : o.fulfillmentType,
        o.status,
        o.paymentMethod.toUpperCase(),
        `"${o.items.map((i) => `${i.quantity}x ${i.name}`).join('; ').replace(/"/g, '""')}"`,
        o.total,
        cost,
        o.total - cost,
      ].join(',');
    });
    const summaryRows = [
      '',
      `Total Revenue (INR),${pnl.grossRevenue}`,
      `Food COGS (INR),${pnl.dishCostOfGoods}`,
      `Operating Expenses (INR),${pnl.operatingExpenses}`,
      `Net Profit / Loss (INR),${pnl.netProfit}`,
    ];
    const csv = [header.join(','), ...rows, ...summaryRows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeRestaurant.id}-daily-pnl.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const qrSettingsAdapter: VenueSettings = {
    venueName: activeRestaurant.name,
    venueSubtitle: activeRestaurant.subtitle,
    venueMode: activeRestaurant.venueMode,
    currencySymbol: activeRestaurant.currencySymbol,
    taxRate: activeRestaurant.taxRate,
    estimatedPrepMinutes: activeRestaurant.estimatedPrepMinutes,
    address: activeRestaurant.address,
    phoneNumbers: activeRestaurant.phoneNumbers,
  };

  const currency = activeRestaurant.currencySymbol;
  const isProfit = pnl.netProfit >= 0;

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6 pb-28 lg:pb-12">
      {/* Workspace Header & Restaurant Selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E5E5E0] no-print">
        <div>
          <p className="text-xs font-medium text-[#575752]">
            Restro Admin · Menu, Order History &amp; Daily P&amp;L
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
            {activeRestaurant.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {canSwitchOutlets && restaurants.length > 1 && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <label htmlFor="restro-admin-select" className="text-xs font-medium text-[#575752] shrink-0">
                Active Outlet
              </label>
              <select
                id="restro-admin-select"
                value={activeRestaurant.id}
                onChange={(e) => onSelectRestaurant(e.target.value)}
                className="flex-1 sm:flex-initial min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-white text-sm font-semibold text-[#141413] focus:border-[#166534] focus:outline-none"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[42px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F2F2EE] text-xs font-semibold text-[#141413] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer w-full sm:w-auto"
          >
            <Download className="w-4 h-4" />
            Export All CSV
          </button>
        </div>
      </div>

      {/* Live Onboarding Progress Strip (shown to outlet admin while onboarding is in progress) */}
      {onboardingTracker &&
        onboardingTracker.stage !== 'dropped' &&
        !(onboardingTracker.stage === 'live' && dismissedLiveOnboardingBanner) && (() => {
          const progress = getChecklistProgress(onboardingTracker.checklist);
          const stageMeta = ONBOARDING_STAGE_MAP[onboardingTracker.stage];
          const isLive = onboardingTracker.stage === 'live';
          return (
            <div
              className={`no-print rounded-2xl border p-4 sm:p-5 space-y-3 ${
                isLive
                  ? 'border-[#86EFAC] bg-[#F0FDF4]'
                  : 'border-[#FED7AA] bg-[#FFF7ED]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#141413]">
                      <Rocket
                        className={`w-4 h-4 ${isLive ? 'text-[#166534]' : 'text-[#EA580C]'}`}
                      />
                      {isLive
                        ? 'Onboarding Complete — Outlet Live on kasaqr.in!'
                        : `KasaQR Onboarding Progress · ${progress.percent}%`}
                    </span>
                    {stageMeta && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${stageMeta.badgeClass}`}
                      >
                        {stageMeta.customerLabel}
                      </span>
                    )}
                  </div>
                  {onboardingTracker.publicNote && (
                    <p className="text-xs text-[#4A423B]">{onboardingTracker.publicNote}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onOpenOnboardingTracker && (
                    <button
                      type="button"
                      onClick={() => onOpenOnboardingTracker(onboardingTracker.trackingCode)}
                      className="min-h-[36px] px-3 rounded-lg bg-white border border-[#E5E5E0] hover:border-[#166534] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      View Full Tracker
                      <ExternalLink className="w-3.5 h-3.5 text-[#166534]" />
                    </button>
                  )}
                  {isLive && (
                    <button
                      type="button"
                      onClick={() => setDismissedLiveOnboardingBanner(true)}
                      className="w-8 h-8 rounded-lg hover:bg-white/70 flex items-center justify-center text-[#575752] cursor-pointer"
                      aria-label="Dismiss onboarding notice"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="h-2 rounded-full bg-white/90 overflow-hidden border border-[#E5E5E0]">
                <div
                  className={`h-full rounded-full transition-all ${
                    isLive ? 'bg-[#166534]' : 'bg-[#EA580C]'
                  }`}
                  style={{ width: `${Math.max(8, progress.percent)}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ONBOARDING_CHECKLIST_STEPS.map((step) => {
                  const done = Boolean(onboardingTracker.checklist[step.key]);
                  return (
                    <span
                      key={step.key}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium ${
                        done
                          ? 'bg-white border-[#BBF7D0] text-[#166534]'
                          : 'bg-white/70 border-[#E5E5E0] text-[#6B6B65]'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${done ? 'text-[#166534]' : 'text-[#C5C5BD]'}`}
                      />
                      {step.title}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })()}

      {/* Sub-navigation Tabs */}
      <div className="no-print flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-[#ECECE7] w-full sm:w-fit max-w-full">
        {(
          [
            { id: 'pnl', label: 'Daily P&L', icon: IndianRupee },
            { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
            { id: 'menu', label: `Menu (${activeRestaurant.menu.length})`, icon: UtensilsCrossed },
            { id: 'specials', label: 'Daily Specials', icon: Sparkles },
            { id: 'orders', label: `Order History (${restaurantOrders.length})`, icon: Receipt },
            { id: 'team', label: `Team & Chefs (${outletTeamGrants.length})`, icon: Users },
            { id: 'qr', label: 'QR Stickers', icon: QrCode },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[40px] px-3.5 sm:px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-white text-[#141413] shadow-xs' : 'text-[#575752] hover:text-[#141413]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── SUB-TAB 1: DAILY P&L & ANALYTICS ───────────────────────────── */}
      {subTab === 'pnl' && (
        <div className="space-y-6">
          {/* 4-Column Financial KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">Today&apos;s Revenue</p>
              <p className="mt-1.5 sm:mt-2 font-mono tabular-nums text-lg sm:text-3xl font-semibold text-[#141413] truncate">
                {formatMoney(pnl.grossRevenue, currency)}
              </p>
              <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-[#575752] font-mono tabular-nums truncate">
                {todayOrders.length} orders · Avg {formatMoney(pnl.avgOrderValue, currency)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">Dish Food Cost</p>
              <p className="mt-1.5 sm:mt-2 font-mono tabular-nums text-lg sm:text-3xl font-semibold text-[#141413] truncate">
                {formatMoney(pnl.dishCostOfGoods, currency)}
              </p>
              <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-[#575752]">
                Per-dish recipe COGS
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">Daily Expenses</p>
              <p className="mt-1.5 sm:mt-2 font-mono tabular-nums text-lg sm:text-3xl font-semibold text-[#B45309] truncate">
                {formatMoney(pnl.operatingExpenses, currency)}
              </p>
              <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-[#575752] font-mono tabular-nums">
                {todayExpenses.length} entries today
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">
                {isProfit ? 'Today Net Profit' : 'Today Net Loss'}
              </p>
              <p
                className={`mt-1.5 sm:mt-2 font-mono tabular-nums text-lg sm:text-3xl font-semibold flex items-center gap-1 sm:gap-2 truncate ${
                  isProfit ? 'text-[#166534]' : 'text-[#B91C1C]'
                }`}
              >
                {isProfit ? (
                  <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                ) : (
                  <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                )}
                <span className="truncate">{formatMoney(pnl.netProfit, currency)}</span>
              </p>
              <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-[#575752] font-mono tabular-nums truncate">
                {pnl.marginPct}% net margin
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Daily Expense Logger for Real P&L */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#141413]">
                  Daily Expenses Ledger
                </h2>
                <p className="text-xs text-[#6B6B65] mt-0.5">
                  Log raw material purchases, LPG gas, staff wages, or packaging to calculate real
                  profit &amp; loss for the day.
                </p>
              </div>

              <form
                onSubmit={handleAddExpense}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-5 border-b border-[#ECECE7]"
              >
                <select
                  aria-label="Expense category"
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                  className="sm:col-span-4 min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-medium text-[#141413]"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="e.g. Eggs tray, Desi ghee tin..."
                  className="sm:col-span-4 min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413]"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="Amount (₹)"
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs text-[#141413]"
                />
                <button
                  type="submit"
                  disabled={expBusy}
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>

              {activeRestaurant.expenses.length === 0 ? (
                <p className="text-xs text-[#6B6B65] py-4 text-center">
                  No daily expenses logged yet. Add today&apos;s raw material or gas costs above.
                </p>
              ) : (
                <div className="divide-y divide-[#ECECE7]">
                  {activeRestaurant.expenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#141413] truncate">{exp.description}</p>
                        <p className="text-xs text-[#6B6B65]">
                          {exp.category} ·{' '}
                          {new Date(exp.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono tabular-nums font-semibold text-[#141413]">
                          {formatMoney(exp.amount, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(activeRestaurant.id, exp.id)}
                          aria-label={`Remove expense ${exp.description}`}
                          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#6B6B65] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Payment Split & Top Selling Dishes */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#141413]">
                  Payment Mode Split
                </h2>
                <div className="space-y-3 text-xs">
                  {[
                    { label: 'UPI (GPay / PhonePe / Paytm)', value: pnl.upiSales },
                    { label: 'Card Checkout', value: pnl.cardSales },
                    { label: 'Cash / Pay at Counter', value: pnl.counterSales },
                  ].map((row) => {
                    const pct =
                      pnl.grossRevenue > 0 ? Math.round((row.value / pnl.grossRevenue) * 100) : 0;
                    return (
                      <div key={row.label} className="space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-[#575752]">{row.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-[#141413]">
                            {formatMoney(row.value, currency)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F2F2EE] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#166534]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Direct UPI ID Setup (0% Gateway Fee) */}
              <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#141413] inline-flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-[#166534]" />
                      Direct UPI Collection (0% Fee)
                    </h2>
                    <p className="text-xs text-[#6B6B65] mt-0.5">
                      Guests get a dynamic exact-amount UPI QR at checkout and pay directly to your UPI ID.
                    </p>
                  </div>
                  {activeRestaurant.upiId && (
                    <span className="shrink-0 text-[11px] font-semibold text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 rounded-lg">
                      Active
                    </span>
                  )}
                </div>

                <form onSubmit={handleSaveDirectUpi} className="space-y-3">
                  <div>
                    <label
                      htmlFor="restro-upi-id"
                      className="block text-xs font-medium text-[#575752] mb-1"
                    >
                      Outlet UPI ID (VPA)
                    </label>
                    <input
                      id="restro-upi-id"
                      type="text"
                      value={upiIdInput}
                      onChange={(e) => setUpiIdInput(e.target.value)}
                      placeholder="e.g. panditdhaba@okaxis or 9876543210@ybl"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="restro-upi-payee"
                      className="block text-xs font-medium text-[#575752] mb-1"
                    >
                      UPI Payee / Account Holder Name
                    </label>
                    <input
                      id="restro-upi-payee"
                      type="text"
                      value={upiPayeeInput}
                      onChange={(e) => setUpiPayeeInput(e.target.value)}
                      placeholder={`e.g. ${activeRestaurant.name}`}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                    />
                  </div>

                  {upiError && (
                    <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                      {upiError}
                    </p>
                  )}
                  {upiNotice && (
                    <p className="text-xs text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">
                      {upiNotice}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={upiSaving}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {upiSaving ? 'Saving UPI ID...' : 'Save Direct UPI Settings'}
                  </button>
                </form>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#141413]">
                  Top Selling Dishes Today
                </h2>
                {pnl.topDishes.length === 0 ? (
                  <p className="text-xs text-[#6B6B65]">
                    Place an order to see dish-wise revenue performance.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECECE7]">
                    {pnl.topDishes.map((dish) => (
                      <div
                        key={dish.name}
                        className="py-2.5 first:pt-0 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <DietIcon isVeg={dish.isVeg} />
                          <span className="font-medium text-[#141413] truncate">{dish.name}</span>
                        </div>
                        <div className="font-mono tabular-nums text-right shrink-0">
                          <span className="text-[#6B6B65] mr-2">{dish.qty} sold</span>
                          <span className="font-semibold text-[#141413]">
                            {formatMoney(dish.revenue, currency)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-TAB 1B: MULTI-PERIOD SALES REPORTS & CUSTOMER HISTORY ──── */}
      {subTab === 'reports' && (
        <SalesReportPanel
          title={`${activeRestaurant.name} Sales Report`}
          subtitle="Day, Week, Month, Quarter, and Year-wise revenue, net profit, and customer history"
          orders={restaurantOrders}
          expenses={activeRestaurant.expenses}
          currencySymbol={currency}
          showRestaurantColumn={false}
          exportFilePrefix={activeRestaurant.id}
        />
      )}

      {/* ── SUB-TAB 2: MENU BUILDER (PAMPHLET SCANNER + CATEGORIES + ADD / EDIT) ── */}
      {subTab === 'menu' && (
        <div className="space-y-6">
          <MenuPamphletScanner
            restaurantName={activeRestaurant.name}
            existingCategories={existingCategories}
            onImportDishes={(items) => onAddBulkDishes(activeRestaurant.id, items)}
            tone="light"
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
            tone="light"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add / Edit Dish Form */}
          <form
            ref={dishFormRef}
            onSubmit={handleSaveDish}
            className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#141413]">
                  {editingDishId ? 'Edit Dish' : 'Add New Dish'}
                </h2>
                <p className="text-xs text-[#6B6B65] mt-0.5">
                  {editingDishId
                    ? `Updating item live on ${activeRestaurant.name}'s QR menu.`
                    : `Publishes instantly to ${activeRestaurant.name}'s live QR menu.`}
                </p>
              </div>
              {editingDishId && (
                <button
                  type="button"
                  onClick={resetDishForm}
                  className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] text-xs font-semibold text-[#575752] hover:text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
              )}
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">Dish name</label>
                <input
                  type="text"
                  required
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder="e.g. Paneer Butter Masala Roll"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <CategorySelectField
                  value={dishCategory}
                  onChange={setDishCategory}
                  existingCategories={existingCategories}
                  tone="light"
                />
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Dietary Type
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
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required={!plateFull && !plateHalf && !plateQuarter}
                    value={dishPrice}
                    onChange={(e) => setDishPrice(e.target.value)}
                    placeholder="140"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Cost (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={dishCost}
                    onChange={(e) => setDishCost(e.target.value)}
                    placeholder="55"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Cook (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={dishPrep}
                    onChange={(e) => setDishPrep(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-sm text-[#141413]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">
                  Spicy Level <span className="text-[#8E8E87]">(optional)</span>
                </label>
                <select
                  value={dishSpice}
                  onChange={(e) => setDishSpice(e.target.value as SpiceLevel | '')}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-medium text-[#141413]"
                >
                  <option value="">Not specified</option>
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
                onUploadFile={handleUploadDishPhoto}
                onClear={() => {
                  setDishImageRef('/assets/dishes/special.jpg');
                  setDishImagePreview('/assets/dishes/special.jpg');
                }}
                tone="light"
              />

              <div className="rounded-xl border border-[#ECECE7] bg-[#FAF9F7] p-3 space-y-2">
                <p className="text-xs font-medium text-[#575752]">
                  Plate Size Prices <span className="text-[#8E8E87]">(optional · ₹)</span>
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#6B6B65] mb-1">Full</label>
                    <input
                      type="number"
                      min={1}
                      value={plateFull}
                      onChange={(e) => setPlateFull(e.target.value)}
                      placeholder="e.g. 240"
                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white font-mono text-xs text-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6B6B65] mb-1">Half</label>
                    <input
                      type="number"
                      min={1}
                      value={plateHalf}
                      onChange={(e) => setPlateHalf(e.target.value)}
                      placeholder="e.g. 140"
                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white font-mono text-xs text-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6B6B65] mb-1">Quarter</label>
                    <input
                      type="number"
                      min={1}
                      value={plateQuarter}
                      onChange={(e) => setPlateQuarter(e.target.value)}
                      placeholder="e.g. 80"
                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white font-mono text-xs text-[#141413]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">
                  Short description
                </label>
                <input
                  type="text"
                  value={dishDesc}
                  onChange={(e) => setDishDesc(e.target.value)}
                  placeholder="Key ingredients and style..."
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#141413] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishGhee}
                  onChange={(e) => setDishGhee(e.target.checked)}
                  className="w-4 h-4 accent-[#166534]"
                />
                Offer &ldquo;Prepared in Pure Desi Ghee (+₹20)&rdquo; customization
              </label>
            </div>

            {dishError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]"
              >
                {dishError}
              </div>
            )}
            {dishNotice && <p className="text-xs font-medium text-[#166534]">{dishNotice}</p>}

            <button
              type="submit"
              disabled={dishBusy}
              className="w-full min-h-[46px] rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {editingDishId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {dishBusy
                ? editingDishId
                  ? 'Saving Changes...'
                  : 'Publishing Dish...'
                : editingDishId
                  ? 'Save Dish Changes'
                  : 'Add Dish to Live Menu'}
            </button>
          </form>

          {/* Existing Menu List */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#141413]">
                  Live Menu Items ({filteredMenu.length}
                  {menuCategoryFilter !== 'All' ? ` in ${menuCategoryFilter}` : ''})
                </h2>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Filter dishes..."
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs"
                />
              </div>
            </div>

            {menuListError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]"
              >
                {menuListError}
              </div>
            )}
            {menuListNotice && (
              <p className="text-xs font-medium text-[#166534]">{menuListNotice}</p>
            )}

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#ECECE7]">
              {filteredMenu.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6B6B65]">
                  No dishes match this filter.
                </p>
              ) : (
                filteredMenu.map((item) => {
                  const available = item.isAvailable !== false;
                  const cost = item.costPrice || Math.round(item.price * 0.4);
                  const margin = item.price - cost;
                  const isRowBusy = menuRowBusyId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`py-3.5 space-y-3 ${
                        editingDishId === item.id ? 'bg-[#166534]/5 -mx-2 px-2 rounded-xl' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <img
                          src={item.image || '/assets/dishes/special.jpg'}
                          alt={item.name}
                          className="h-12 w-12 rounded-xl object-cover border border-[#E5E5E0] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <DietIcon isVeg={item.isVeg} />
                            <p className="font-semibold text-sm text-[#141413] leading-snug truncate">
                              {item.name}
                            </p>
                          </div>
                          <p className="text-[11px] text-[#6B6B65] mt-0.5">
                            {item.category}
                            {item.spiceLevel ? ` · ${item.spiceLevel}` : ''} · {item.prepMinutes} min
                          </p>
                          <div className="mt-1 flex items-center gap-2 font-mono tabular-nums text-xs">
                            {item.price > 0 ? (
                              <>
                                <span className="font-semibold text-[#141413]">
                                  {item.priceLabel || formatMoney(item.price, currency)}
                                </span>
                                <span className="text-[#6B6B65]">
                                  Cost {formatMoney(cost, currency)}
                                </span>
                                <span className="text-[#166534] font-medium">
                                  +{formatMoney(margin, currency)}
                                </span>
                              </>
                            ) : (
                              <span className="font-sans font-semibold text-[#B45309]">
                                Price not set · Tap Edit to set price
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => startEditDish(item)}
                          aria-label={`Edit ${item.name}`}
                          className="flex-1 min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#F2F2EE] disabled:opacity-50 text-xs font-semibold text-[#141413] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => void handleToggleDishAvailability(item)}
                          className={`flex-1 min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer ${
                            available
                              ? 'bg-[#166534]/10 text-[#166534]'
                              : 'bg-[#ECECE7] text-[#6B6B65]'
                          }`}
                        >
                          {available ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {isRowBusy ? 'Saving...' : 'In Stock'}
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              {isRowBusy ? 'Saving...' : 'Paused'}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => void handleDeleteDishItem(item)}
                          aria-label={`Delete ${item.name}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-[#E5E5E0] flex items-center justify-center text-[#8E8E87] hover:text-[#B91C1C] disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E5E0] text-[#6B6B65]">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Dish</th>
                    <th className="py-2.5 px-2 font-medium text-right">Price</th>
                    <th className="py-2.5 px-2 font-medium text-right">Cost</th>
                    <th className="py-2.5 px-2 font-medium text-right">Margin</th>
                    <th className="py-2.5 pl-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECE7]">
                  {filteredMenu.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#6B6B65]">
                        No dishes match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredMenu.map((item) => {
                      const available = item.isAvailable !== false;
                      const margin = item.price - (item.costPrice || Math.round(item.price * 0.4));
                      const isRowBusy = menuRowBusyId === item.id;
                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-[#FAF9F7] ${
                            editingDishId === item.id ? 'bg-[#166534]/5' : ''
                          }`}
                        >
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={item.image || '/assets/dishes/special.jpg'}
                                alt={item.name}
                                className="h-9 w-9 rounded-lg object-cover border border-[#E5E5E0] shrink-0"
                              />
                              <DietIcon isVeg={item.isVeg} />
                              <div className="min-w-0">
                                <p className="font-semibold text-[#141413] leading-snug">
                                  {item.name}
                                </p>
                                <p className="text-[11px] text-[#6B6B65]">
                                  {item.category}
                                  {item.spiceLevel ? ` · ${item.spiceLevel}` : ''} ·{' '}
                                  {item.prepMinutes} min
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums font-semibold text-[#141413]">
                            {item.price > 0 ? (
                              item.priceLabel || formatMoney(item.price, currency)
                            ) : (
                              <span className="font-sans text-[11px] font-semibold text-[#B45309]">
                                Price not set
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums text-[#575752]">
                            {item.price > 0
                              ? formatMoney(item.costPrice || Math.round(item.price * 0.4), currency)
                              : '—'}
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums text-[#166534] font-medium">
                            {item.price > 0 ? `+${formatMoney(margin, currency)}` : '—'}
                          </td>
                          <td className="py-3 pl-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => startEditDish(item)}
                                aria-label={`Edit ${item.name}`}
                                className="min-h-[32px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#F2F2EE] disabled:opacity-50 text-[11px] font-semibold text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => void handleToggleDishAvailability(item)}
                                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer ${
                                  available
                                    ? 'bg-[#166534]/10 text-[#166534]'
                                    : 'bg-[#ECECE7] text-[#6B6B65]'
                                }`}
                              >
                                {available ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3" />
                                    {isRowBusy ? 'Saving...' : 'In Stock'}
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-3 h-3" />
                                    {isRowBusy ? 'Saving...' : 'Paused'}
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => void handleDeleteDishItem(item)}
                                aria-label={`Delete ${item.name}`}
                                className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-[#8E8E87] hover:text-[#B91C1C] disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* ── SUB-TAB 3: ORDER HISTORY LEDGER (READ-ONLY) ────────────────── */}
      {subTab === 'orders' && (
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-[#ECECE7]">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#141413]">
                Order History Ledger
              </h2>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                Complete order &amp; payment ledger for {activeRestaurant.name}. Verify pending direct UPI
                payments in 1 click here or on the Kitchen Display.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-[#6B6B65]">
              {filteredOrders.length} of {restaurantOrders.length} orders
            </span>
          </div>

          {orderPayNotice && (
            <p className="text-xs font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-3.5 py-2.5">
              {orderPayNotice}
            </p>
          )}
          {orderPayError && (
            <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5">
              {orderPayError}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="w-4 h-4 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search customer, phone, or token #..."
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F2F2EE] overflow-x-auto no-scrollbar w-full sm:w-auto">
              {ORDER_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setOrderStatusFilter(opt.key)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    orderStatusFilter === opt.key
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Card List (Read-Only) */}
          <div className="md:hidden divide-y divide-[#ECECE7]">
            {filteredOrders.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#6B6B65]">
                No matching orders found for {activeRestaurant.name}.
              </p>
            ) : (
              filteredOrders.map((ord) => {
                const cost = ord.estimatedCost || Math.round(ord.total * 0.4);
                const grossProfit = ord.total - cost;
                const statusMeta = ORDER_STATUS_META[ord.status];
                return (
                  <div key={ord.id} className="py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono tabular-nums text-sm font-semibold text-[#141413]">
                          #{ord.tokenNumber}{' '}
                          <span className="text-[11px] font-normal text-[#6B6B65]">
                            ·{' '}
                            {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                            })}{' '}
                            {new Date(ord.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </p>
                        <p className="text-xs text-[#575752] mt-0.5">
                          {ord.fulfillmentType === 'dine_in'
                            ? `Table ${ord.tableNumber ?? '—'}`
                            : ord.fulfillmentType === 'takeaway'
                              ? 'Takeaway'
                              : 'Counter Queue'}{' '}
                          · <span className="uppercase">{ord.paymentMethod}</span>
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="text-sm font-semibold text-[#141413]">
                          {formatMoney(ord.total, currency)}
                        </p>
                        <p className="text-[11px] text-[#166534]">
                          +{formatMoney(grossProfit, currency)} gross
                        </p>
                      </div>
                    </div>

                    <div className="text-xs">
                      <p className="font-medium text-[#141413]">
                        {ord.customerName}
                        {ord.customerPhone ? (
                          <span className="font-mono text-[11px] text-[#6B6B65]">
                            {' '}· {ord.customerPhone}
                          </span>
                        ) : null}
                      </p>
                      <OrderItemListInline items={ord.items} className="text-[#575752] mt-0.5" />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                            aria-hidden="true"
                          />
                          {statusMeta.label}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            ord.paymentStatus === 'paid'
                              ? 'text-[#166534]'
                              : ord.paymentStatus === 'pending_verification'
                                ? 'text-[#B45309]'
                                : 'text-[#6B6B65]'
                          }`}
                        >
                          {ord.paymentStatus === 'paid'
                            ? 'Paid'
                            : ord.paymentStatus === 'pending_verification'
                              ? `UPI · Verify${ord.upiRefLast4 ? ` (••${ord.upiRefLast4})` : ''}`
                              : 'Pay at Counter'}
                        </span>
                      </div>
                      {onConfirmOrderPayment &&
                        ord.status !== 'cancelled' &&
                        ord.paymentStatus === 'pending_verification' && (
                          <button
                            type="button"
                            disabled={confirmingPayId === ord.id}
                            onClick={() => void handleConfirmOrderPaid(ord)}
                            className="min-h-[34px] px-3 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {confirmingPayId === ord.id ? 'Saving...' : 'Confirm Paid'}
                          </button>
                        )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table (Read-Only) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E5E0] text-[#6B6B65]">
                <tr>
                  <th className="py-3 pr-3 font-medium">Token &amp; Time</th>
                  <th className="py-3 px-3 font-medium">Customer</th>
                  <th className="py-3 px-3 font-medium">Mode</th>
                  <th className="py-3 px-3 font-medium">Items</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 pl-3 font-medium text-right">Amount / Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7]">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#6B6B65]">
                      No matching orders found for {activeRestaurant.name}.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => {
                    const cost = ord.estimatedCost || Math.round(ord.total * 0.4);
                    const grossProfit = ord.total - cost;
                    const statusMeta = ORDER_STATUS_META[ord.status];
                    return (
                      <tr key={ord.id} className="hover:bg-[#FAF9F7]">
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <p className="font-mono tabular-nums font-semibold text-[#141413]">
                            #{ord.tokenNumber}
                          </p>
                          <p className="text-[11px] text-[#6B6B65] font-mono tabular-nums">
                            {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                            })}{' '}
                            {new Date(ord.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-medium text-[#141413]">{ord.customerName}</p>
                          <p className="font-mono tabular-nums text-[11px] text-[#6B6B65]">
                            {ord.customerPhone}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-[#575752]">
                          {ord.fulfillmentType === 'dine_in'
                            ? `Table ${ord.tableNumber ?? '—'}`
                            : ord.fulfillmentType === 'takeaway'
                              ? 'Takeaway'
                              : 'Counter Queue'}
                          <p className="text-[11px] mt-0.5 flex items-center gap-1.5">
                            <span className="uppercase text-[#8E8E87]">{ord.paymentMethod}</span>
                            <span
                              className={`font-semibold ${
                                ord.paymentStatus === 'paid'
                                  ? 'text-[#166534]'
                                  : ord.paymentStatus === 'pending_verification'
                                    ? 'text-[#B45309]'
                                    : 'text-[#6B6B65]'
                              }`}
                            >
                              ·{' '}
                              {ord.paymentStatus === 'paid'
                                ? 'Paid'
                                : ord.paymentStatus === 'pending_verification'
                                  ? 'Verify UPI'
                                  : 'Counter'}
                            </span>
                          </p>
                          {ord.upiRefLast4 && (
                            <p className="font-mono text-[10px] text-[#6B6B65]">
                              UTR ••••{ord.upiRefLast4}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 max-w-xs text-[#141413]">
                          <OrderItemListInline items={ord.items} />
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap space-y-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                              aria-hidden="true"
                            />
                            {statusMeta.label}
                          </span>
                          {onConfirmOrderPayment &&
                            ord.status !== 'cancelled' &&
                            ord.paymentStatus === 'pending_verification' && (
                              <div>
                                <button
                                  type="button"
                                  disabled={confirmingPayId === ord.id}
                                  onClick={() => void handleConfirmOrderPaid(ord)}
                                  className="min-h-[30px] px-2.5 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  {confirmingPayId === ord.id ? 'Saving...' : 'Confirm Paid'}
                                </button>
                              </div>
                            )}
                          {(ord.completedAt || ord.readyAt || ord.preparingAt) && (
                            <p className="font-mono tabular-nums text-[10px] text-[#6B6B65]">
                              {ord.completedAt
                                ? `Done ${new Date(ord.completedAt).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}`
                                : ord.readyAt
                                  ? `Ready ${new Date(ord.readyAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}`
                                  : ord.preparingAt
                                    ? `Prep ${new Date(ord.preparingAt).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}`
                                    : null}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap font-mono tabular-nums">
                          <p className="font-semibold text-[#141413]">
                            {formatMoney(ord.total, currency)}
                          </p>
                          <p className="text-[11px] text-[#166534]">
                            +{formatMoney(grossProfit, currency)} gross
                          </p>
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

      {/* ── SUB-TAB 4: MULTI-CHEF & KITCHEN TEAM ACCESS ────────────────── */}
      {subTab === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddTeamMember}
            className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                Add Kitchen Chef or Staff Login
              </h2>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                Add 2–3 kitchen chefs, managers, or cashiers to{' '}
                <strong>{activeRestaurant.name}</strong>. Every authorized member can sign in on
                their own device to accept incoming orders, mark Preparing → Ready → Complete, and
                ping customers.
              </p>
            </div>

            {teamError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {teamError}
              </div>
            )}
            {teamNotice && (
              <div className="p-3 rounded-xl bg-[#166534]/10 border border-[#166534]/25 text-xs text-[#14532D]">
                {teamNotice}
              </div>
            )}

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">
                  Chef / Staff Email ID
                </label>
                <input
                  type="email"
                  required
                  value={teamEmail}
                  onChange={(e) => setTeamEmail(e.target.value)}
                  placeholder="chef1@restaurant.com"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Chef Ravi"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Kitchen Role
                  </label>
                  <select
                    value={teamTitle}
                    onChange={(e) => setTeamTitle(e.target.value as StaffTitle)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold"
                  >
                    <option value="Kitchen Chef">Kitchen Chef</option>
                    <option value="Head Chef">Head Chef</option>
                    <option value="Manager">Manager</option>
                    <option value="Cashier">Cashier</option>
                    <option value="Owner">Owner</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={teamBusy}
              className="w-full min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {teamBusy ? 'Authorizing Staff...' : 'Add Team Member'}
            </button>

            <div className="pt-4 border-t border-[#ECECE7] space-y-2 text-xs">
              <p className="font-semibold text-[#141413]">
                Private Restaurant &amp; Kitchen Login URL
              </p>
              <p className="text-[11px] text-[#6B6B65]">
                Share this link only with your chefs and managers (hidden from public customers).
              </p>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0]">
                <span className="font-mono text-[11px] text-[#141413] break-all">
                  {partnerLoginUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyPartnerLogin}
                  className="min-h-[38px] px-3 rounded-lg bg-[#166534]/10 text-[#166534] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedLoginLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy URL
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                Active Kitchen &amp; Admin Team ({outletTeamGrants.length})
              </h2>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                All listed staff members can sign in simultaneously using Email + Password or Email
                OTP and operate the live kitchen board for {activeRestaurant.name}.
              </p>
            </div>

            {outletTeamGrants.length === 0 ? (
              <p className="text-xs text-[#6B6B65] py-8 text-center">
                No additional chefs or staff added yet. Add your kitchen chefs on the left so they
                can log in on their phones or kitchen tablet.
              </p>
            ) : (
              <div className="divide-y divide-[#ECECE7]">
                {outletTeamGrants.map((member) => {
                  const isSelf =
                    currentUserEmail &&
                    member.email.toLowerCase() === currentUserEmail.toLowerCase();
                  return (
                    <div
                      key={member.email}
                      className="py-3 first:pt-0 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-[#141413] truncate">
                            {member.displayName}
                          </p>
                          <span className="px-2 py-0.5 rounded-md bg-[#166534]/10 text-[#166534] text-[10px] font-bold">
                            {member.staffTitle || 'Kitchen Staff'}
                          </span>
                          {isSelf && (
                            <span className="text-[10px] font-semibold text-[#6B6B65]">(You)</span>
                          )}
                        </div>
                        <p className="font-mono text-[11px] text-[#575752] truncate mt-0.5">
                          {member.email}
                        </p>
                      </div>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTeamMember(member.email)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] text-[#8E8E87] hover:text-[#B91C1C] hover:border-[#FECACA] inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SUB-TAB 5: QR TABLE STICKERS & OUTLET BRANDING ─────────────── */}
      {subTab === 'qr' && (
        <QrPitchStudio
          restaurantId={activeRestaurant.id}
          username={activeRestaurant.username}
          customUrl={activeRestaurant.customUrl}
          settings={qrSettingsAdapter}
          onUpdateSettings={async (patch) => {
            const updated = await onUpdateRestaurant(activeRestaurant.id, {
              name: patch.venueName,
              subtitle: patch.venueSubtitle,
              venueMode: patch.venueMode,
            });
            return {
              venueName: updated.name,
              venueSubtitle: updated.subtitle,
              venueMode: updated.venueMode,
              currencySymbol: updated.currencySymbol,
              taxRate: updated.taxRate,
              estimatedPrepMinutes: updated.estimatedPrepMinutes,
              address: updated.address,
              phoneNumbers: updated.phoneNumbers,
            };
          }}
          onSimulateScan={(fulfillment, table) =>
            onSimulateScan(activeRestaurant.id, fulfillment, table)
          }
        />
      )}
      {/* ── SUB-TAB 6: DAILY SPECIALS & CHEF RECOMMENDATIONS ───────────── */}
      {subTab === 'specials' && (
        <DailySpecialsManager restaurant={activeRestaurant} />
      )}
    </div>
  );
}
