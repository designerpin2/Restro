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
} from 'lucide-react';
import { useLiveOrders } from './hooks/useLiveOrders';
import { CustomerMenuView } from './components/CustomerMenuView';
import { MenuItemModal } from './components/MenuItemModal';
import { CheckoutDrawer } from './components/CheckoutDrawer';
import { LiveOrderTracker } from './components/LiveOrderTracker';
import { KitchenDisplayView } from './components/KitchenDisplayView';
import { RestroAdminView } from './components/RestroAdminView';
import { SuperAdminView } from './components/SuperAdminView';
import { playCustomerReadyChime, playKitchenNewOrderBell } from './utils/sound';
import type {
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

function readInitialQueryParams(): {
  tab: AppTab;
  restaurantId: string | null;
  fulfillment: FulfillmentType;
  table: string;
} {
  if (typeof window === 'undefined') {
    return { tab: 'menu', restaurantId: null, fulfillment: 'dine_in', table: '3' };
  }
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const table = params.get('table');
  const mode = params.get('mode');
  const restaurantId = params.get('restaurant');

  const tab: AppTab =
    view === 'kitchen' ||
    view === 'track' ||
    view === 'restro_admin' ||
    view === 'super_admin'
      ? view
      : view === 'qr'
        ? 'restro_admin'
        : 'menu';

  if (mode === 'street') {
    return { tab, restaurantId, fulfillment: 'street_queue', table: '' };
  }
  if (mode === 'takeaway') {
    return { tab, restaurantId, fulfillment: 'takeaway', table: '' };
  }
  if (table) {
    return { tab, restaurantId, fulfillment: 'dine_in', table: table.slice(0, 12) };
  }
  return { tab, restaurantId, fulfillment: 'dine_in', table: '3' };
}

export default function App() {
  const initialParams = useRef(readInitialQueryParams()).current;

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
    createOrder,
    updateOrderStatus,
    pingCustomer,
    createRestaurant,
    updateRestaurant,
    addDish,
    updateDish,
    deleteDish,
    addExpense,
    deleteExpense,
  } = useLiveOrders({
    onNewOrder: handleNewOrderEvent,
    onOrderPinged: handleOrderPingedEvent,
  });

  const activeRestaurant = useMemo(
    () => restaurants.find((r) => r.id === activeRestaurantId) ?? restaurants[0],
    [restaurants, activeRestaurantId]
  );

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
      localStorage.setItem(STORAGE_ORDERS_KEY, JSON.stringify(myOrderIds.slice(0, 12)));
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

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const myActiveOrdersCount = orders.filter(
    (o) => myOrderIds.includes(o.id) && o.status !== 'completed'
  ).length;
  const kitchenActiveCount = orders.filter(
    (o) => o.status === 'placed' || o.status === 'preparing'
  ).length;

  const isDarkHeader = activeTab === 'kitchen';

  return (
    <div
      className={`min-h-screen flex flex-col ${
        isDarkHeader ? 'bg-[#121312]' : 'bg-[#F7F7F5]'
      }`}
    >
      {/* Top Bar Contract: 1-line Brand — 5 single-line nav links — 1 primary CTA */}
      <header
        className={`no-print sticky top-0 z-40 h-14 sm:h-16 border-b backdrop-blur-md transition-colors ${
          isDarkHeader
            ? 'bg-[#121312]/92 border-[#252825] text-white'
            : 'bg-white/92 border-[#E5E5E0] text-[#141413]'
        }`}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 lg:gap-8">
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
            {(
              [
                { id: 'menu', label: 'Menu' },
                {
                  id: 'track',
                  label: myActiveOrdersCount > 0 ? `Track (${myActiveOrdersCount})` : 'Track',
                },
                {
                  id: 'kitchen',
                  label: kitchenActiveCount > 0 ? `Kitchen (${kitchenActiveCount})` : 'Kitchen',
                },
                { id: 'restro_admin', label: 'Restro Admin' },
                { id: 'super_admin', label: 'Super Admin' },
              ] as const
            ).map((nav) => {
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

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'menu') {
                  setIsCheckoutOpen(true);
                } else {
                  setActiveTab('menu');
                }
              }}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isDarkHeader
                  ? 'bg-[#F3F3EF] text-[#121312] hover:bg-white'
                  : 'bg-[#166534] text-white hover:bg-[#14532D]'
              }`}
            >
              {activeTab === 'menu' ? (
                <>
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {cartItemCount > 0 ? `Bag (${cartItemCount})` : 'Order Bag'}
                </>
              ) : (
                'Customer Menu'
              )}
            </button>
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
            settings={activeVenueSettings}
            onSelectOrder={setSelectedTrackedOrderId}
            onOrderMore={() => setActiveTab('menu')}
          />
        )}

        {activeTab === 'kitchen' && (
          <KitchenDisplayView
            orders={orders}
            restaurants={restaurants}
            activeRestaurantId={activeRestaurant.id}
            settings={activeVenueSettings}
            soundEnabled={kitchenSoundEnabled}
            onSelectRestaurant={handleSelectRestaurant}
            onToggleSound={() => setKitchenSoundEnabled((v) => !v)}
            onUpdateStatus={updateOrderStatus}
            onPingCustomer={pingCustomer}
          />
        )}

        {activeTab === 'restro_admin' && (
          <RestroAdminView
            restaurants={restaurants}
            activeRestaurant={activeRestaurant}
            orders={orders}
            onSelectRestaurant={handleSelectRestaurant}
            onUpdateRestaurant={updateRestaurant}
            onAddDish={addDish}
            onUpdateDish={updateDish}
            onDeleteDish={deleteDish}
            onAddExpense={addExpense}
            onDeleteExpense={deleteExpense}
            onUpdateOrderStatus={updateOrderStatus}
            onSimulateScan={handleSimulateScan}
          />
        )}

        {activeTab === 'super_admin' && (
          <SuperAdminView
            restaurants={restaurants}
            orders={orders}
            onCreateRestaurant={createRestaurant}
            onAddDish={addDish}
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

      {/* Mobile Fixed Bottom Navigation (5 Ergonomic Thumb Tabs) */}
      <nav
        aria-label="Mobile navigation"
        className={`no-print md:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t backdrop-blur-md grid grid-cols-5 items-center ${
          isDarkHeader
            ? 'bg-[#121312]/95 border-[#252825] text-[#A3A6A1]'
            : 'bg-white/95 border-[#E5E5E0] text-[#575752]'
        }`}
      >
        {(
          [
            { id: 'menu', label: 'Menu', icon: UtensilsCrossed },
            { id: 'track', label: 'Track', icon: Clock },
            { id: 'kitchen', label: 'Kitchen', icon: ChefHat },
            { id: 'restro_admin', label: 'Restro', icon: Store },
            { id: 'super_admin', label: 'Super', icon: ShieldCheck },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? isDarkHeader
                    ? 'text-[#86EFAC]'
                    : 'text-[#166534]'
                  : ''
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </nav>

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
