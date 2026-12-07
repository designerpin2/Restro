import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  UtensilsCrossed,
  Clock,
  ChefHat,
  Store,
  ShieldCheck,
  ShoppingBag,
  BellRing,
  X,
  LogIn,
  LogOut,
} from 'lucide-react';
import { RESERVED_USERNAMES } from './firebase';
import { useLiveOrders } from './hooks/useLiveOrders';
import { CustomerMenuView } from './components/CustomerMenuView';
import { MenuItemModal } from './components/MenuItemModal';
import { CheckoutDrawer } from './components/CheckoutDrawer';
import { LiveOrderTracker } from './components/LiveOrderTracker';
import { KitchenDisplayView } from './components/KitchenDisplayView';
import { RestroAdminView } from './components/RestroAdminView';
import { SuperAdminView } from './components/SuperAdminView';
import { AuthLoginModal } from './components/AuthLoginModal';
import { SuperAdminLoginView } from './components/SuperAdminLoginView';
import { playCustomerReadyChime, playKitchenNewOrderBell } from './utils/sound';
import type {
  AuthSession,
  CartItem,
  CustomerPing,
  FulfillmentType,
  MenuItem,
  Order,
  PaymentMethod,
  VenueSettings,
} from './types/order';

type AppTab = 'menu' | 'track' | 'kitchen' | 'restro_admin' | 'super_admin';

const STORAGE_ORDERS_KEY = 'kasa_my_order_ids';
const STORAGE_CUSTOMER_KEY = 'kasa_customer_contact';

function detectSuperAdminLoginRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  return pathname === '/super-admin-login' || params.get('portal') === 'super-admin';
}

function readInitialQueryParams(): {
  tab: AppTab;
  restaurantId: string | null;
  restaurantSlug: string | null;
  fulfillment: FulfillmentType;
  table: string;
  openRestroLogin: boolean;
} {
  if (typeof window === 'undefined') {
    return {
      tab: 'menu',
      restaurantId: null,
      restaurantSlug: null,
      fulfillment: 'dine_in',
      table: '3',
      openRestroLogin: false,
    };
  }
  const pathname = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const table = params.get('table');
  const mode = params.get('mode');
  const legacyPathMatch = pathname.match(/^\/r\/([a-zA-Z0-9_-]+)/);
  const rootUsernameMatch = pathname.match(/^\/([a-zA-Z0-9][a-zA-Z0-9_-]{1,39})$/);
  const candidateSlug = rootUsernameMatch ? rootUsernameMatch[1].toLowerCase() : null;
  const restaurantSlug =
    candidateSlug && !RESERVED_USERNAMES.has(candidateSlug) ? candidateSlug : null;
  const restaurantId =
    params.get('restaurant') || (legacyPathMatch ? legacyPathMatch[1] : null);
  const openRestroLogin =
    params.get('portal') === 'restro-admin' || pathname === '/restro-login';

  // Public visitors can open menu, track, or kitchen directly; admin views require authentication
  const tab: AppTab = view === 'kitchen' || view === 'track' ? view : 'menu';

  if (mode === 'street') {
    return { tab, restaurantId, restaurantSlug, fulfillment: 'street_queue', table: '', openRestroLogin };
  }
  if (mode === 'takeaway') {
    return { tab, restaurantId, restaurantSlug, fulfillment: 'takeaway', table: '', openRestroLogin };
  }
  if (table) {
    return {
      tab,
      restaurantId,
      restaurantSlug,
      fulfillment: 'dine_in',
      table: table.slice(0, 12),
      openRestroLogin,
    };
  }
  return { tab, restaurantId, restaurantSlug, fulfillment: 'dine_in', table: '3', openRestroLogin };
}

export default function App() {
  const initialParams = useRef(readInitialQueryParams()).current;

  const [isSuperAdminRoute, setIsSuperAdminRoute] = useState<boolean>(detectSuperAdminLoginRoute);
  const [activeTab, setActiveTab] = useState<AppTab>(initialParams.tab);
  const [activeRestaurantId, setActiveRestaurantId] = useState<string>(
    initialParams.restaurantId ?? 'swad-41'
  );
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>(
    initialParams.fulfillment
  );
  const [tableNumber, setTableNumber] = useState<string>(initialParams.table);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(
    initialParams.openRestroLogin
  );
  const [postLoginTargetTab, setPostLoginTargetTab] = useState<AppTab>('restro_admin');

  const [customerName, setCustomerName] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_CUSTOMER_KEY) || '{}') as {
        name?: string;
      };
      return saved.name ?? '';
    } catch {
      return '';
    }
  });

  const [customerPhone, setCustomerPhone] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_CUSTOMER_KEY) || '{}') as {
        phone?: string;
      };
      return saved.phone ?? '';
    } catch {
      return '';
    }
  });

  const [myOrderIds, setMyOrderIds] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_ORDERS_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  const [selectedTrackedOrderId, setSelectedTrackedOrderId] = useState<string | null>(null);
  const [kitchenSoundEnabled, setKitchenSoundEnabled] = useState(true);
  const [incomingPingBanner, setIncomingPingBanner] = useState<{
    orderId: string;
    tokenNumber: number;
    message: string;
  } | null>(null);

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const kitchenSoundRef = useRef(kitchenSoundEnabled);
  kitchenSoundRef.current = kitchenSoundEnabled;
  const myOrderIdsRef = useRef(myOrderIds);
  myOrderIdsRef.current = myOrderIds;

  useEffect(() => {
    const onPopState = () => {
      setIsSuperAdminRoute(detectSuperAdminLoginRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleNewOrderEvent = useCallback((_order: Order) => {
    if (activeTabRef.current === 'kitchen' && kitchenSoundRef.current) {
      playKitchenNewOrderBell();
    }
  }, []);

  const handleOrderPingedEvent = useCallback(
    (payload: { orderId: string; ping: CustomerPing; order: Order }) => {
      if (myOrderIdsRef.current.includes(payload.orderId)) {
        playCustomerReadyChime();
        setIncomingPingBanner({
          orderId: payload.orderId,
          tokenNumber: payload.order.tokenNumber,
          message: payload.ping.message,
        });
      }
    },
    []
  );

  const {
    restaurants,
    orders,
    authSession,
    adminEmailGrants,
    pendingEmailLinkInfo,
    signInWithEmailPassword,
    verifyCurrentEmailAndContinue,
    resendVerificationEmail,
    sendPasswordReset,
    sendEmailOtpLink,
    completeEmailOtpSignIn,
    clearPendingEmailLink,
    signInWithGoogle,
    logout,
    lookupOrdersByPhone,
    createOrder,
    updateOrderStatus,
    pingCustomer,
    createRestaurant,
    updateRestaurant,
    addAdminEmailGrant,
    removeAdminEmailGrant,
    uploadDishImage,
    addDish,
    addBulkDishes,
    updateDish,
    deleteDish,
    addExpense,
    deleteExpense,
  } = useLiveOrders({
    onNewOrder: handleNewOrderEvent,
    onOrderPinged: handleOrderPingedEvent,
  });

  // Resolve clean root URL username (e.g. domain.com/swad41nangloi) to matching restaurant
  const resolvedSlugRef = useRef(false);
  useEffect(() => {
    const slug = initialParams.restaurantSlug;
    if (!slug || resolvedSlugRef.current || restaurants.length === 0) return;
    const match = restaurants.find(
      (r) =>
        r.username?.toLowerCase() === slug.toLowerCase() ||
        r.id.toLowerCase() === slug.toLowerCase()
    );
    if (match) {
      resolvedSlugRef.current = true;
      setActiveRestaurantId(match.id);
    }
  }, [initialParams.restaurantSlug, restaurants]);

  const isRestroAdmin = authSession?.role === 'restro_admin';
  const isSuperAdmin = authSession?.role === 'super_admin';
  const isAdminAuthenticated = Boolean(authSession);

  const activeRestaurant = useMemo(
    () => restaurants.find((r) => r.id === activeRestaurantId) ?? restaurants[0],
    [restaurants, activeRestaurantId]
  );

  const canManageActiveKitchen = useMemo(() => {
    if (isSuperAdmin) return true;
    if (isRestroAdmin) {
      return !authSession?.restaurantId || authSession.restaurantId === activeRestaurant.id;
    }
    return false;
  }, [isSuperAdmin, isRestroAdmin, authSession?.restaurantId, activeRestaurant.id]);

  // Auto-open the right login surface if user landed via an email OTP sign-in link on another device
  useEffect(() => {
    if (!pendingEmailLinkInfo || authSession) return;
    if (pendingEmailLinkInfo.role === 'super_admin') {
      setIsSuperAdminRoute(true);
    } else {
      if (pendingEmailLinkInfo.restaurantId) {
        setActiveRestaurantId(pendingEmailLinkInfo.restaurantId);
      }
      setIsLoginModalOpen(true);
    }
  }, [pendingEmailLinkInfo, authSession]);

  // If an already-authenticated admin opens a direct ?portal=restro-admin link, route them cleanly
  useEffect(() => {
    if (authSession && isLoginModalOpen) {
      setIsLoginModalOpen(false);
      if (authSession.restaurantId) {
        setActiveRestaurantId(authSession.restaurantId);
      }
      if (activeTab === 'menu') {
        setActiveTab(authSession.role === 'super_admin' ? 'super_admin' : postLoginTargetTab);
      }
    }
  }, [authSession, isLoginModalOpen, activeTab, postLoginTargetTab]);

  // If user logs out while on a protected tab, return cleanly to Menu
  useEffect(() => {
    if (!authSession && (activeTab === 'restro_admin' || activeTab === 'super_admin')) {
      setActiveTab('menu');
    } else if (isRestroAdmin && activeTab === 'super_admin') {
      setActiveTab('restro_admin');
    }
  }, [authSession, isRestroAdmin, activeTab]);

  const activeVenueSettings: VenueSettings = useMemo(
    () => ({
      venueName: activeRestaurant.name,
      venueSubtitle: activeRestaurant.subtitle,
      venueMode: activeRestaurant.venueMode,
      currencySymbol: activeRestaurant.currencySymbol,
      taxRate: activeRestaurant.taxRate,
      estimatedPrepMinutes: activeRestaurant.estimatedPrepMinutes,
      address: activeRestaurant.address,
      phoneNumbers: activeRestaurant.phoneNumbers,
    }),
    [activeRestaurant]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ORDERS_KEY, JSON.stringify(myOrderIds.slice(0, 30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [myOrderIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_CUSTOMER_KEY,
        JSON.stringify({ name: customerName, phone: customerPhone })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [customerName, customerPhone]);

  const handleSelectRestaurant = (nextId: string) => {
    if (nextId !== activeRestaurantId) {
      setActiveRestaurantId(nextId);
      setCart([]);
    }
  };

  const handleAddToCart = (cartItem: CartItem) => {
    setCart((prev) => [...prev, cartItem]);
  };

  const handleQuickAddItem = (item: MenuItem) => {
    const plateSizeGroup = item.modifiers.find((g) => g.id === 'plate-size');
    if (plateSizeGroup && plateSizeGroup.options.length > 1) {
      setCustomizingItem(item);
      return;
    }
    setCart((prev) => {
      const existingDefaultIdx = prev.findIndex(
        (c) =>
          c.menuItemId === item.id &&
          c.selectedModifiers.length === 0 &&
          !c.specialInstructions
      );
      if (existingDefaultIdx !== -1) {
        const next = [...prev];
        next[existingDefaultIdx] = {
          ...next[existingDefaultIdx],
          quantity: next[existingDefaultIdx].quantity + 1,
        };
        return next;
      }
      const fresh: CartItem = {
        cartItemId: `${item.id}-quick-${Date.now().toString(36)}`,
        menuItemId: item.id,
        name: item.name,
        basePrice: item.price,
        unitPrice: item.price,
        unitCost: item.costPrice || Math.round(item.price * 0.4),
        prepMinutes: item.prepMinutes,
        isVeg: item.isVeg,
        quantity: 1,
        selectedModifiers: [],
        specialInstructions: '',
      };
      return [...prev, fresh];
    });
  };

  const handleQuickDecrementItem = (menuItemId: string) => {
    setCart((prev) => {
      for (let i = prev.length - 1; i >= 0; i -= 1) {
        if (prev[i].menuItemId === menuItemId) {
          const next = [...prev];
          if (next[i].quantity > 1) {
            next[i] = { ...next[i], quantity: next[i].quantity - 1 };
          } else {
            next.splice(i, 1);
          }
          return next;
        }
      }
      return prev;
    });
  };

  const handleUpdateQuantity = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartItemId === cartItemId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  const handlePlaceOrder = async (paymentMethod: PaymentMethod): Promise<Order> => {
    const effectiveFulfillment: FulfillmentType =
      activeRestaurant.venueMode === 'street_counter' && fulfillmentType === 'dine_in'
        ? 'street_queue'
        : fulfillmentType;

    const created = await createOrder({
      restaurantId: activeRestaurant.id,
      fulfillmentType: effectiveFulfillment,
      tableNumber: effectiveFulfillment === 'dine_in' ? tableNumber : undefined,
      customerName,
      customerPhone,
      paymentMethod,
      items: cart,
    });

    setCart([]);
    setIsCheckoutOpen(false);
    setMyOrderIds((prev) => [created.id, ...prev.filter((id) => id !== created.id)]);
    setSelectedTrackedOrderId(created.id);
    setActiveTab('track');
    return created;
  };

  const handleOrderCombo = (items: MenuItem[]) => {
    const newCartItems: CartItem[] = items.map((item, idx) => ({
      cartItemId: `${item.id}-combo-${Date.now().toString(36)}-${idx}`,
      menuItemId: item.id,
      name: item.name,
      basePrice: item.price,
      unitPrice: item.price,
      unitCost: item.costPrice || Math.round(item.price * 0.4),
      prepMinutes: item.prepMinutes,
      isVeg: item.isVeg,
      quantity: 1,
      selectedModifiers: [],
      specialInstructions: '',
    }));
    setCart((prev) => [...prev, ...newCartItems]);
    setIsCheckoutOpen(true);
  };

  const handleReorder = (order: Order) => {
    if (order.restaurantId !== activeRestaurantId) {
      setActiveRestaurantId(order.restaurantId);
    }
    const clonedItems: CartItem[] = order.items.map((item, idx) => ({
      ...item,
      cartItemId: `${item.menuItemId}-reorder-${Date.now().toString(36)}-${idx}`,
    }));
    setCart(clonedItems);
    setActiveTab('menu');
    setIsCheckoutOpen(true);
  };

  const handleSimulateScan = (
    restaurantId: string,
    nextFulfillment: FulfillmentType,
    nextTable?: string
  ) => {
    handleSelectRestaurant(restaurantId);
    setFulfillmentType(nextFulfillment);
    if (nextTable) {
      setTableNumber(nextTable);
    }
    setActiveTab('menu');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenRestroLogin = (targetTab: AppTab = 'restro_admin') => {
    setPostLoginTargetTab(targetTab);
    setIsLoginModalOpen(true);
  };

  const handleRestroLoginSuccess = (session: AuthSession) => {
    setIsLoginModalOpen(false);
    if (session.restaurantId) {
      setActiveRestaurantId(session.restaurantId);
    }
    try {
      const current = new URL(window.location.href);
      if (current.searchParams.has('portal') || current.pathname === '/restro-login') {
        current.searchParams.delete('portal');
        const nextSearch = current.searchParams.toString();
        window.history.replaceState({}, '', nextSearch ? `/?${nextSearch}` : '/');
      }
    } catch {
      // Ignore history errors
    }
    setActiveTab(postLoginTargetTab);
  };

  const handleSuperAdminLoginSuccess = () => {
    setIsSuperAdminRoute(false);
    window.history.replaceState({}, '', '/');
    setActiveTab('super_admin');
  };

  const handleExitSuperAdminRoute = () => {
    setIsSuperAdminRoute(false);
    window.history.replaceState({}, '', '/');
    setActiveTab('menu');
  };

  const handleLogout = () => {
    logout();
    setActiveTab('menu');
  };

  // Dedicated Super Admin Login URL (/super-admin-login) — hidden from public navigation
  if (isSuperAdminRoute && !isSuperAdmin) {
    return (
      <SuperAdminLoginView
        pendingEmailLinkInfo={pendingEmailLinkInfo}
        onEmailPasswordSignIn={signInWithEmailPassword}
        onVerifyEmailContinue={verifyCurrentEmailAndContinue}
        onResendVerification={resendVerificationEmail}
        onSendPasswordReset={sendPasswordReset}
        onSendEmailOtp={sendEmailOtpLink}
        onCompleteEmailOtp={completeEmailOtpSignIn}
        onClearPendingEmailLink={clearPendingEmailLink}
        onGoogleSignIn={signInWithGoogle}
        onSuccess={handleSuperAdminLoginSuccess}
        onExit={handleExitSuperAdminRoute}
      />
    );
  }

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const myActiveOrdersCount = orders.filter(
    (o) => myOrderIds.includes(o.id) && o.status !== 'completed'
  ).length;
  const kitchenActiveCount = orders.filter(
    (o) =>
      o.restaurantId === activeRestaurant.id &&
      (o.status === 'placed' || o.status === 'preparing')
  ).length;

  const isDarkHeader = activeTab === 'kitchen' && canManageActiveKitchen;

  // Public nav NEVER displays Restro Admin or Super Admin
  const desktopNavItems: { id: AppTab; label: string }[] = [
    { id: 'menu', label: 'Menu' },
    {
      id: 'track',
      label: myActiveOrdersCount > 0 ? `Track (${myActiveOrdersCount})` : 'Track',
    },
    {
      id: 'kitchen',
      label: kitchenActiveCount > 0 ? `Kitchen (${kitchenActiveCount})` : 'Kitchen',
    },
    ...(isAdminAuthenticated ? [{ id: 'restro_admin' as const, label: 'Restro Admin' }] : []),
    ...(isSuperAdmin ? [{ id: 'super_admin' as const, label: 'Super Admin' }] : []),
  ];

  return (
    <div
      className={`min-h-screen flex flex-col ${
        isDarkHeader ? 'bg-[#121312]' : 'bg-[#F7F7F5]'
      }`}
    >
      {/* Top Bar Contract: 1-line Brand — Clean Role-Gated Nav — Single Action Cluster */}
      <header
        className={`no-print sticky top-0 z-40 h-14 sm:h-16 border-b backdrop-blur-md transition-colors ${
          isDarkHeader
            ? 'bg-[#121312]/92 border-[#252825] text-white'
            : 'bg-white/92 border-[#E5E5E0] text-[#141413]'
        }`}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className="font-display text-xl font-semibold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            {activeTab === 'super_admin' ? 'Swad Platform' : activeRestaurant.name}
          </button>

          <nav
            className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium"
            aria-label="Primary navigation"
          >
            {desktopNavItems.map((nav) => {
              const isActive = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    isActive
                      ? isDarkHeader
                        ? 'text-white border-[#86EFAC]'
                        : 'text-[#141413] border-[#166534]'
                      : isDarkHeader
                        ? 'text-[#A3A6A1] border-transparent hover:text-white'
                        : 'text-[#575752] border-transparent hover:text-[#141413]'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {(activeTab === 'menu' || (activeTab === 'kitchen' && !canManageActiveKitchen)) && (
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(true)}
                className="min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-[#166534] text-white hover:bg-[#14532D] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                {cartItemCount > 0 ? `Bag (${cartItemCount})` : 'Order Bag'}
              </button>
            )}

            {!isAdminAuthenticated ? (
              <button
                type="button"
                onClick={() => handleOpenRestroLogin('restro_admin')}
                className={`min-h-[40px] px-3.5 sm:px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isDarkHeader
                    ? 'bg-[#F3F3EF] text-[#121312] hover:bg-white'
                    : 'border border-[#E5E5E0] bg-white text-[#141413] hover:bg-[#F2F2EE]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Login
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isDarkHeader
                    ? 'bg-[#272B27] text-[#E5E7E3] hover:bg-[#353A35]'
                    : 'border border-[#E5E5E0] bg-white text-[#141413] hover:bg-[#F2F2EE]'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Real-Time Customer Ping Toast */}
      {incomingPingBanner && activeTab !== 'track' && (
        <div
          role="status"
          className="no-print sticky top-14 sm:top-16 z-30 bg-[#166534] text-white px-4 py-3 border-b border-[#14532D]"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedTrackedOrderId(incomingPingBanner.orderId);
                setActiveTab('track');
                setIncomingPingBanner(null);
              }}
              className="flex items-center gap-2.5 text-left text-xs sm:text-sm font-medium cursor-pointer"
            >
              <BellRing className="w-4 h-4 shrink-0" />
              <span>{incomingPingBanner.message}</span>
            </button>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setIncomingPingBanner(null)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'menu' && (
          <CustomerMenuView
            restaurant={activeRestaurant}
            restaurants={restaurants}
            cart={cart}
            fulfillmentType={fulfillmentType}
            tableNumber={tableNumber}
            activeOrderCount={myActiveOrdersCount}
            canSwitchOutlets={isSuperAdmin}
            onSelectRestaurant={handleSelectRestaurant}
            onFulfillmentChange={setFulfillmentType}
            onTableNumberChange={setTableNumber}
            onSelectItem={setCustomizingItem}
            onQuickAddItem={handleQuickAddItem}
            onQuickDecrementItem={handleQuickDecrementItem}
            onOpenCart={() => setIsCheckoutOpen(true)}
            onOpenTracker={() => setActiveTab('track')}
          />
        )}

        {activeTab === 'track' && (
          <LiveOrderTracker
            orders={orders}
            activeOrderIds={myOrderIds}
            selectedOrderId={selectedTrackedOrderId}
            customerPhone={customerPhone}
            settings={activeVenueSettings}
            onSelectOrder={setSelectedTrackedOrderId}
            onOrderMore={() => setActiveTab('menu')}
            onLookupHistoryByPhone={lookupOrdersByPhone}
            onReorder={handleReorder}
          />
        )}

        {activeTab === 'kitchen' && (
          <KitchenDisplayView
            orders={orders}
            restaurants={restaurants}
            activeRestaurant={activeRestaurant}
            settings={activeVenueSettings}
            soundEnabled={kitchenSoundEnabled}
            isAdminAuthenticated={isAdminAuthenticated}
            canManageActiveOutlet={canManageActiveKitchen}
            canSwitchOutlets={isSuperAdmin}
            onSelectRestaurant={handleSelectRestaurant}
            onToggleSound={() => setKitchenSoundEnabled((v) => !v)}
            onOpenLogin={() => handleOpenRestroLogin('kitchen')}
            onOpenMenu={() => setActiveTab('menu')}
            onSelectItem={setCustomizingItem}
            onQuickAddItem={handleQuickAddItem}
            onOrderCombo={handleOrderCombo}
            onUpdateStatus={updateOrderStatus}
            onPingCustomer={pingCustomer}
            onUpdateRestaurant={updateRestaurant}
            onUploadDishImage={uploadDishImage}
            onAddDish={addDish}
            onAddBulkDishes={addBulkDishes}
            onUpdateDish={updateDish}
            onDeleteDish={deleteDish}
          />
        )}

        {activeTab === 'restro_admin' && isAdminAuthenticated && (
          <RestroAdminView
            restaurants={restaurants}
            activeRestaurant={activeRestaurant}
            orders={orders}
            adminEmailGrants={adminEmailGrants}
            currentUserEmail={authSession?.email}
            canSwitchOutlets={isSuperAdmin}
            onSelectRestaurant={handleSelectRestaurant}
            onUpdateRestaurant={updateRestaurant}
            onUploadDishImage={uploadDishImage}
            onAddDish={addDish}
            onAddBulkDishes={addBulkDishes}
            onUpdateDish={updateDish}
            onDeleteDish={deleteDish}
            onAddAdminEmailGrant={addAdminEmailGrant}
            onRemoveAdminEmailGrant={removeAdminEmailGrant}
            onAddExpense={addExpense}
            onDeleteExpense={deleteExpense}
            onUpdateOrderStatus={updateOrderStatus}
            onSimulateScan={handleSimulateScan}
          />
        )}

        {activeTab === 'super_admin' && isSuperAdmin && (
          <SuperAdminView
            restaurants={restaurants}
            orders={orders}
            adminEmailGrants={adminEmailGrants}
            onCreateRestaurant={createRestaurant}
            onUpdateRestaurant={updateRestaurant}
            onAddAdminEmailGrant={addAdminEmailGrant}
            onRemoveAdminEmailGrant={removeAdminEmailGrant}
            onUploadDishImage={uploadDishImage}
            onAddDish={addDish}
            onAddBulkDishes={addBulkDishes}
            onUpdateOrderStatus={updateOrderStatus}
            onPingCustomer={pingCustomer}
            onOpenRestaurantMenu={(id) => {
              handleSelectRestaurant(id);
              setActiveTab('menu');
            }}
            onOpenRestaurantKitchen={(id) => {
              handleSelectRestaurant(id);
              setActiveTab('kitchen');
            }}
            onOpenRestaurantAdmin={(id) => {
              handleSelectRestaurant(id);
              setActiveTab('restro_admin');
            }}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation — Public sees ONLY Menu, Track, Kitchen, Login */}
      <nav
        aria-label="Mobile navigation"
        className={`no-print md:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t backdrop-blur-md grid items-center ${
          isSuperAdmin ? 'grid-cols-5' : 'grid-cols-4'
        } ${
          isDarkHeader
            ? 'bg-[#121312]/95 border-[#252825] text-[#A3A6A1]'
            : 'bg-white/95 border-[#E5E5E0] text-[#575752]'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('menu')}
          className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'menu' ? (isDarkHeader ? 'text-[#86EFAC]' : 'text-[#166534]') : ''
          }`}
        >
          <UtensilsCrossed className="w-5 h-5" />
          <span className="text-[10px] font-medium tracking-tight">Menu</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('track')}
          className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'track' ? (isDarkHeader ? 'text-[#86EFAC]' : 'text-[#166534]') : ''
          }`}
        >
          <Clock className="w-5 h-5" />
          <span className="text-[10px] font-medium tracking-tight">Track</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('kitchen')}
          className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'kitchen' ? (isDarkHeader ? 'text-[#86EFAC]' : 'text-[#166534]') : ''
          }`}
        >
          <ChefHat className="w-5 h-5" />
          <span className="text-[10px] font-medium tracking-tight">Kitchen</span>
        </button>

        {!isAdminAuthenticated ? (
          <button
            type="button"
            onClick={() => handleOpenRestroLogin('restro_admin')}
            className="h-full flex flex-col items-center justify-center gap-1 transition-colors"
          >
            <LogIn className="w-5 h-5" />
            <span className="text-[10px] font-medium tracking-tight">Login</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setActiveTab('restro_admin')}
            className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'restro_admin'
                ? isDarkHeader
                  ? 'text-[#86EFAC]'
                  : 'text-[#166534]'
                : ''
            }`}
          >
            <Store className="w-5 h-5" />
            <span className="text-[10px] font-medium tracking-tight">Restro</span>
          </button>
        )}

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('super_admin')}
            className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'super_admin'
                ? isDarkHeader
                  ? 'text-[#86EFAC]'
                  : 'text-[#166534]'
                : ''
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[10px] font-medium tracking-tight">Super</span>
          </button>
        )}
      </nav>

      {/* Restaurant Admin Login Modal */}
      <AuthLoginModal
        isOpen={isLoginModalOpen}
        restaurantName={activeRestaurant.name}
        defaultRestaurantId={activeRestaurant.id}
        pendingEmailLinkInfo={pendingEmailLinkInfo}
        onEmailPasswordSignIn={signInWithEmailPassword}
        onVerifyEmailContinue={verifyCurrentEmailAndContinue}
        onResendVerification={resendVerificationEmail}
        onSendPasswordReset={sendPasswordReset}
        onSendEmailOtp={sendEmailOtpLink}
        onCompleteEmailOtp={completeEmailOtpSignIn}
        onClearPendingEmailLink={clearPendingEmailLink}
        onGoogleSignIn={signInWithGoogle}
        onSuccess={handleRestroLoginSuccess}
        onClose={() => setIsLoginModalOpen(false)}
      />

      {/* Customization Modal */}
      {customizingItem && (
        <MenuItemModal
          item={customizingItem}
          currencySymbol={activeRestaurant.currencySymbol}
          onClose={() => setCustomizingItem(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {/* Checkout & Payment Drawer */}
      <CheckoutDrawer
        isOpen={isCheckoutOpen}
        items={cart}
        settings={activeVenueSettings}
        fulfillmentType={fulfillmentType}
        tableNumber={tableNumber}
        customerName={customerName}
        customerPhone={customerPhone}
        onFulfillmentChange={setFulfillmentType}
        onTableNumberChange={setTableNumber}
        onCustomerNameChange={setCustomerName}
        onCustomerPhoneChange={setCustomerPhone}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveCartItem}
        onPlaceOrder={handlePlaceOrder}
        onClose={() => setIsCheckoutOpen(false)}
      />
    </div>
  );
}
