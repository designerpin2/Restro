import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  UtensilsCrossed,
  Clock,
  ChefHat,
  Store,
  ShieldCheck,
  ShoppingBag,
  BellRing,
  X,
  LogOut,
  Menu,
  ClipboardCheck,
  Building2,
  Mail,
  BarChart3,
  Activity,
  Sparkles,
  BookOpen,
  IndianRupee,
  Receipt,
  Users,
  QrCode,
} from 'lucide-react';
import {
  buildAppUrl,
  getRestaurantRouteSlug,
  parseLocationRoute,
  type AppTab,
  type KitchenSubTab,
  type RestroAdminSubTab,
  type SuperAdminSubTab,
} from './utils/routes';
import { useLiveOrders } from './hooks/useLiveOrders';
import { CustomerMenuView } from './components/CustomerMenuView';
import { MenuItemModal } from './components/MenuItemModal';
import { CheckoutDrawer } from './components/CheckoutDrawer';
import { LiveOrderTracker } from './components/LiveOrderTracker';
import { KitchenDisplayView } from './components/KitchenDisplayView';
import { RestroAdminView } from './components/RestroAdminView';
import { SuperAdminView } from './components/SuperAdminView';
import { KasaQrLogo } from './components/KasaQrLogo';
import { RestroAdminLoginView } from './components/RestroAdminLoginView';
import { SuperAdminLoginView } from './components/SuperAdminLoginView';
import { HomePage } from './components/HomePage';
import { StoriesIndexView } from './components/StoriesIndexView';
import { StoryDetailView } from './components/StoryDetailView';
import { PublicOnboardingTrackerView } from './components/PublicOnboardingTrackerView';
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

interface RestroLoginRouteState {
  isRestroLogin: boolean;
  slug: string | null;
}

const STORAGE_ORDERS_KEY = 'kasa_my_order_ids';
const STORAGE_CUSTOMER_KEY = 'kasa_customer_contact';

function hasEmailAuthQueryParams(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.has('oobCode') || params.has('apiKey') || params.has('emailOtp');
}

export default function App() {
  const initialRoute = useRef(parseLocationRoute()).current;

  const [isSuperAdminRoute, setIsSuperAdminRoute] = useState<boolean>(
    initialRoute.isSuperAdminLogin
  );
  const [restroLoginRoute, setRestroLoginRoute] = useState<RestroLoginRouteState>({
    isRestroLogin: initialRoute.isRestroLogin,
    slug: initialRoute.restroLoginSlug,
  });
  const [showHomePage, setShowHomePage] = useState<boolean>(initialRoute.isHomePage);
  const [isStoriesIndex, setIsStoriesIndex] = useState<boolean>(initialRoute.isStoriesIndex);
  const [activeStorySlug, setActiveStorySlug] = useState<string | null>(initialRoute.storySlug);
  const [onboardingTrackingCode, setOnboardingTrackingCode] = useState<string | null>(
    initialRoute.onboardingTrackingCode
  );
  const [activeTab, setActiveTab] = useState<AppTab>(initialRoute.tab);
  const [kitchenSubTab, setKitchenSubTab] = useState<KitchenSubTab>(initialRoute.kitchenSubTab);
  const [restroAdminSubTab, setRestroAdminSubTab] = useState<RestroAdminSubTab>(
    initialRoute.restroAdminSubTab
  );
  const [superAdminSubTab, setSuperAdminSubTab] = useState<SuperAdminSubTab>(
    initialRoute.superAdminSubTab
  );
  const [activeRestaurantId, setActiveRestaurantId] = useState<string>(
    initialRoute.restaurantId ?? 'swad-41'
  );
  const [pendingRouteSlug, setPendingRouteSlug] = useState<string | null>(
    initialRoute.restaurantSlug
  );
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>(
    initialRoute.fulfillment
  );
  const [tableNumber, setTableNumber] = useState<string>(initialRoute.table);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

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
  const restaurantsRef = useRef<{ id: string; username?: string }[]>([]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseLocationRoute();
      setIsSuperAdminRoute(parsed.isSuperAdminLogin);
      setRestroLoginRoute({
        isRestroLogin: parsed.isRestroLogin,
        slug: parsed.restroLoginSlug,
      });
      setShowHomePage(parsed.isHomePage);
      setIsStoriesIndex(parsed.isStoriesIndex);
      setActiveStorySlug(parsed.storySlug);
      setOnboardingTrackingCode(parsed.onboardingTrackingCode);
      setActiveTab(parsed.tab);
      setKitchenSubTab(parsed.kitchenSubTab);
      setRestroAdminSubTab(parsed.restroAdminSubTab);
      setSuperAdminSubTab(parsed.superAdminSubTab);
      setFulfillmentType(parsed.fulfillment);
      setTableNumber(parsed.table);
      if (parsed.restaurantId) {
        setActiveRestaurantId(parsed.restaurantId);
      }
      if (parsed.restaurantSlug) {
        const match = restaurantsRef.current.find(
          (r) =>
            r.username?.toLowerCase() === parsed.restaurantSlug?.toLowerCase() ||
            r.id.toLowerCase() === parsed.restaurantSlug?.toLowerCase()
        );
        if (match) {
          setActiveRestaurantId(match.id);
          setPendingRouteSlug(null);
        } else {
          setPendingRouteSlug(parsed.restaurantSlug);
        }
      } else {
        setPendingRouteSlug(null);
      }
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
    authStatusLoaded,
    adminEmailGrants,
    pendingEmailLinkInfo,
    serverClockOffsetMs,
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
    cancelOrder,
    confirmOrderPayment,
    updateOrderStatus,
    pingCustomer,
    createRestaurant,
    updateRestaurant,
    deleteRestaurant,
    restoreRestaurant,
    addAdminEmailGrant,
    removeAdminEmailGrant,
    uploadDishImage,
    addDish,
    addBulkDishes,
    updateDish,
    deleteDish,
    addMenuCategory,
    renameMenuCategory,
    deleteMenuCategory,
    addExpense,
    deleteExpense,
  } = useLiveOrders({
    onNewOrder: handleNewOrderEvent,
    onOrderPinged: handleOrderPingedEvent,
  });

  restaurantsRef.current = restaurants;

  // Resolve URL username/slug (e.g. /restaurant/swad41nangloi/menu) to matching restaurant
  useEffect(() => {
    if (!pendingRouteSlug || restaurants.length === 0) return;
    const match = restaurants.find(
      (r) =>
        r.username?.toLowerCase() === pendingRouteSlug.toLowerCase() ||
        r.id.toLowerCase() === pendingRouteSlug.toLowerCase()
    );
    if (match) {
      setActiveRestaurantId(match.id);
      setPendingRouteSlug(null);
    }
  }, [pendingRouteSlug, restaurants]);

  const isRestroAdmin = authSession?.role === 'restro_admin';
  const isSuperAdmin = authSession?.role === 'super_admin';
  const isAdminAuthenticated = Boolean(authSession);

  const liveRestaurants = useMemo(() => {
    const nonDeleted = restaurants.filter((r) => !r.deletedAt);
    return nonDeleted.length > 0 ? nonDeleted : restaurants;
  }, [restaurants]);

  const activeRestaurant = useMemo(
    () =>
      liveRestaurants.find((r) => r.id === activeRestaurantId) ??
      restaurants.find((r) => r.id === activeRestaurantId) ??
      liveRestaurants[0] ??
      restaurants[0],
    [liveRestaurants, restaurants, activeRestaurantId]
  );

  // When a Restaurant Admin is signed in, always scope their Admin & Kitchen workspace to their own outlet
  const adminManagedRestaurant = useMemo(() => {
    if (isRestroAdmin && authSession?.restaurantId) {
      return restaurants.find((r) => r.id === authSession.restaurantId) ?? activeRestaurant;
    }
    return activeRestaurant;
  }, [isRestroAdmin, authSession?.restaurantId, restaurants, activeRestaurant]);

  const canManageActiveKitchen = useMemo(() => {
    if (isSuperAdmin) return true;
    if (isRestroAdmin) {
      return !authSession?.restaurantId || authSession.restaurantId === adminManagedRestaurant.id;
    }
    return false;
  }, [isSuperAdmin, isRestroAdmin, authSession?.restaurantId, adminManagedRestaurant.id]);

  // Automatically sync activeRestaurantId whenever a Restaurant Admin session restores or switches tabs
  useEffect(() => {
    if (!isRestroAdmin || !authSession?.restaurantId) return;
    const assignedExists = restaurants.some((r) => r.id === authSession.restaurantId);
    if (assignedExists && activeRestaurantId !== authSession.restaurantId) {
      setActiveRestaurantId(authSession.restaurantId);
    }
  }, [isRestroAdmin, authSession?.restaurantId, restaurants, activeRestaurantId]);

  const restroLoginMatch = useMemo(() => {
    if (!restroLoginRoute.isRestroLogin) return null;
    if (!restroLoginRoute.slug) {
      return { restaurant: activeRestaurant, notFoundSlug: null as string | null };
    }
    const slugLower = restroLoginRoute.slug.toLowerCase();
    const matched = restaurants.find(
      (r) => r.username?.toLowerCase() === slugLower || r.id.toLowerCase() === slugLower
    );
    if (matched) {
      return { restaurant: matched, notFoundSlug: null as string | null };
    }
    return { restaurant: activeRestaurant, notFoundSlug: restroLoginRoute.slug };
  }, [restroLoginRoute, restaurants, activeRestaurant]);

  // Auto-open the right login surface if user landed via an email OTP sign-in link on another device
  useEffect(() => {
    if (!pendingEmailLinkInfo || authSession) return;
    if (pendingEmailLinkInfo.role === 'super_admin') {
      setIsSuperAdminRoute(true);
    } else {
      const matched = pendingEmailLinkInfo.restaurantId
        ? restaurants.find((r) => r.id === pendingEmailLinkInfo.restaurantId)
        : null;
      if (matched) {
        setActiveRestaurantId(matched.id);
      }
      setRestroLoginRoute((prev) => ({
        isRestroLogin: true,
        slug: matched?.username || matched?.id || prev.slug,
      }));
    }
  }, [pendingEmailLinkInfo, authSession, restaurants]);

  // Helper to push a canonical browser URL whenever the user navigates between pages or tabs
  const pushCanonicalUrl = useCallback(
    (overrides?: {
      isHomePage?: boolean;
      isStoriesIndex?: boolean;
      storySlug?: string | null;
      onboardingTrackingCode?: string | null;
      isSuperAdminLogin?: boolean;
      isRestroLogin?: boolean;
      restaurantSlug?: string;
      tab?: AppTab;
      kitchenSubTab?: KitchenSubTab;
      restroAdminSubTab?: RestroAdminSubTab;
      superAdminSubTab?: SuperAdminSubTab;
      canManageKitchen?: boolean;
      preserveSearch?: string;
      replace?: boolean;
    }) => {
      if (typeof window === 'undefined' || hasEmailAuthQueryParams()) return;
      const nextUrl = buildAppUrl({
        isHomePage: overrides?.isHomePage ?? showHomePage,
        isStoriesIndex: overrides?.isStoriesIndex ?? isStoriesIndex,
        storySlug:
          overrides && 'storySlug' in overrides ? overrides.storySlug : activeStorySlug,
        onboardingTrackingCode:
          overrides && 'onboardingTrackingCode' in overrides
            ? overrides.onboardingTrackingCode
            : onboardingTrackingCode,
        isSuperAdminLogin: overrides?.isSuperAdminLogin ?? isSuperAdminRoute,
        isRestroLogin: overrides?.isRestroLogin ?? restroLoginRoute.isRestroLogin,
        restaurantSlug: overrides?.restaurantSlug ?? getRestaurantRouteSlug(activeRestaurant),
        tab: overrides?.tab ?? activeTab,
        kitchenSubTab: overrides?.kitchenSubTab ?? kitchenSubTab,
        restroAdminSubTab: overrides?.restroAdminSubTab ?? restroAdminSubTab,
        superAdminSubTab: overrides?.superAdminSubTab ?? superAdminSubTab,
        canManageKitchen: overrides?.canManageKitchen ?? canManageActiveKitchen,
        preserveSearch: overrides?.preserveSearch,
      });
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl === currentUrl) return;
      try {
        if (overrides?.replace) {
          window.history.replaceState({}, '', nextUrl);
        } else {
          window.history.pushState({}, '', nextUrl);
        }
      } catch {
        // Ignore history errors
      }
    },
    [
      showHomePage,
      isStoriesIndex,
      activeStorySlug,
      isSuperAdminRoute,
      restroLoginRoute.isRestroLogin,
      activeRestaurant,
      activeTab,
      kitchenSubTab,
      restroAdminSubTab,
      superAdminSubTab,
      canManageActiveKitchen,
    ]
  );

  // If an already-authenticated admin visits /restaurant/<username>/login, route restaurant users
  // directly to their Menu homepage (/restaurant/<username>/menu) and Super Admin to /super-admin/outlets
  useEffect(() => {
    if (authSession && restroLoginRoute.isRestroLogin) {
      const targetId =
        authSession.restaurantId || restroLoginMatch?.restaurant.id || activeRestaurantId;
      const target = restaurants.find((r) => r.id === targetId) ?? activeRestaurant;
      const targetTab: AppTab = authSession.role === 'super_admin' ? 'super_admin' : 'menu';
      setActiveRestaurantId(target.id);
      setPendingRouteSlug(null);
      setRestroLoginRoute({ isRestroLogin: false, slug: null });
      setShowHomePage(false);
      setActiveTab(targetTab);
      pushCanonicalUrl({
        isHomePage: false,
        isSuperAdminLogin: false,
        isRestroLogin: false,
        restaurantSlug: getRestaurantRouteSlug(target),
        tab: targetTab,
        superAdminSubTab: 'restaurants',
        replace: true,
      });
    }
  }, [
    authSession,
    restroLoginRoute.isRestroLogin,
    restroLoginMatch,
    activeRestaurantId,
    restaurants,
    activeRestaurant,
    pushCanonicalUrl,
  ]);

  // If a signed-in user lands on root /, Restaurant Users go straight to /restaurant/<username>/menu
  // (Menu as homepage, NOT outlet details) and Super Admin goes to /super-admin/outlets
  useEffect(() => {
    if (authSession && showHomePage && !isSuperAdminRoute && !restroLoginRoute.isRestroLogin) {
      const target =
        authSession.role === 'restro_admin' && authSession.restaurantId
          ? restaurants.find((r) => r.id === authSession.restaurantId) ?? activeRestaurant
          : activeRestaurant;
      const targetTab: AppTab = authSession.role === 'super_admin' ? 'super_admin' : 'menu';
      setShowHomePage(false);
      setActiveTab(targetTab);
      pushCanonicalUrl({
        isHomePage: false,
        isSuperAdminLogin: false,
        isRestroLogin: false,
        restaurantSlug: getRestaurantRouteSlug(target),
        tab: targetTab,
        replace: true,
      });
    }
  }, [
    authSession,
    showHomePage,
    isSuperAdminRoute,
    restroLoginRoute.isRestroLogin,
    restaurants,
    activeRestaurant,
    pushCanonicalUrl,
  ]);

  // Guard protected routes only after Firebase Auth has finished restoring session
  useEffect(() => {
    if (!authStatusLoaded) return;
    if (!authSession && activeTab === 'restro_admin') {
      const slug = getRestaurantRouteSlug(activeRestaurant);
      setRestroLoginRoute({ isRestroLogin: true, slug });
      setActiveTab('menu');
      pushCanonicalUrl({
        isHomePage: false,
        isRestroLogin: true,
        restaurantSlug: slug,
        tab: 'menu',
        replace: true,
      });
    } else if (!authSession && activeTab === 'super_admin') {
      setIsSuperAdminRoute(true);
      setActiveTab('menu');
      pushCanonicalUrl({
        isHomePage: false,
        isSuperAdminLogin: true,
        tab: 'menu',
        replace: true,
      });
    } else if (isRestroAdmin && activeTab === 'super_admin') {
      setActiveTab('menu');
      pushCanonicalUrl({
        isHomePage: false,
        restaurantSlug: getRestaurantRouteSlug(adminManagedRestaurant),
        tab: 'menu',
        replace: true,
      });
    }
  }, [
    authStatusLoaded,
    authSession,
    isRestroAdmin,
    activeTab,
    activeRestaurant,
    adminManagedRestaurant,
    pushCanonicalUrl,
  ]);

  // Canonicalize legacy/short URLs (e.g. /swad41nangloi -> /restaurant/swad41nangloi/menu)
  useEffect(() => {
    if (restaurants.length === 0 || pendingRouteSlug || hasEmailAuthQueryParams()) return;
    if (!authStatusLoaded && (activeTab === 'restro_admin' || activeTab === 'super_admin' || activeTab === 'kitchen')) {
      return;
    }
    const slug =
      restroLoginRoute.isRestroLogin && restroLoginRoute.slug
        ? restroLoginRoute.slug
        : getRestaurantRouteSlug(activeRestaurant);
    pushCanonicalUrl({
      restaurantSlug: slug,
      preserveSearch: window.location.search,
      replace: true,
    });
  }, [
    restaurants.length,
    pendingRouteSlug,
    authStatusLoaded,
    activeTab,
    restroLoginRoute.isRestroLogin,
    restroLoginRoute.slug,
    activeRestaurant,
    pushCanonicalUrl,
  ]);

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
      upiId: activeRestaurant.upiId,
      upiPayeeName: activeRestaurant.upiPayeeName,
    }),
    [activeRestaurant]
  );

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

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

  const handleNavigateTab = useCallback(
    (nextTab: AppTab, overrideRestaurantId?: string) => {
      const targetRestro = overrideRestaurantId
        ? restaurants.find((r) => r.id === overrideRestaurantId) ?? activeRestaurant
        : activeRestaurant;
      if (overrideRestaurantId && overrideRestaurantId !== activeRestaurantId) {
        setActiveRestaurantId(overrideRestaurantId);
        setCart([]);
      }
      setShowHomePage(false);
      setIsSuperAdminRoute(false);
      setRestroLoginRoute({ isRestroLogin: false, slug: null });
      setActiveTab(nextTab);
      pushCanonicalUrl({
        isHomePage: false,
        isSuperAdminLogin: false,
        isRestroLogin: false,
        restaurantSlug: getRestaurantRouteSlug(targetRestro),
        tab: nextTab,
      });
    },
    [restaurants, activeRestaurant, activeRestaurantId, pushCanonicalUrl]
  );

  const handleKitchenSubTabChange = useCallback(
    (nextSub: KitchenSubTab) => {
      setKitchenSubTab(nextSub);
      pushCanonicalUrl({
        tab: 'kitchen',
        kitchenSubTab: nextSub,
        restaurantSlug: getRestaurantRouteSlug(
          isRestroAdmin ? adminManagedRestaurant : activeRestaurant
        ),
        canManageKitchen: canManageActiveKitchen,
      });
    },
    [isRestroAdmin, adminManagedRestaurant, activeRestaurant, canManageActiveKitchen, pushCanonicalUrl]
  );

  const handleRestroAdminSubTabChange = useCallback(
    (nextSub: RestroAdminSubTab) => {
      setRestroAdminSubTab(nextSub);
      pushCanonicalUrl({
        tab: 'restro_admin',
        restroAdminSubTab: nextSub,
        restaurantSlug: getRestaurantRouteSlug(adminManagedRestaurant),
      });
    },
    [adminManagedRestaurant, pushCanonicalUrl]
  );

  const handleSuperAdminSubTabChange = useCallback(
    (nextSub: SuperAdminSubTab) => {
      setSuperAdminSubTab(nextSub);
      pushCanonicalUrl({
        tab: 'super_admin',
        superAdminSubTab: nextSub,
      });
    },
    [pushCanonicalUrl]
  );

  const handleSelectRestaurant = (nextId: string) => {
    if (nextId !== activeRestaurantId) {
      const nextRestro = restaurants.find((r) => r.id === nextId);
      setActiveRestaurantId(nextId);
      setCart([]);
      if (nextRestro && !showHomePage) {
        pushCanonicalUrl({
          restaurantSlug: getRestaurantRouteSlug(nextRestro),
        });
      }
    }
  };

  const isAcceptingOrders = activeRestaurant.acceptingOrders !== false;

  const handleAddToCart = (cartItem: CartItem) => {
    if (activeRestaurant.acceptingOrders === false) return;
    setCart((prev) => [...prev, cartItem]);
  };

  const handleAddOfferToCart = (cartItem: CartItem, openCheckout: boolean) => {
    if (activeRestaurant.acceptingOrders === false) return;
    setCart((prev) => [...prev, cartItem]);
    if (openCheckout) {
      setIsCheckoutOpen(true);
    }
  };

  const handleQuickAddItem = (item: MenuItem) => {
    if (activeRestaurant.acceptingOrders === false) return;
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

  const handlePlaceOrder = async (
    paymentMethod: PaymentMethod,
    options?: { upiRefLast4?: string }
  ): Promise<Order> => {
    if (activeRestaurant.acceptingOrders === false) {
      throw new Error(
        `${activeRestaurant.name} is currently paused and not accepting new orders right now. Please check back shortly.`
      );
    }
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
      upiRefLast4: options?.upiRefLast4,
      items: cart,
    });

    setCart([]);
    setIsCheckoutOpen(false);
    setMyOrderIds((prev) => [created.id, ...prev.filter((id) => id !== created.id)]);
    setSelectedTrackedOrderId(created.id);
    handleNavigateTab('track');
    return created;
  };

  const handleOrderCombo = (items: MenuItem[]) => {
    if (activeRestaurant.acceptingOrders === false) return;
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
    const targetRestro = restaurants.find((r) => r.id === order.restaurantId) ?? activeRestaurant;
    if (targetRestro.acceptingOrders === false) return;
    const clonedItems: CartItem[] = order.items.map((item, idx) => ({
      ...item,
      cartItemId: `${item.menuItemId}-reorder-${Date.now().toString(36)}-${idx}`,
    }));
    if (order.restaurantId !== activeRestaurantId) {
      setActiveRestaurantId(order.restaurantId);
    }
    setCart(clonedItems);
    setActiveTab('menu');
    pushCanonicalUrl({
      isHomePage: false,
      restaurantSlug: getRestaurantRouteSlug(targetRestro),
      tab: 'menu',
    });
    setIsCheckoutOpen(true);
  };

  const handleSimulateScan = (
    restaurantId: string,
    nextFulfillment: FulfillmentType,
    nextTable?: string
  ) => {
    const target = restaurants.find((r) => r.id === restaurantId) ?? activeRestaurant;
    if (restaurantId !== activeRestaurantId) {
      setActiveRestaurantId(restaurantId);
      setCart([]);
    }
    setFulfillmentType(nextFulfillment);
    if (nextTable) {
      setTableNumber(nextTable);
    }
    setShowHomePage(false);
    setActiveTab('menu');
    const search = new URLSearchParams();
    if (nextFulfillment === 'street_queue') {
      search.set('mode', 'street');
    } else if (nextFulfillment === 'takeaway') {
      search.set('mode', 'takeaway');
    } else if (nextTable) {
      search.set('table', nextTable);
    }
    pushCanonicalUrl({
      isHomePage: false,
      restaurantSlug: getRestaurantRouteSlug(target),
      tab: 'menu',
      preserveSearch: search.toString() ? `?${search.toString()}` : '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenRestaurantFromHome = (
    restaurantId: string,
    nextFulfillment?: FulfillmentType,
    nextTable?: string
  ) => {
    const target = restaurants.find((r) => r.id === restaurantId) ?? activeRestaurant;
    if (target.id !== activeRestaurantId) {
      setActiveRestaurantId(target.id);
      setCart([]);
    }
    if (nextFulfillment) {
      setFulfillmentType(nextFulfillment);
    }
    if (nextTable) {
      setTableNumber(nextTable);
    }
    setShowHomePage(false);
    setActiveTab('menu');
    const search = new URLSearchParams();
    if (nextFulfillment === 'street_queue') {
      search.set('mode', 'street');
    } else if (nextFulfillment === 'takeaway') {
      search.set('mode', 'takeaway');
    } else if (nextTable) {
      search.set('table', nextTable);
    }
    pushCanonicalUrl({
      isHomePage: false,
      isSuperAdminLogin: false,
      isRestroLogin: false,
      restaurantSlug: getRestaurantRouteSlug(target),
      tab: 'menu',
      preserveSearch: search.toString() ? `?${search.toString()}` : '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRestroLoginSuccess = (session: AuthSession) => {
    const targetId =
      session.restaurantId || restroLoginMatch?.restaurant.id || activeRestaurant.id;
    const target = restaurants.find((r) => r.id === targetId) ?? activeRestaurant;
    const nextTab: AppTab = session.role === 'super_admin' ? 'super_admin' : 'menu';
    setActiveRestaurantId(target.id);
    setPendingRouteSlug(null);
    setRestroLoginRoute({ isRestroLogin: false, slug: null });
    setShowHomePage(false);
    setActiveTab(nextTab);
    pushCanonicalUrl({
      isHomePage: false,
      isSuperAdminLogin: false,
      isRestroLogin: false,
      restaurantSlug: getRestaurantRouteSlug(target),
      tab: nextTab,
      superAdminSubTab: 'restaurants',
      replace: true,
    });
  };

  const handleExitRestroLoginRoute = () => {
    const matched =
      restroLoginMatch && !restroLoginMatch.notFoundSlug ? restroLoginMatch.restaurant : null;
    if (matched) {
      setActiveRestaurantId(matched.id);
    }
    setRestroLoginRoute({ isRestroLogin: false, slug: null });
    const goHome = !matched;
    setShowHomePage(goHome);
    setActiveTab('menu');
    pushCanonicalUrl({
      isHomePage: goHome,
      isRestroLogin: false,
      restaurantSlug: matched ? getRestaurantRouteSlug(matched) : getRestaurantRouteSlug(activeRestaurant),
      tab: 'menu',
      replace: true,
    });
  };

  const handleSuperAdminLoginSuccess = () => {
    setIsSuperAdminRoute(false);
    setShowHomePage(false);
    setActiveTab('super_admin');
    setSuperAdminSubTab('restaurants');
    pushCanonicalUrl({
      isHomePage: false,
      isSuperAdminLogin: false,
      isRestroLogin: false,
      tab: 'super_admin',
      superAdminSubTab: 'restaurants',
      replace: true,
    });
  };

  const handleExitSuperAdminRoute = () => {
    setIsSuperAdminRoute(false);
    setShowHomePage(true);
    setActiveTab('menu');
    pushCanonicalUrl({
      isHomePage: true,
      isSuperAdminLogin: false,
      tab: 'menu',
      replace: true,
    });
  };

  const handleLogout = () => {
    const wasSuper = activeTab === 'super_admin';
    logout();
    setActiveTab('menu');
    if (wasSuper) {
      setShowHomePage(true);
      pushCanonicalUrl({
        isHomePage: true,
        isSuperAdminLogin: false,
        isRestroLogin: false,
        tab: 'menu',
        replace: true,
      });
    } else {
      pushCanonicalUrl({
        isHomePage: false,
        isSuperAdminLogin: false,
        isRestroLogin: false,
        restaurantSlug: getRestaurantRouteSlug(activeRestaurant),
        tab: 'menu',
        replace: true,
      });
    }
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

  // Dedicated Per-Restaurant Partner Login URL (/<username>/login) — hidden from public navigation
  if (restroLoginRoute.isRestroLogin && !isAdminAuthenticated) {
    const loginRestaurant = restroLoginMatch?.restaurant ?? activeRestaurant;
    const loginSlug =
      loginRestaurant.username || restroLoginRoute.slug || loginRestaurant.id;
    return (
      <RestroAdminLoginView
        restaurantName={loginRestaurant.name}
        restaurantSlug={loginSlug}
        defaultRestaurantId={loginRestaurant.id}
        notFoundSlug={restroLoginMatch?.notFoundSlug ?? null}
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
        onExit={handleExitRestroLoginRoute}
      />
    );
  }

  const handleOpenStoriesIndex = () => {
    setShowHomePage(false);
    setIsStoriesIndex(true);
    setActiveStorySlug(null);
    setIsSuperAdminRoute(false);
    setRestroLoginRoute({ isRestroLogin: false, slug: null });
    pushCanonicalUrl({
      isHomePage: false,
      isStoriesIndex: true,
      storySlug: null,
      isSuperAdminLogin: false,
      isRestroLogin: false,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenStoryDetail = (slug: string) => {
    setShowHomePage(false);
    setIsStoriesIndex(false);
    setActiveStorySlug(slug);
    setIsSuperAdminRoute(false);
    setRestroLoginRoute({ isRestroLogin: false, slug: null });
    pushCanonicalUrl({
      isHomePage: false,
      isStoriesIndex: false,
      storySlug: slug,
      isSuperAdminLogin: false,
      isRestroLogin: false,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReturnHomeFromStories = () => {
    setIsStoriesIndex(false);
    setActiveStorySlug(null);
    if (isSuperAdmin) {
      setShowHomePage(false);
      setActiveTab('super_admin');
      pushCanonicalUrl({
        isHomePage: false,
        isStoriesIndex: false,
        storySlug: null,
        tab: 'super_admin',
      });
    } else {
      setShowHomePage(true);
      pushCanonicalUrl({
        isHomePage: true,
        isStoriesIndex: false,
        storySlug: null,
      });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOnboardingTracker = (trackingCode: string) => {
    const cleanCode = trackingCode.trim().toLowerCase();
    if (!cleanCode) return;
    setShowHomePage(false);
    setIsStoriesIndex(false);
    setActiveStorySlug(null);
    setOnboardingTrackingCode(cleanCode);
    setIsSuperAdminRoute(false);
    setRestroLoginRoute({ isRestroLogin: false, slug: null });
    pushCanonicalUrl({
      isHomePage: false,
      isStoriesIndex: false,
      storySlug: null,
      onboardingTrackingCode: cleanCode,
      isSuperAdminLogin: false,
      isRestroLogin: false,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReturnFromOnboardingTracker = () => {
    setOnboardingTrackingCode(null);
    if (isSuperAdmin) {
      setShowHomePage(false);
      setActiveTab('super_admin');
      setSuperAdminSubTab('onboarding');
      pushCanonicalUrl({
        isHomePage: false,
        onboardingTrackingCode: null,
        tab: 'super_admin',
        superAdminSubTab: 'onboarding',
      });
    } else if (isAdminAuthenticated) {
      setShowHomePage(false);
      setActiveTab('restro_admin');
      pushCanonicalUrl({
        isHomePage: false,
        onboardingTrackingCode: null,
        tab: 'restro_admin',
      });
    } else {
      setShowHomePage(true);
      pushCanonicalUrl({
        isHomePage: true,
        onboardingTrackingCode: null,
      });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Public Restaurant Onboarding Progress Tracker (/onboarding/<trackingCode>)
  if (onboardingTrackingCode) {
    return (
      <PublicOnboardingTrackerView
        trackingCode={onboardingTrackingCode}
        onGoHome={handleReturnFromOnboardingTracker}
        onOpenLiveMenu={(idOrSlug) => {
          const match = restaurants.find(
            (r) =>
              r.id === idOrSlug ||
              (r.username && r.username.toLowerCase() === idOrSlug.toLowerCase())
          );
          setOnboardingTrackingCode(null);
          if (match) {
            handleOpenRestaurantFromHome(match.id);
          } else {
            handleReturnFromOnboardingTracker();
          }
        }}
      />
    );
  }

  // Public Story Article View (/stories/<slug>)
  if (activeStorySlug) {
    return (
      <StoryDetailView
        slug={activeStorySlug}
        onGoHome={handleReturnHomeFromStories}
        onBackToStories={handleOpenStoriesIndex}
        onOpenStory={handleOpenStoryDetail}
      />
    );
  }

  // Public Stories Index View (/stories)
  if (isStoriesIndex) {
    return (
      <StoriesIndexView
        onGoHome={handleReturnHomeFromStories}
        onOpenStory={handleOpenStoryDetail}
      />
    );
  }

  // Brand Marketing Homepage at root URL (/) when not viewing a specific restaurant or admin session
  if (showHomePage && !isAdminAuthenticated) {
    return (
      <HomePage
        restaurants={liveRestaurants}
        onOpenRestaurantDemo={handleOpenRestaurantFromHome}
        onOpenStories={handleOpenStoriesIndex}
        onOpenOnboardingTracker={handleOpenOnboardingTracker}
      />
    );
  }

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const myActiveOrdersCount = orders.filter(
    (o) => myOrderIds.includes(o.id) && o.status !== 'completed' && o.status !== 'cancelled'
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
      className={`min-h-[100dvh] flex flex-col overflow-x-clip ${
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
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen((v) => !v)}
              aria-expanded={mobileDrawerOpen}
              aria-label={mobileDrawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className={`${
                activeTab === 'super_admin' ? 'lg:hidden' : 'md:hidden'
              } min-h-[40px] min-w-[40px] rounded-xl inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isDarkHeader
                  ? 'border border-[#2E322E] bg-[#1B1D1B] text-white hover:bg-[#272B27]'
                  : 'border border-[#E5E5E0] bg-white text-[#141413] hover:bg-[#F2F2EE]'
              }`}
            >
              {mobileDrawerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() =>
                activeTab === 'super_admin'
                  ? handleSuperAdminSubTabChange('restaurants')
                  : handleNavigateTab('menu')
              }
              className="font-display text-base sm:text-xl font-semibold tracking-tight truncate max-w-[52vw] sm:max-w-none cursor-pointer text-left inline-flex items-center gap-2 min-w-0"
            >
              {activeTab === 'super_admin' ? (
                <KasaQrLogo tone={isDarkHeader ? 'dark' : 'light'} size="sm" />
              ) : activeTab === 'restro_admin' ? (
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <KasaQrLogo tone={isDarkHeader ? 'dark' : 'light'} size="sm" />
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-block h-4 w-px bg-[#E5E5E0] shrink-0"
                  />
                  <span className="hidden sm:inline truncate text-sm sm:text-base font-semibold text-[#575752]">
                    {activeRestaurant.name}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 min-w-0">
                  <KasaQrLogo tone={isDarkHeader ? 'dark' : 'light'} size="sm" />
                  <span
                    aria-hidden="true"
                    className={`hidden sm:inline-block h-4 w-px shrink-0 ${
                      isDarkHeader ? 'bg-[#2E322E]' : 'bg-[#E5E5E0]'
                    }`}
                  />
                  <span
                    className={`hidden sm:inline truncate text-sm sm:text-base font-semibold ${
                      isDarkHeader ? 'text-[#D4D6D2]' : 'text-[#575752]'
                    }`}
                  >
                    {activeRestaurant.name}
                  </span>
                </span>
              )}
            </button>
          </div>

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
                  onClick={() => handleNavigateTab(nav.id)}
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {(activeTab === 'menu' || (activeTab === 'kitchen' && !canManageActiveKitchen)) && (
              !isAcceptingOrders && cartItemCount === 0 ? (
                <span
                  role="status"
                  className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  Orders Paused
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(true)}
                  className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-[#166534] text-white hover:bg-[#14532D] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {cartItemCount > 0 ? `Bag (${cartItemCount})` : 'Order Bag'}
                </button>
              )
            )}

            {isAdminAuthenticated && (
              <button
                type="button"
                onClick={handleLogout}
                className={`min-h-[40px] px-2.5 sm:px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isDarkHeader
                    ? 'bg-[#272B27] text-[#E5E7E3] hover:bg-[#353A35]'
                    : 'border border-[#E5E5E0] bg-white text-[#141413] hover:bg-[#F2F2EE]'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden xs:inline sm:inline">Logout</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 60% Left-to-Right Responsive Hamburger Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="no-print fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 bg-[#141413]/55 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="KasaQR Navigation Drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className={`relative z-10 w-[60vw] min-w-[250px] max-w-[360px] h-[100dvh] border-r shadow-2xl flex flex-col ${
                isDarkHeader
                  ? 'bg-[#171917] border-[#2A2D2A] text-[#F3F3EF]'
                  : 'bg-white border-[#E5E5E0] text-[#141413]'
              }`}
            >
              <div
                className={`h-14 sm:h-16 px-4 border-b flex items-center justify-between gap-2 shrink-0 ${
                  isDarkHeader ? 'border-[#252825]' : 'border-[#E5E5E0]'
                }`}
              >
                <KasaQrLogo tone={isDarkHeader ? 'dark' : 'light'} size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation drawer"
                  className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center cursor-pointer ${
                    isDarkHeader
                      ? 'text-[#A3A6A1] hover:bg-[#272B27]'
                      : 'text-[#575752] hover:bg-[#F2F2EE]'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
                {/* Active Outlet Info */}
                <div
                  className={`px-3 py-2.5 rounded-xl border ${
                    isDarkHeader
                      ? 'bg-[#1F221F] border-[#2D302D]'
                      : 'bg-[#FAF9F7] border-[#ECECE7]'
                  }`}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                    Active Outlet
                  </p>
                  <p className="text-xs font-semibold truncate mt-0.5">
                    {activeRestaurant.name}
                  </p>
                  {isSuperAdmin && liveRestaurants.length > 1 && (
                    <select
                      aria-label="Switch active outlet"
                      value={activeRestaurant.id}
                      onChange={(e) => {
                        handleSelectRestaurant(e.target.value);
                        setMobileDrawerOpen(false);
                      }}
                      className="mt-2 w-full min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white text-[#141413] text-xs font-medium"
                    >
                      {liveRestaurants.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Primary Portal Navigation */}
                <nav className="space-y-1" aria-label="Drawer primary navigation">
                  <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                    Navigation
                  </p>
                  {desktopNavItems.map((nav) => {
                    const isActive = activeTab === nav.id;
                    const Icon =
                      nav.id === 'menu'
                        ? UtensilsCrossed
                        : nav.id === 'track'
                          ? Clock
                          : nav.id === 'kitchen'
                            ? ChefHat
                            : nav.id === 'restro_admin'
                              ? Store
                              : ShieldCheck;
                    return (
                      <button
                        key={nav.id}
                        type="button"
                        onClick={() => {
                          handleNavigateTab(nav.id);
                          setMobileDrawerOpen(false);
                        }}
                        className={`w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isActive
                            ? isDarkHeader
                              ? 'bg-[#166534]/30 text-[#86EFAC]'
                              : 'bg-[#166534]/10 text-[#166534]'
                            : isDarkHeader
                              ? 'text-[#D4D6D2] hover:bg-[#232623]'
                              : 'text-[#3F3F3B] hover:bg-[#FAF9F7]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{nav.label}</span>
                      </button>
                    );
                  })}
                </nav>

                {/* Contextual Super Admin Sections */}
                {activeTab === 'super_admin' && isSuperAdmin && (
                  <div className="pt-3 border-t border-[#ECECE7] space-y-1">
                    <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                      Super Admin Sections
                    </p>
                    {(
                      [
                        { id: 'onboarding', label: 'Onboarding & Leads', icon: ClipboardCheck },
                        { id: 'restaurants', label: 'All Restaurants', icon: Building2 },
                        { id: 'access', label: 'Admin Emails & URLs', icon: Mail },
                        { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
                        { id: 'live_ops', label: 'Live Orders & Kitchen', icon: Activity },
                        { id: 'dish_publisher', label: 'Add Dishes to Outlet', icon: UtensilsCrossed },
                        { id: 'specials', label: 'Daily Specials & Promos', icon: Sparkles },
                        { id: 'stories', label: 'Stories (SEO Blog)', icon: BookOpen },
                      ] as const
                    ).map((sec) => {
                      const SecIcon = sec.icon;
                      const active = superAdminSubTab === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            handleSuperAdminSubTabChange(sec.id);
                            setMobileDrawerOpen(false);
                          }}
                          className={`w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#166534]/10 text-[#166534] font-semibold'
                              : 'text-[#3F3F3B] hover:bg-[#FAF9F7]'
                          }`}
                        >
                          <SecIcon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{sec.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Contextual Restaurant Admin Sections */}
                {activeTab === 'restro_admin' && isAdminAuthenticated && (
                  <div className="pt-3 border-t border-[#ECECE7] space-y-1">
                    <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                      Restaurant Admin
                    </p>
                    {(
                      [
                        { id: 'pnl', label: 'Daily P&L & UPI', icon: IndianRupee },
                        { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
                        { id: 'menu', label: 'Menu & Dishes', icon: UtensilsCrossed },
                        { id: 'specials', label: 'Daily Specials', icon: Sparkles },
                        { id: 'orders', label: 'Order History', icon: Receipt },
                        { id: 'team', label: 'Team & Chefs', icon: Users },
                        { id: 'qr', label: 'QR Stickers', icon: QrCode },
                      ] as const
                    ).map((sec) => {
                      const SecIcon = sec.icon;
                      const active = restroAdminSubTab === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            handleRestroAdminSubTabChange(sec.id);
                            setMobileDrawerOpen(false);
                          }}
                          className={`w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#166534]/10 text-[#166534] font-semibold'
                              : 'text-[#3F3F3B] hover:bg-[#FAF9F7]'
                          }`}
                        >
                          <SecIcon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{sec.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Contextual Kitchen Sub-Sections */}
                {activeTab === 'kitchen' && canManageActiveKitchen && (
                  <div className="pt-3 border-t border-[#252825] space-y-1">
                    <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8E938C]">
                      Kitchen Desk
                    </p>
                    {(
                      [
                        { id: 'tickets', label: 'Live Orders' },
                        { id: 'menu', label: 'Customize Menu' },
                        { id: 'profile', label: 'Chef & Owner' },
                      ] as const
                    ).map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          handleKitchenSubTabChange(sec.id);
                          setMobileDrawerOpen(false);
                        }}
                        className={`w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                          kitchenSubTab === sec.id
                            ? 'bg-[#166534]/30 text-[#86EFAC] font-semibold'
                            : 'text-[#D4D6D2] hover:bg-[#232623]'
                        }`}
                      >
                        <span className="truncate">{sec.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isAdminAuthenticated && (
                <div
                  className={`p-3 border-t ${
                    isDarkHeader ? 'border-[#252825]' : 'border-[#E5E5E0]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      handleLogout();
                    }}
                    className={`w-full min-h-[42px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                      isDarkHeader
                        ? 'bg-[#272B27] text-[#F3F3EF] hover:bg-[#353A35]'
                        : 'border border-[#E5E5E0] bg-[#FAF9F7] text-[#141413] hover:bg-[#F2F2EE]'
                    }`}
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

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
                handleNavigateTab('track');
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
      <main className="flex-1 min-w-0">
        {activeTab === 'menu' && (
          <CustomerMenuView
            restaurant={activeRestaurant}
            restaurants={liveRestaurants}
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
            onAddOfferToCart={handleAddOfferToCart}
            onOpenCart={() => setIsCheckoutOpen(true)}
            onOpenTracker={() => handleNavigateTab('track')}
          />
        )}

        {activeTab === 'track' && (
          <LiveOrderTracker
            orders={orders}
            activeOrderIds={myOrderIds}
            selectedOrderId={selectedTrackedOrderId}
            customerPhone={customerPhone}
            settings={activeVenueSettings}
            acceptingOrders={isAcceptingOrders}
            serverClockOffsetMs={serverClockOffsetMs}
            onSelectOrder={setSelectedTrackedOrderId}
            onOrderMore={() => handleNavigateTab('menu')}
            onLookupHistoryByPhone={lookupOrdersByPhone}
            onReorder={handleReorder}
            onCancelOrder={cancelOrder}
          />
        )}

        {activeTab === 'kitchen' && (
          <KitchenDisplayView
            orders={orders}
            restaurants={liveRestaurants}
            activeRestaurant={isRestroAdmin ? adminManagedRestaurant : activeRestaurant}
            settings={activeVenueSettings}
            serverClockOffsetMs={serverClockOffsetMs}
            activeSubTab={kitchenSubTab}
            onSubTabChange={handleKitchenSubTabChange}
            soundEnabled={kitchenSoundEnabled}
            canManageActiveOutlet={canManageActiveKitchen}
            canSwitchOutlets={isSuperAdmin}
            onSelectRestaurant={handleSelectRestaurant}
            onToggleSound={() => setKitchenSoundEnabled((v) => !v)}
            onOpenMenu={() => handleNavigateTab('menu')}
            onSelectItem={setCustomizingItem}
            onQuickAddItem={handleQuickAddItem}
            onOrderCombo={handleOrderCombo}
            onUpdateStatus={updateOrderStatus}
            onConfirmOrderPayment={confirmOrderPayment}
            onPingCustomer={pingCustomer}
            onUpdateRestaurant={updateRestaurant}
            onUploadDishImage={uploadDishImage}
            onAddDish={addDish}
            onAddBulkDishes={addBulkDishes}
            onUpdateDish={updateDish}
            onDeleteDish={deleteDish}
            onAddCategory={addMenuCategory}
            onRenameCategory={renameMenuCategory}
            onDeleteCategory={deleteMenuCategory}
          />
        )}

        {activeTab === 'restro_admin' && isAdminAuthenticated && (
          <RestroAdminView
            restaurants={liveRestaurants}
            activeRestaurant={adminManagedRestaurant}
            orders={orders}
            adminEmailGrants={adminEmailGrants}
            currentUserEmail={authSession?.email}
            canSwitchOutlets={isSuperAdmin}
            activeSubTab={restroAdminSubTab}
            onSubTabChange={handleRestroAdminSubTabChange}
            onSelectRestaurant={handleSelectRestaurant}
            onUpdateRestaurant={updateRestaurant}
            onUploadDishImage={uploadDishImage}
            onAddDish={addDish}
            onAddBulkDishes={addBulkDishes}
            onUpdateDish={updateDish}
            onDeleteDish={deleteDish}
            onAddCategory={addMenuCategory}
            onRenameCategory={renameMenuCategory}
            onDeleteCategory={deleteMenuCategory}
            onAddAdminEmailGrant={addAdminEmailGrant}
            onRemoveAdminEmailGrant={removeAdminEmailGrant}
            onAddExpense={addExpense}
            onDeleteExpense={deleteExpense}
            onSimulateScan={handleSimulateScan}
            onConfirmOrderPayment={confirmOrderPayment}
            onOpenOnboardingTracker={handleOpenOnboardingTracker}
          />
        )}

        {activeTab === 'super_admin' && isSuperAdmin && (
          <SuperAdminView
            restaurants={restaurants}
            orders={orders}
            serverClockOffsetMs={serverClockOffsetMs}
            adminEmailGrants={adminEmailGrants}
            activeSubTab={superAdminSubTab}
            onSubTabChange={handleSuperAdminSubTabChange}
            onCreateRestaurant={createRestaurant}
            onUpdateRestaurant={updateRestaurant}
            onDeleteRestaurant={deleteRestaurant}
            onRestoreRestaurant={restoreRestaurant}
            onAddAdminEmailGrant={addAdminEmailGrant}
            onRemoveAdminEmailGrant={removeAdminEmailGrant}
            onUploadDishImage={uploadDishImage}
            onAddDish={addDish}
            onAddBulkDishes={addBulkDishes}
            onUpdateDish={updateDish}
            onUpdateOrderStatus={updateOrderStatus}
            onPingCustomer={pingCustomer}
            onOpenRestaurantMenu={(id) => {
              handleNavigateTab('menu', id);
            }}
            onOpenRestaurantTrack={(id) => {
              handleNavigateTab('track', id);
            }}
            onOpenRestaurantKitchen={(id) => {
              handleNavigateTab('kitchen', id);
            }}
            onOpenRestaurantAdmin={(id) => {
              handleNavigateTab('restro_admin', id);
            }}
            onOpenStoriesIndex={handleOpenStoriesIndex}
            onOpenStoryPublic={handleOpenStoryDetail}
            onOpenOnboardingTracker={handleOpenOnboardingTracker}
          />
        )}
      </main>

      {/* Global App Attribution Footer */}
      <footer
        className={`no-print border-t py-5 pb-24 md:pb-6 transition-colors ${
          isDarkHeader
            ? 'bg-[#121312] border-[#252825] text-[#8D908A]'
            : 'bg-[#FAF9F7] border-[#E5E5E0] text-[#575752]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-center text-center">
          <p className="text-xs font-medium tracking-wide">
            Design and maintained by{' '}
            <a
              href="https://mahishika.com"
              target="_blank"
              rel="noopener noreferrer"
              className={`underline-offset-4 hover:underline transition-colors ${
                isDarkHeader ? 'text-[#D4D6D1] hover:text-white' : 'text-[#141413] hover:text-[#166534]'
              }`}
            >
              @mahishika.digital
            </a>
          </p>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation — Public sees ONLY Menu, Track, Kitchen (no Login) */}
      <nav
        aria-label="Mobile navigation"
        className={`no-print md:hidden fixed bottom-0 inset-x-0 z-40 min-h-[60px] pb-[env(safe-area-inset-bottom)] border-t backdrop-blur-md grid items-center ${
          isSuperAdmin
            ? 'grid-cols-5'
            : isAdminAuthenticated
              ? 'grid-cols-4'
              : 'grid-cols-3'
        } ${
          isDarkHeader
            ? 'bg-[#121312]/95 border-[#252825] text-[#A3A6A1]'
            : 'bg-white/95 border-[#E5E5E0] text-[#575752]'
        }`}
      >
        <button
          type="button"
          onClick={() => handleNavigateTab('menu')}
          className={`min-h-[58px] py-1.5 flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'menu' ? (isDarkHeader ? 'text-[#86EFAC]' : 'text-[#166534]') : ''
          }`}
        >
          <UtensilsCrossed className="w-5 h-5" />
          <span className="text-[11px] font-medium tracking-tight">Menu</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavigateTab('track')}
          className={`min-h-[58px] py-1.5 flex flex-col items-center justify-center gap-1 transition-colors relative ${
            activeTab === 'track' ? (isDarkHeader ? 'text-[#86EFAC]' : 'text-[#166534]') : ''
          }`}
        >
          <Clock className="w-5 h-5" />
          <span className="text-[11px] font-medium tracking-tight">
            {myActiveOrdersCount > 0 ? `Track (${myActiveOrdersCount})` : 'Track'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleNavigateTab('kitchen')}
          className={`min-h-[58px] py-1.5 flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'kitchen' ? (isDarkHeader ? 'text-[#86EFAC]' : 'text-[#166534]') : ''
          }`}
        >
          <ChefHat className="w-5 h-5" />
          <span className="text-[11px] font-medium tracking-tight">Kitchen</span>
        </button>

        {isAdminAuthenticated && (
          <button
            type="button"
            onClick={() => handleNavigateTab('restro_admin')}
            className={`min-h-[58px] py-1.5 flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'restro_admin'
                ? isDarkHeader
                  ? 'text-[#86EFAC]'
                  : 'text-[#166534]'
                : ''
            }`}
          >
            <Store className="w-5 h-5" />
            <span className="text-[11px] font-medium tracking-tight">Restro</span>
          </button>
        )}

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => handleNavigateTab('super_admin')}
            className={`min-h-[58px] py-1.5 flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'super_admin'
                ? isDarkHeader
                  ? 'text-[#86EFAC]'
                  : 'text-[#166534]'
                : ''
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[11px] font-medium tracking-tight">Super</span>
          </button>
        )}
      </nav>

      {/* Customization Modal */}
      {customizingItem && (
        <MenuItemModal
          item={customizingItem}
          currencySymbol={activeRestaurant.currencySymbol}
          acceptingOrders={isAcceptingOrders}
          onClose={() => setCustomizingItem(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {/* Checkout & Payment Drawer */}
      <CheckoutDrawer
        isOpen={isCheckoutOpen}
        items={cart}
        settings={activeVenueSettings}
        acceptingOrders={isAcceptingOrders}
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
