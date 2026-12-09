import { useEffect, useMemo, useState } from 'react';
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
  Pencil,
  Mail,
  Link2,
  Copy,
  Check,
  ShieldCheck,
  Trash2,
  Save,
  X,
  AtSign,
  Search,
  ChevronDown,
  ChevronRight,
  Eye,
  PanelLeft,
} from 'lucide-react';
import {
  BOOTSTRAPPED_SUPER_ADMIN_EMAILS,
  getRestaurantLoginUrl,
  getRestaurantPublicUrl,
  isBootstrappedSuperAdmin,
  LIVE_APP_URL,
  sanitizeUsername,
} from '../firebase';
import { formatMoney } from '../utils/format';
import { getKitchenAcceptLockSeconds } from '../utils/orderTiming';
import { getRestaurantRouteSlug, type SuperAdminSubTab } from '../utils/routes';
import { CategorySelectField } from './CategorySelectField';
import { DietIcon } from './DietIcon';
import { DishImageUploadField } from './DishImageUploadField';
import { MenuPamphletScanner } from './MenuPamphletScanner';
import { SalesReportPanel } from './SalesReportPanel';
import { SuperAdminRestaurantDrawer } from './SuperAdminRestaurantDrawer';
import type { AddDishInput, CreateRestaurantInput } from '../hooks/useLiveOrders';
import {
  ORDER_CANCEL_WINDOW_SECONDS,
  type AdminEmailGrant,
  type AuthRole,
  type Order,
  type OrderStatus,
  type Restaurant,
  type SpiceLevel,
  type StaffTitle,
  type VenueMode,
} from '../types/order';

type SuperSubTab = SuperAdminSubTab;

interface SuperAdminViewProps {
  restaurants: Restaurant[];
  orders: Order[];
  serverClockOffsetMs?: number;
  adminEmailGrants: AdminEmailGrant[];
  activeSubTab?: SuperAdminSubTab;
  onSubTabChange?: (tab: SuperAdminSubTab) => void;
  onCreateRestaurant: (input: CreateRestaurantInput) => Promise<Restaurant>;
  onUpdateRestaurant: (restaurantId: string, patch: Partial<Restaurant>) => Promise<Restaurant>;
  onAddAdminEmailGrant: (input: {
    email: string;
    role: AuthRole;
    restaurantId?: string;
    displayName?: string;
    staffTitle?: StaffTitle;
  }) => Promise<void>;
  onRemoveAdminEmailGrant: (email: string) => Promise<void>;
  onUploadDishImage: (restaurantId: string, file: File) => Promise<string>;
  onAddDish: (restaurantId: string, input: AddDishInput) => Promise<Restaurant>;
  onAddBulkDishes: (
    restaurantId: string,
    items: AddDishInput[]
  ) => Promise<{ restaurant: Restaurant; addedCount: number }>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<Order>;
  onPingCustomer: (orderId: string) => Promise<unknown>;
  onOpenRestaurantMenu: (restaurantId: string) => void;
  onOpenRestaurantTrack?: (restaurantId: string) => void;
  onOpenRestaurantKitchen: (restaurantId: string) => void;
  onOpenRestaurantAdmin: (restaurantId: string) => void;
}

export function SuperAdminView({
  restaurants,
  orders,
  serverClockOffsetMs = 0,
  adminEmailGrants,
  activeSubTab,
  onSubTabChange,
  onCreateRestaurant,
  onUpdateRestaurant,
  onAddAdminEmailGrant,
  onRemoveAdminEmailGrant,
  onUploadDishImage,
  onAddDish,
  onAddBulkDishes,
  onUpdateOrderStatus,
  onPingCustomer,
  onOpenRestaurantMenu,
  onOpenRestaurantTrack,
  onOpenRestaurantKitchen,
  onOpenRestaurantAdmin,
}: SuperAdminViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<SuperSubTab>('restaurants');
  const subTab: SuperSubTab = activeSubTab ?? internalSubTab;
  const setSubTab = (next: SuperSubTab) => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
    setMobileSidebarOpen(false);
  };

  // Sidebar, Table filter & 80% Restaurant Detail Overlay state
  const [detailRestroId, setDetailRestroId] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [tableStatusFilter, setTableStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [expandedSidebarRestroId, setExpandedSidebarRestroId] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Add / Edit Restaurant state
  const [showAddRestro, setShowAddRestro] = useState(false);
  const [editingRestroId, setEditingRestroId] = useState<string | null>(null);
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
  const [rPrep, setRPrep] = useState('10');
  const [rIsActive, setRIsActive] = useState(true);
  const [rBusy, setRBusy] = useState(false);
  const [rNotice, setRNotice] = useState<string | null>(null);
  const [rError, setRError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Admin email grants manager state
  const [grantEmail, setGrantEmail] = useState('');
  const [grantName, setGrantName] = useState('');
  const [grantRole, setGrantRole] = useState<AuthRole>('restro_admin');
  const [grantStaffTitle, setGrantStaffTitle] = useState<StaffTitle>('Kitchen Chef');
  const [grantRestroId, setGrantRestroId] = useState<string>(restaurants[0]?.id ?? 'swad-41');
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantNotice, setGrantNotice] = useState<string | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);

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
  const [dishImageRef, setDishImageRef] = useState('');
  const [dishImagePreview, setDishImagePreview] = useState('/assets/dishes/special.jpg');
  const [dishDesc, setDishDesc] = useState('');
  const [dishBusy, setDishBusy] = useState(false);
  const [dishFeedback, setDishFeedback] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Platform-wide KPIs (exclude cancelled orders from sales & active counts)
  const metrics = useMemo(() => {
    const billableOrders = orders.filter((o) => o.status !== 'cancelled');
    const totalRevenue = billableOrders.reduce((sum, o) => sum + o.total, 0);
    const totalFoodCost = billableOrders.reduce(
      (sum, o) => sum + (o.estimatedCost || Math.round(o.total * 0.4)),
      0
    );
    const totalExpenses = restaurants.reduce(
      (sum, r) => sum + r.expenses.reduce((eSum, e) => eSum + e.amount, 0),
      0
    );
    const netProfit = totalRevenue - totalFoodCost - totalExpenses;
    const activeKitchenCount = orders.filter(
      (o) => o.status !== 'completed' && o.status !== 'cancelled'
    ).length;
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
            ? o.status !== 'completed' && o.status !== 'cancelled'
            : o.status === filterStatus;
      return matchRestro && matchStatus;
    });
  }, [orders, filterRestaurantId, filterStatus]);

  const resetRestaurantForm = () => {
    setEditingRestroId(null);
    setRName('');
    setRSubtitle('');
    setRAddress('');
    setRPhone('');
    setROwnerName('');
    setROwnerPhone('');
    setRHeadOfChef('');
    setRChefName('');
    setRChefSpecialty('');
    setRHygieneNote('');
    setRRestaurantEmail('');
    setRAdminEmail('');
    setRUsername('');
    setRCustomUrl('');
    setRMode('hybrid');
    setRPrep('10');
    setRIsActive(true);
    setRError(null);
  };

  const openEditRestaurant = (restro: Restaurant) => {
    setEditingRestroId(restro.id);
    setRName(restro.name);
    setRSubtitle(restro.subtitle);
    setRAddress(restro.address);
    setRPhone(restro.phoneNumbers[0] ?? '');
    setROwnerName(restro.ownerName);
    setROwnerPhone(restro.ownerPhone);
    setRHeadOfChef(restro.headOfChefName ?? '');
    setRChefName(restro.chefName);
    setRChefSpecialty(restro.chefSpecialty);
    setRHygieneNote(restro.kitchenHygieneNote);
    setRRestaurantEmail(restro.restaurantEmail ?? '');
    setRAdminEmail(restro.adminEmail ?? '');
    setRUsername(restro.username ?? '');
    setRCustomUrl(restro.customUrl ?? getRestaurantPublicUrl(undefined, restro.id, restro.username));
    setRMode(restro.venueMode);
    setRPrep(String(restro.estimatedPrepMinutes));
    setRIsActive(restro.isActive !== false);
    setRError(null);
    setShowAddRestro(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const previewCleanUsername = sanitizeUsername(rUsername);
  const previewStorefrontUrl = getRestaurantPublicUrl(
    rCustomUrl.trim() || LIVE_APP_URL,
    editingRestroId || 'new-outlet',
    previewCleanUsername || undefined
  );
  const previewLoginUrl = getRestaurantLoginUrl(
    rCustomUrl.trim() || LIVE_APP_URL,
    editingRestroId || 'new-outlet',
    previewCleanUsername || undefined
  );

  const handleSaveRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rName.trim()) return;
    setRBusy(true);
    setRNotice(null);
    setRError(null);
    try {
      const cleanedUsername = rUsername.trim();
      const computedCustomUrl = cleanedUsername
        ? getRestaurantPublicUrl(
            rCustomUrl.trim() || LIVE_APP_URL,
            editingRestroId || 'outlet',
            sanitizeUsername(cleanedUsername) || undefined
          )
        : rCustomUrl.trim();

      if (editingRestroId) {
        const updated = await onUpdateRestaurant(editingRestroId, {
          name: rName.trim(),
          subtitle: rSubtitle.trim() || 'Freshly prepared Indian kitchen · Live QR Ordering',
          venueMode: rMode,
          estimatedPrepMinutes: Math.max(2, Math.round(Number(rPrep) || 10)),
          address: rAddress.trim() || 'New Delhi, India',
          phoneNumbers: rPhone.trim() ? [rPhone.trim()] : [],
          ownerName: rOwnerName.trim() || 'Outlet Owner',
          ownerPhone: rOwnerPhone.trim() || rPhone.trim() || '—',
          headOfChefName: rHeadOfChef.trim() || undefined,
          chefName: rChefName.trim() || 'Head Kitchen Chef',
          chefSpecialty: rChefSpecialty.trim() || 'Fresh Indian Tawa Kitchen',
          kitchenHygieneNote: rHygieneNote.trim() || 'Open Hygienic Kitchen · Prepared Fresh on Order',
          restaurantEmail: rRestaurantEmail.trim(),
          adminEmail: rAdminEmail.trim(),
          username: cleanedUsername,
          customUrl: computedCustomUrl,
          isActive: rIsActive,
        });
        setShowAddRestro(false);
        resetRestaurantForm();
        setRNotice(
          `Saved changes for "${updated.name}" (username URL, emails & kitchen profile synced live).`
        );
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
          venueMode: rMode,
          estimatedPrepMinutes: Math.max(2, Math.round(Number(rPrep) || 10)),
        });
        setShowAddRestro(false);
        resetRestaurantForm();
        setTargetRestroId(created.id);
        setRNotice(
          `Onboarded "${created.name}" live${created.username ? ` at /${created.username}` : ''}${created.adminEmail ? ` with admin login ${created.adminEmail}` : ''}.`
        );
      }
      window.setTimeout(() => setRNotice(null), 5000);
    } catch (err) {
      setRError(err instanceof Error ? err.message : 'Unable to save restaurant changes.');
    } finally {
      setRBusy(false);
    }
  };

  const handleAddGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantEmail.trim()) return;
    setGrantBusy(true);
    setGrantNotice(null);
    setGrantError(null);
    try {
      await onAddAdminEmailGrant({
        email: grantEmail.trim(),
        role: grantRole,
        restaurantId: grantRole === 'restro_admin' ? grantRestroId : undefined,
        displayName: grantName.trim() || undefined,
        staffTitle: grantRole === 'restro_admin' ? grantStaffTitle : undefined,
      });
      setGrantNotice(
        `Authorized ${grantEmail.trim().toLowerCase()} as ${
          grantRole === 'super_admin' ? 'Super Admin' : `${grantStaffTitle} (Restaurant Admin)`
        }.`
      );
      setGrantEmail('');
      setGrantName('');
      window.setTimeout(() => setGrantNotice(null), 4000);
    } catch (err) {
      setGrantError(err instanceof Error ? err.message : 'Could not authorize email.');
    } finally {
      setGrantBusy(false);
    }
  };

  const handleSuperDishPhotoUpload = async (file: File) => {
    const imageRef = await onUploadDishImage(targetRestroId, file);
    const previewDataUrl = URL.createObjectURL(file);
    setDishImageRef(imageRef);
    setDishImagePreview(previewDataUrl);
    return { imageRef, previewDataUrl };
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
        image: dishImageRef || '/assets/dishes/special.jpg',
        includeDesiGheeOption: dishGhee,
      });
      const targetName = restaurants.find((r) => r.id === targetRestroId)?.name ?? 'Restaurant';
      setDishFeedback(`Added "${dishName.trim()}" to ${targetName}.`);
      setDishName('');
      setDishPrice('');
      setDishCost('');
      setDishDesc('');
      setDishImageRef('');
      setDishImagePreview('/assets/dishes/special.jpg');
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

  const selectedDetailRestaurant = useMemo(
    () => (detailRestroId ? restaurants.find((r) => r.id === detailRestroId) ?? null : null),
    [detailRestroId, restaurants]
  );

  const filteredRestaurants = useMemo(() => {
    const query = tableSearch.trim().toLowerCase();
    return restaurants.filter((restro) => {
      if (tableStatusFilter === 'active' && restro.isActive === false) return false;
      if (tableStatusFilter === 'paused' && restro.isActive !== false) return false;
      if (!query) return true;
      const slug = getRestaurantRouteSlug(restro).toLowerCase();
      return (
        restro.name.toLowerCase().includes(query) ||
        slug.includes(query) ||
        (restro.address ?? '').toLowerCase().includes(query) ||
        (restro.adminEmail ?? '').toLowerCase().includes(query) ||
        (restro.restaurantEmail ?? '').toLowerCase().includes(query)
      );
    });
  }, [restaurants, tableSearch, tableStatusFilter]);

  const navItems: ReadonlyArray<{
    id: SuperSubTab;
    label: string;
    pathHint: string;
    count?: number;
    icon: typeof Building2;
  }> = [
    {
      id: 'restaurants',
      label: 'All Restaurants',
      pathHint: '/super-admin/outlets',
      count: restaurants.length,
      icon: Building2,
    },
    {
      id: 'access',
      label: 'Admin Emails & URLs',
      pathHint: '/super-admin/access',
      count: adminEmailGrants.length + BOOTSTRAPPED_SUPER_ADMIN_EMAILS.length,
      icon: Mail,
    },
    {
      id: 'reports',
      label: 'Sales Reports',
      pathHint: '/super-admin/sales-report',
      icon: BarChart3,
    },
    {
      id: 'live_ops',
      label: 'Live Orders & Kitchen',
      pathHint: '/super-admin/live-ops',
      count: metrics.activeKitchenCount,
      icon: Activity,
    },
    {
      id: 'dish_publisher',
      label: 'Add Dishes to Outlet',
      pathHint: '/super-admin/dish-publisher',
      icon: UtensilsCrossed,
    },
  ];

  const activeNavItem = navItems.find((item) => item.id === subTab) ?? navItems[0];

  const handleTriggerAddRestaurant = () => {
    setSubTab('restaurants');
    setDetailRestroId(null);
    if (showAddRestro && !editingRestroId) {
      setShowAddRestro(false);
    } else {
      resetRestaurantForm();
      setShowAddRestro(true);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-4rem)] flex flex-col lg:flex-row bg-[#FAF9F7]">
      {/* Mobile Sidebar Toggle Bar */}
      <div className="lg:hidden bg-white border-b border-[#E5E5E0] px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen((v) => !v)}
          className="min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413] inline-flex items-center gap-2 cursor-pointer"
        >
          <PanelLeft className="w-4 h-4 text-[#166534]" />
          {mobileSidebarOpen ? 'Hide Super Admin Menu' : `Menu · ${activeNavItem.label}`}
        </button>
        <button
          type="button"
          onClick={handleTriggerAddRestaurant}
          className="min-h-[38px] px-3.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Restaurant
        </button>
      </div>

      {/* Left-Hand Side Menu Bar (Super Admin URLs + Direct Outlet URLs) */}
      <aside
        aria-label="Super Admin navigation"
        className={`${
          mobileSidebarOpen ? 'block' : 'hidden'
        } lg:block lg:w-[272px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E5E5E0] lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:overflow-y-auto`}
      >
        <div className="p-4 space-y-5">
          {/* Sidebar Brand & Primary Action */}
          <div className="space-y-3 pb-4 border-b border-[#ECECE7]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                Super Admin Console
              </p>
              <p className="mt-0.5 text-xs text-[#575752] font-mono">/super-admin</p>
            </div>
            <button
              type="button"
              onClick={handleTriggerAddRestaurant}
              className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add New Restaurant
            </button>
          </div>

          {/* Super Admin Sections */}
          <nav className="space-y-1">
            <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
              Platform Sections
            </p>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#166534]/10 text-[#166534] font-semibold'
                      : 'text-[#3F3F3B] hover:bg-[#FAF9F7] hover:text-[#141413] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${active ? 'text-[#166534]' : 'text-[#6B6B65]'}`}
                    />
                    <span className="truncate text-xs">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono tabular-nums text-[11px] shrink-0 ${
                        active ? 'text-[#166534]' : 'text-[#6B6B65]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Direct Outlet URL Directory */}
          <div className="pt-4 border-t border-[#ECECE7] space-y-1.5">
            <div className="px-2.5 pb-1 flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                Outlet Direct URLs
              </p>
              <span className="font-mono tabular-nums text-[10px] text-[#6B6B65]">
                {restaurants.length}
              </span>
            </div>

            <div className="space-y-1">
              {restaurants.map((restro) => {
                const slug = getRestaurantRouteSlug(restro);
                const isExpanded = expandedSidebarRestroId === restro.id;
                const loginUrl = getRestaurantLoginUrl(restro.customUrl, restro.id, restro.username);
                const copyKey = `side-login-${restro.id}`;

                return (
                  <div
                    key={restro.id}
                    className="rounded-xl border border-transparent hover:border-[#ECECE7] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSidebarRestroId((prev) => (prev === restro.id ? null : restro.id))
                      }
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-left flex items-center justify-between gap-2 hover:bg-[#FAF9F7] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#141413] truncate">{restro.name}</p>
                        <p className="font-mono text-[10px] text-[#6B6B65] truncate">/{slug}</p>
                      </div>
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-[#6B6B65] shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-[#6B6B65] shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-2.5 pb-2.5 pt-1 space-y-1 border-t border-[#F0F0EC]">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailRestroId(restro.id);
                            setMobileSidebarOpen(false);
                          }}
                          className="w-full min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-[#166534] hover:bg-[#166534]/10 flex items-center justify-between cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5" />
                            View Outlet Details
                          </span>
                          <span className="font-mono text-[10px]">80%</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenRestaurantMenu(restro.id)}
                          className="w-full min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-[#3F3F3B] hover:bg-[#FAF9F7] hover:text-[#141413] flex items-center justify-between cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Store className="w-3.5 h-3.5 text-[#6B6B65]" />
                            Customer Menu
                          </span>
                          <span className="font-mono text-[10px] text-[#6B6B65]">/menu</span>
                        </button>
                        {onOpenRestaurantTrack && (
                          <button
                            type="button"
                            onClick={() => onOpenRestaurantTrack(restro.id)}
                            className="w-full min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-[#3F3F3B] hover:bg-[#FAF9F7] hover:text-[#141413] flex items-center justify-between cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#6B6B65]" />
                              Order Tracking
                            </span>
                            <span className="font-mono text-[10px] text-[#6B6B65]">/track</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenRestaurantKitchen(restro.id)}
                          className="w-full min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-[#3F3F3B] hover:bg-[#FAF9F7] hover:text-[#141413] flex items-center justify-between cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <ChefHat className="w-3.5 h-3.5 text-[#6B6B65]" />
                            Kitchen Screen
                          </span>
                          <span className="font-mono text-[10px] text-[#6B6B65]">/kitchen</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenRestaurantAdmin(restro.id)}
                          className="w-full min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-[#3F3F3B] hover:bg-[#FAF9F7] hover:text-[#141413] flex items-center justify-between cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <BarChart3 className="w-3.5 h-3.5 text-[#6B6B65]" />
                            P&amp;L &amp; Menu Admin
                          </span>
                          <span className="font-mono text-[10px] text-[#6B6B65]">/admin</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyText(copyKey, loginUrl)}
                          className="w-full min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-[#575752] hover:bg-[#FAF9F7] hover:text-[#166534] flex items-center justify-between cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {copiedKey === copyKey ? (
                              <Check className="w-3.5 h-3.5 text-[#166534]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-[#6B6B65]" />
                            )}
                            {copiedKey === copyKey ? 'Copied Login URL' : 'Copy Admin Login'}
                          </span>
                          <span className="font-mono text-[10px] text-[#6B6B65]">/login</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Super Admin Login URL Quick Copy */}
          <div className="pt-4 border-t border-[#ECECE7]">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
              Super Admin Login URL
            </p>
            <button
              type="button"
              onClick={() => handleCopyText('sidebar-super-login', `${LIVE_APP_URL}/super-admin-login`)}
              className="mt-1.5 w-full min-h-[36px] px-2.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-[11px] font-mono text-[#141413] flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="truncate">/super-admin-login</span>
              {copiedKey === 'sidebar-super-login' ? (
                <Check className="w-3.5 h-3.5 text-[#166534] shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#6B6B65] shrink-0" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Fluid Content Workspace */}
      <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6 pb-28 lg:pb-12">
        {/* Contextual Breadcrumb Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E5E5E0]">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#575752]">
              Super Admin <span aria-hidden="true">/</span>{' '}
              <span className="text-[#141413]">{activeNavItem.label}</span>{' '}
              <span className="font-mono text-[11px] text-[#6B6B65] ml-1">
                ({activeNavItem.pathHint})
              </span>
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
              {activeNavItem.label}
            </h1>
          </div>

          <button
            type="button"
            onClick={handleTriggerAddRestaurant}
            className="hidden lg:inline-flex min-h-[42px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs sm:text-sm font-semibold items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Restaurant
          </button>
        </div>

        {/* Platform KPI Strip */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5 sm:p-4">
            <p className="text-[11px] sm:text-xs text-[#6B6B65]">Restaurants Onboarded</p>
            <p className="mt-1 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[#141413]">
              {restaurants.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#575752] font-mono tabular-nums">
              {metrics.totalDishes} total dishes live
            </p>
          </div>

          <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5 sm:p-4">
            <p className="text-[11px] sm:text-xs text-[#6B6B65]">Platform Sales Today</p>
            <p className="mt-1 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[#141413] truncate">
              {formatMoney(metrics.totalRevenue, '₹')}
            </p>
            <p className="mt-0.5 text-[11px] text-[#575752] font-mono tabular-nums">
              {orders.length} total orders
            </p>
          </div>

          <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5 sm:p-4">
            <p className="text-[11px] sm:text-xs text-[#6B6B65]">Combined Net Profit</p>
            <p
              className={`mt-1 font-mono tabular-nums text-lg sm:text-2xl font-semibold truncate ${
                metrics.netProfit >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
              }`}
            >
              {formatMoney(metrics.netProfit, '₹')}
            </p>
            <p className="mt-0.5 text-[11px] text-[#575752]">After food COGS &amp; ops</p>
          </div>

          <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5 sm:p-4">
            <p className="text-[11px] sm:text-xs text-[#6B6B65]">Live Kitchen Load</p>
            <p className="mt-1 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[#B45309]">
              {metrics.activeKitchenCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#575752] font-mono tabular-nums truncate">
              {metrics.preparingCount} prep · {metrics.readyCount} ready
            </p>
          </div>
        </div>

        {rNotice && (
          <div className="p-4 rounded-xl bg-[#166534]/10 border border-[#166534]/25 text-xs font-medium text-[#14532D]">
            {rNotice}
          </div>
        )}

      {/* ── SUB-TAB 1: ALL RESTAURANTS & FULL SUPER ADMIN EDITOR ────────── */}
      {subTab === 'restaurants' && (
        <div className="space-y-6">
          {showAddRestro && (
            <form
              onSubmit={handleSaveRestaurant}
              className="bg-white rounded-2xl border border-[#166534]/40 p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#141413]">
                    {editingRestroId ? `Edit Restaurant · ${rName}` : 'Onboard New Restaurant'}
                  </h2>
                  <p className="text-xs text-[#6B6B65] mt-0.5">
                    Configure restaurant profile, contact email, Restaurant Admin login email, and
                    custom storefront URL.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddRestro(false);
                    resetRestaurantForm();
                  }}
                  className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] text-xs font-medium text-[#575752] hover:text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
              </div>

              {rError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]"
                >
                  {rError}
                </div>
              )}

              {/* Primary Access, Username URL & Emails Section */}
              <div className="p-4 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0] space-y-3">
                <p className="text-xs font-semibold text-[#141413] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#166534]" />
                  Username URL, Emails &amp; Restaurant Portal Link
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                            e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40)
                          )
                        }
                        placeholder="e.g. swad41nangloi"
                        className="w-full min-h-[42px] pl-8 pr-3.5 rounded-xl border border-[#E5E5E0] bg-white font-mono text-xs"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-[#6B6B65]">
                      Menu <span className="font-mono">/{previewCleanUsername || 'username'}/menu</span> · Admin login{' '}
                      <span className="font-mono text-[#166534]">/{previewCleanUsername || 'username'}/login</span>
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
                      placeholder="https://resto-public-chi.vercel.app"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-white font-mono text-xs"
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
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-white text-sm"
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
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-white text-sm"
                    />
                    <p className="mt-1 text-[11px] text-[#6B6B65]">
                      Add more chefs/staff anytime in Admin Emails or the Restro Admin Team tab.
                    </p>
                  </div>
                </div>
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

              {editingRestroId && (
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#141413] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rIsActive}
                    onChange={(e) => setRIsActive(e.target.checked)}
                    className="w-4 h-4 accent-[#166534]"
                  />
                  Restaurant is active &amp; visible to public QR customers
                </label>
              )}

              <button
                type="submit"
                disabled={rBusy}
                className="min-h-[44px] px-6 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                {editingRestroId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {rBusy
                  ? editingRestroId
                    ? 'Saving Changes...'
                    : 'Creating Restaurant...'
                  : editingRestroId
                    ? 'Save Restaurant Changes'
                    : 'Create & Activate Restaurant'}
              </button>
            </form>
          )}

          {/* High-Density Restaurant Directory Table */}
          <div className="bg-white rounded-xl border border-[#E5E5E0] overflow-hidden">
            {/* Table Filter & Search Toolbar */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#ECECE7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Search restaurant name, username, city, or email..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] placeholder:text-[#6B6B65]"
                />
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${restaurants.length})` },
                    {
                      id: 'active',
                      label: `Active (${restaurants.filter((r) => r.isActive !== false).length})`,
                    },
                    {
                      id: 'paused',
                      label: `Paused (${restaurants.filter((r) => r.isActive === false).length})`,
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTableStatusFilter(opt.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      tableStatusFilter === opt.id
                        ? 'bg-[#141413] text-white'
                        : 'border border-[#E5E5E0] bg-[#FAF9F7] text-[#575752] hover:text-[#141413]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRestaurants.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <p className="text-sm font-medium text-[#141413]">No matching restaurants found</p>
                <p className="text-xs text-[#6B6B65]">
                  Adjust your search query or status filter to view outlets.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTableSearch('');
                    setTableStatusFilter('all');
                  }}
                  className="mt-2 min-h-[36px] px-3.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[1040px]">
                  <thead>
                    <tr className="border-b border-[#ECECE7] bg-[#FAF9F7] text-[11px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                      <th scope="col" className="py-3 pl-5 pr-3">
                        Restaurant
                      </th>
                      <th scope="col" className="py-3 px-3">
                        Status
                      </th>
                      <th scope="col" className="py-3 px-3">
                        Public URL
                      </th>
                      <th scope="col" className="py-3 px-3">
                        Admin Login URL
                      </th>
                      <th scope="col" className="py-3 px-3 text-right">
                        Sales
                      </th>
                      <th scope="col" className="py-3 px-3 text-right">
                        Orders &amp; Net Profit
                      </th>
                      <th scope="col" className="py-3 pl-3 pr-5 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECECE7] text-xs">
                    {filteredRestaurants.map((restro) => {
                      const slug = getRestaurantRouteSlug(restro);
                      const rOrders = orders.filter((o) => o.restaurantId === restro.id);
                      const rBillableOrders = rOrders.filter((o) => o.status !== 'cancelled');
                      const rRevenue = rBillableOrders.reduce((s, o) => s + o.total, 0);
                      const rFoodCost = rBillableOrders.reduce(
                        (s, o) => s + (o.estimatedCost || Math.round(o.total * 0.4)),
                        0
                      );
                      const rOpsCost = restro.expenses.reduce((s, e) => s + e.amount, 0);
                      const rProfit = rRevenue - rFoodCost - rOpsCost;
                      const activeKitchen = rOrders.filter(
                        (o) => o.status !== 'completed' && o.status !== 'cancelled'
                      ).length;
                      const publicUrl = getRestaurantPublicUrl(
                        restro.customUrl,
                        restro.id,
                        restro.username
                      );
                      const loginUrl = getRestaurantLoginUrl(
                        restro.customUrl,
                        restro.id,
                        restro.username
                      );
                      const pubCopyKey = `tbl-pub-${restro.id}`;
                      const loginCopyKey = `tbl-login-${restro.id}`;

                      return (
                        <tr
                          key={restro.id}
                          className="hover:bg-[#FAF9F7]/85 transition-colors align-middle"
                        >
                          {/* 1. Restaurant Name (click opens 80% overlay screen) */}
                          <td className="py-3.5 pl-5 pr-3">
                            <button
                              type="button"
                              onClick={() => setDetailRestroId(restro.id)}
                              className="group text-left block max-w-[240px] cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-sm text-[#141413] group-hover:text-[#166534] group-hover:underline truncate">
                                  {restro.name}
                                </span>
                                <Eye className="w-3.5 h-3.5 text-[#8E8E87] group-hover:text-[#166534] shrink-0" />
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#6B6B65] truncate">
                                <span className="font-mono text-[#575752]">/{slug}</span>
                                <span aria-hidden="true"> · </span>
                                {restro.menu.length} dishes
                                <span aria-hidden="true"> · </span>
                                {restro.venueMode === 'street_counter' ? 'Counter' : 'Dine-In'}
                              </p>
                            </button>
                          </td>

                          {/* 2. Status (explicit text labels, never color-only) */}
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <p
                              className={`font-semibold ${
                                restro.isActive === false ? 'text-[#B91C1C]' : 'text-[#166534]'
                              }`}
                            >
                              {restro.isActive === false ? 'Paused' : 'Active'}
                            </p>
                            <p
                              className={`mt-0.5 text-[11px] ${
                                restro.acceptingOrders === false
                                  ? 'text-[#B45309] font-medium'
                                  : 'text-[#6B6B65]'
                              }`}
                            >
                              {restro.acceptingOrders === false ? 'Orders Paused' : 'Orders Open'}
                            </p>
                          </td>

                          {/* 3. Public URL (1-click copy) */}
                          <td className="py-3.5 px-3">
                            <button
                              type="button"
                              onClick={() => handleCopyText(pubCopyKey, publicUrl)}
                              title={`Copy ${publicUrl}`}
                              className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-[#141413] inline-flex items-center gap-1.5 max-w-[200px] cursor-pointer"
                            >
                              <Link2 className="w-3.5 h-3.5 text-[#6B6B65] shrink-0" />
                              <span className="font-mono text-[11px] truncate">
                                {copiedKey === pubCopyKey ? 'Copied!' : `/${slug}/menu`}
                              </span>
                              {copiedKey === pubCopyKey ? (
                                <Check className="w-3.5 h-3.5 text-[#166534] shrink-0" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-[#6B6B65] shrink-0" />
                              )}
                            </button>
                          </td>

                          {/* 4. Admin Login URL (1-click copy) */}
                          <td className="py-3.5 px-3">
                            <button
                              type="button"
                              onClick={() => handleCopyText(loginCopyKey, loginUrl)}
                              title={`Copy ${loginUrl}`}
                              className="min-h-[34px] px-2.5 rounded-lg border border-[#166534]/25 bg-[#166534]/5 hover:bg-[#166534]/12 text-[#166534] inline-flex items-center gap-1.5 max-w-[200px] cursor-pointer"
                            >
                              <span className="font-mono text-[11px] font-semibold truncate">
                                {copiedKey === loginCopyKey ? 'Copied!' : `/${slug}/login`}
                              </span>
                              {copiedKey === loginCopyKey ? (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 shrink-0" />
                              )}
                            </button>
                          </td>

                          {/* 5. Sales */}
                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            <p className="font-mono tabular-nums text-sm font-semibold text-[#141413]">
                              {formatMoney(rRevenue, restro.currencySymbol)}
                            </p>
                            <p className="mt-0.5 font-mono tabular-nums text-[11px] text-[#6B6B65]">
                              {activeKitchen} in kitchen
                            </p>
                          </td>

                          {/* 6. Orders & Net Profit */}
                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            <p
                              className={`font-mono tabular-nums text-sm font-semibold ${
                                rProfit >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
                              }`}
                            >
                              {formatMoney(rProfit, restro.currencySymbol)}
                            </p>
                            <p className="mt-0.5 font-mono tabular-nums text-[11px] text-[#6B6B65]">
                              {rOrders.length} {rOrders.length === 1 ? 'order' : 'orders'}
                            </p>
                          </td>

                          {/* 7. Four Action Items */}
                          <td className="py-3.5 pl-3 pr-5">
                            <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditRestaurant(restro)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenRestaurantMenu(restro.id)}
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Store className="w-3 h-3" />
                                Customer Menu
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenRestaurantKitchen(restro.id)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <ChefHat className="w-3 h-3" />
                                Kitchen Screen
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenRestaurantAdmin(restro.id)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-[#141413] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                P&amp;L &amp; Menu Admin
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SUB-TAB 1A: ADMIN EMAILS & PORTAL URLS ─────────────────────── */}
      {subTab === 'access' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Authorize New Admin Email */}
          <form
            onSubmit={handleAddGrant}
            className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                Authorize Admin Email
              </h2>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                Add any Restaurant Admin or Super Admin email address. Once added, they can log in
                using Email + Password or Email OTP.
              </p>
            </div>

            {grantError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {grantError}
              </div>
            )}
            {grantNotice && (
              <div className="p-3 rounded-xl bg-[#166534]/10 border border-[#166534]/25 text-xs text-[#14532D]">
                {grantNotice}
              </div>
            )}

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">
                  Admin Email Address
                </label>
                <input
                  type="email"
                  required
                  value={grantEmail}
                  onChange={(e) => setGrantEmail(e.target.value)}
                  placeholder="partner@restaurant.com"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">
                  Display Name (optional)
                </label>
                <input
                  type="text"
                  value={grantName}
                  onChange={(e) => setGrantName(e.target.value)}
                  placeholder="e.g. Rajeev Sharma"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">Role</label>
                  <select
                    value={grantRole}
                    onChange={(e) => setGrantRole(e.target.value as AuthRole)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold"
                  >
                    <option value="restro_admin">Restaurant Admin / Chef</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>

                {grantRole === 'restro_admin' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#575752] mb-1">
                        Kitchen Staff Title
                      </label>
                      <select
                        value={grantStaffTitle}
                        onChange={(e) => setGrantStaffTitle(e.target.value as StaffTitle)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold"
                      >
                        <option value="Kitchen Chef">Kitchen Chef</option>
                        <option value="Head Chef">Head Chef</option>
                        <option value="Manager">Manager</option>
                        <option value="Owner">Owner</option>
                        <option value="Cashier">Cashier</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#575752] mb-1">
                        Assigned Restaurant
                      </label>
                      <select
                        value={grantRestroId}
                        onChange={(e) => setGrantRestroId(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold"
                      >
                        {restaurants.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={grantBusy}
              className="w-full min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {grantBusy ? 'Authorizing...' : 'Grant Email Access'}
            </button>

            <div className="pt-4 border-t border-[#ECECE7] space-y-3 text-xs">
              <div className="space-y-1.5">
                <p className="font-semibold text-[#141413]">Live Super Admin Login URL</p>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0]">
                  <span className="font-mono text-[11px] text-[#575752] break-all">
                    {LIVE_APP_URL}/super-admin-login
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('super-url', `${LIVE_APP_URL}/super-admin-login`)}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#166534]/10 text-[#166534] font-semibold inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'super-url' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-[#141413]">
                  Restaurant Admin Login URLs (/{'{username}'}/login)
                </p>
                <div className="space-y-2">
                  {restaurants.map((restro) => {
                    const url = getRestaurantLoginUrl(restro.customUrl, restro.id, restro.username);
                    const key = `access-login-${restro.id}`;
                    return (
                      <div
                        key={restro.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0]"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#141413] text-[11px]">{restro.name}</p>
                          <p className="font-mono text-[11px] text-[#575752] break-all">{url}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(key, url)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#166534]/10 text-[#166534] font-semibold inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedKey === key ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </form>

          {/* Right: Active Authorized Emails List */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                Authorized Admin Emails (
                {adminEmailGrants.filter((g) => !isBootstrappedSuperAdmin(g.email)).length +
                  BOOTSTRAPPED_SUPER_ADMIN_EMAILS.length}
                )
              </h2>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                Every listed email can sign in with Password or Email OTP and is strictly scoped to
                its assigned role.
              </p>
            </div>

            <div className="divide-y divide-[#ECECE7]">
              {/* Primary Bootstrapped Super Admins */}
              {BOOTSTRAPPED_SUPER_ADMIN_EMAILS.map((ownerEmail) => (
                <div
                  key={ownerEmail}
                  className="py-3 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-[#141413] break-all">{ownerEmail}</p>
                    <p className="text-[11px] text-[#166534] font-medium">
                      Platform Owner · Super Admin (All Outlets)
                    </p>
                  </div>
                  <span className="text-[11px] text-[#6B6B65] shrink-0">Protected</span>
                </div>
              ))}

              {adminEmailGrants
                .filter((grant) => !isBootstrappedSuperAdmin(grant.email))
                .map((grant) => {
                  const restro = grant.restaurantId
                    ? restaurants.find((r) => r.id === grant.restaurantId)
                    : undefined;
                return (
                  <div
                    key={grant.email}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-[#141413] break-all">
                        {grant.email}
                      </p>
                      <p className="text-[11px] text-[#575752]">
                        {grant.displayName} ·{' '}
                        {grant.role === 'super_admin'
                          ? 'Super Admin (All Outlets)'
                          : `${grant.staffTitle || 'Restaurant Admin'} · ${restro?.name ?? grant.restaurantId ?? 'Assigned'}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveAdminEmailGrant(grant.email)}
                      aria-label={`Revoke ${grant.email}`}
                      className="min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] text-[#8E8E87] hover:text-[#B91C1C] hover:border-[#FECACA] inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 self-start sm:self-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Revoke
                    </button>
                  </div>
                );
              })}
            </div>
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
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
              <select
                aria-label="Filter by restaurant"
                value={filterRestaurantId}
                onChange={(e) => setFilterRestaurantId(e.target.value)}
                className="w-full sm:w-auto min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413]"
              >
                <option value="all">All Restaurants ({restaurants.length})</option>
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F2F2EE] overflow-x-auto no-scrollbar w-full sm:w-auto">
                {(
                  [
                    { key: 'active', label: 'Active in Kitchen' },
                    { key: 'placed', label: 'New' },
                    { key: 'preparing', label: 'Preparing' },
                    { key: 'ready', label: 'Ready' },
                    { key: 'completed', label: 'Completed' },
                    { key: 'cancelled', label: 'Cancelled' },
                    { key: 'all', label: 'All' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setFilterStatus(st.key)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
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

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-[#ECECE7]">
            {filteredLiveOrders.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6B6B65]">
                No orders matching this filter right now.
              </p>
            ) : (
              filteredLiveOrders.map((ord) => {
                const isBusy = busyOrderId === ord.id;
                const graceLeft =
                  ord.status === 'placed'
                    ? getKitchenAcceptLockSeconds(ord.createdAt, nowMs, serverClockOffsetMs)
                    : 0;
                return (
                  <div key={ord.id} className="py-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#141413] truncate">
                          {ord.restaurantName}
                        </p>
                        <p className="font-mono tabular-nums text-xs text-[#575752]">
                          #{ord.tokenNumber} ·{' '}
                          {ord.fulfillmentType === 'dine_in'
                            ? `Table ${ord.tableNumber ?? '—'}`
                            : ord.fulfillmentType === 'takeaway'
                              ? 'Takeaway'
                              : 'Counter Queue'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums text-sm font-semibold text-[#141413]">
                          {formatMoney(ord.total, '₹')}
                        </p>
                        <span
                          className={`text-xs font-semibold capitalize ${
                            ord.status === 'ready'
                              ? 'text-[#166534]'
                              : ord.status === 'preparing'
                                ? 'text-[#B45309]'
                                : ord.status === 'placed'
                                  ? 'text-[#B91C1C]'
                                  : ord.status === 'cancelled'
                                    ? 'text-[#991B1B]'
                                    : 'text-[#6B6B65]'
                          }`}
                        >
                          {ord.status}
                        </span>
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
                      <p className="text-[#575752] mt-0.5 leading-relaxed">
                        {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#6B6B65] font-mono tabular-nums inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Est. {ord.estimatedMinutes}m
                      </span>

                      <div>
                        {ord.status === 'placed' && (
                          <button
                            type="button"
                            disabled={isBusy || graceLeft > 0}
                            onClick={() => handleQuickStatus(ord.id, 'preparing')}
                            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold ${
                              graceLeft > 0
                                ? 'bg-[#E5E5E0] text-[#6B6B65] cursor-not-allowed'
                                : 'bg-[#D97706] hover:bg-[#B45309] text-white cursor-pointer'
                            }`}
                          >
                            {graceLeft > 0 ? `Wait ${graceLeft}s` : 'Start Prep'}
                          </button>
                        )}
                        {ord.status === 'preparing' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickStatus(ord.id, 'ready')}
                            className="min-h-[40px] px-4 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Ready
                          </button>
                        )}
                        {ord.status === 'ready' && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onPingCustomer(ord.id)}
                              className="min-h-[40px] px-3 rounded-lg bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Ping
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickStatus(ord.id, 'completed')}
                              className="min-h-[40px] px-3 rounded-lg border border-[#E5E5E0] text-[#141413] text-xs font-semibold cursor-pointer"
                            >
                              Complete
                            </button>
                          </div>
                        )}
                        {ord.status === 'completed' && (
                          <span className="inline-flex items-center gap-1 text-xs text-[#166534] font-medium">
                            <CheckCircle2 className="w-4 h-4" />
                            Served
                          </span>
                        )}
                        {ord.status === 'cancelled' && (
                          <span className="text-xs text-[#991B1B] font-medium">Cancelled</span>
                        )}
                      </div>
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
                    const graceLeft =
                      ord.status === 'placed'
                        ? getKitchenAcceptLockSeconds(ord.createdAt, nowMs, serverClockOffsetMs)
                        : 0;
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
                                    : ord.status === 'cancelled'
                                      ? 'text-[#991B1B]'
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
                              disabled={isBusy || graceLeft > 0}
                              onClick={() => handleQuickStatus(ord.id, 'preparing')}
                              className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold ${
                                graceLeft > 0
                                  ? 'bg-[#E5E5E0] text-[#6B6B65] cursor-not-allowed'
                                  : 'bg-[#D97706] hover:bg-[#B45309] text-white cursor-pointer'
                              }`}
                            >
                              {graceLeft > 0 ? `Wait ${graceLeft}s` : 'Start Prep'}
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
                          {ord.status === 'cancelled' && (
                            <span className="text-[11px] text-[#991B1B] font-medium">
                              Cancelled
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

      {/* ── SUB-TAB 3: MULTI-RESTAURANT DISH PUBLISHER & PAMPHLET SCANNER ── */}
      {subTab === 'dish_publisher' && (
        <div className="space-y-6">
          {selectedTargetRestaurant && (
            <MenuPamphletScanner
              restaurantName={selectedTargetRestaurant.name}
              existingCategories={Array.from(
                new Set(selectedTargetRestaurant.menu.map((m) => m.category).filter(Boolean))
              )}
              onImportDishes={(items) => onAddBulkDishes(selectedTargetRestaurant.id, items)}
              tone="light"
            />
          )}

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
              <CategorySelectField
                value={dishCategory}
                onChange={setDishCategory}
                existingCategories={Array.from(
                  new Set(
                    (selectedTargetRestaurant?.menu ?? []).map((m) => m.category).filter(Boolean)
                  )
                )}
                tone="light"
              />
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

            <DishImageUploadField
              previewUrl={dishImagePreview}
              hasCustomImage={Boolean(dishImageRef)}
              onUploadFile={handleSuperDishPhotoUpload}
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
                No dishes yet in this restaurant. Use the pamphlet scanner above or the form on the
                left to add dishes immediately.
              </p>
            ) : (
              <div className="divide-y divide-[#ECECE7] max-h-[520px] overflow-y-auto pr-1">
                {selectedTargetRestaurant.menu.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 first:pt-0 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.image || '/assets/dishes/special.jpg'}
                        alt={item.name}
                        className="h-9 w-9 rounded-lg object-cover border border-[#E5E5E0] shrink-0"
                      />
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
        </div>
      )}
      </div>

      {/* 80% Overlaid Restaurant Details Drawer */}
      <SuperAdminRestaurantDrawer
        restaurant={selectedDetailRestaurant}
        orders={orders}
        adminEmailGrants={adminEmailGrants}
        copiedKey={copiedKey}
        onCopyText={handleCopyText}
        onClose={() => setDetailRestroId(null)}
        onEdit={(restro) => openEditRestaurant(restro)}
        onOpenMenu={onOpenRestaurantMenu}
        onOpenTrack={onOpenRestaurantTrack}
        onOpenKitchen={onOpenRestaurantKitchen}
        onOpenAdmin={onOpenRestaurantAdmin}
      />
    </div>
  );
}
