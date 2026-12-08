import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChefHat,
  Clock,
  Flame,
  Plus,
  Star,
  Store,
  UserCheck,
  Award,
  Sparkles,
  Check,
  BellOff,
} from 'lucide-react';
import { DietIcon } from './DietIcon';
import { formatMoney } from '../utils/format';
import type { MenuItem, Order, Restaurant } from '../types/order';

const KITCHEN_HERO_IMG = '/src/assets/images/kitchen_open_tawa_hero_1796539148995.jpg';
const KITCHEN_CHEF_IMG = '/src/assets/images/kitchen_chef_craft_1796539151905.jpg';

interface GuestReview {
  id: string;
  author: string;
  context: string;
  dishOrdered: string;
  rating: number;
  comment: string;
  dateLabel: string;
}

const DEFAULT_REVIEWS: Record<string, GuestReview[]> = {
  'swad-41': [
    {
      id: 'rev-1',
      author: 'Vikram Singh',
      context: 'Dine-In · Table 2 · Regular Guest',
      dishOrdered: 'Paneer Tikka Masala Omelette',
      rating: 5,
      comment:
        'Ordered the Paneer Tikka Masala Omelette in Pure Desi Ghee and watched Chef Rajesh make it right on the tawa. Arrived piping hot in under 10 minutes with zero excess oil.',
      dateLabel: 'Verified Visit · This Week',
    },
    {
      id: 'rev-2',
      author: 'Neha Gupta',
      context: 'Takeaway · Evening Family Order',
      dishOrdered: 'Double Cheese Kulcha Omelette',
      rating: 5,
      comment:
        'The kulcha stays crisp even after packing, and the phone ping tells you the exact minute it leaves the pan. Easily the cleanest egg kitchen in Nangloi.',
      dateLabel: 'Verified Visit · 3 Days Ago',
    },
    {
      id: 'rev-3',
      author: 'Rahul Sharma',
      context: 'Counter Queue · Post-Gym Dinner',
      dishOrdered: 'Diet Egg Meal & Masala Bhurji',
      rating: 5,
      comment:
        'Scanned the QR code outside during peak evening rush, customized my spice level, and picked up right when my token pinged. Transparent kitchen and consistent taste every single time.',
      dateLabel: 'Verified Visit · Last Week',
    },
  ],
  'delhi-tawa-express': [
    {
      id: 'rev-dte-1',
      author: 'Karan Malhotra',
      context: 'Counter Queue · Evening Rush',
      dishOrdered: 'Paneer Tikka Kathi Roll',
      rating: 5,
      comment:
        'Zero crowding at the counter — placed my order on mobile and got a ready alert in 8 minutes flat. Freshly charred paneer and flaky paratha.',
      dateLabel: 'Verified Visit · This Week',
    },
    {
      id: 'rev-dte-2',
      author: 'Pooja Mehta',
      context: 'Takeaway · Office Lunch',
      dishOrdered: 'Mumbai Butter Pav Bhaji',
      rating: 5,
      comment:
        'Rich Amul butter aroma and spotless tawa station. Ordering ahead by QR makes lunch pickups effortless.',
      dateLabel: 'Verified Visit · 4 Days Ago',
    },
  ],
};

interface PublicKitchenShowcaseProps {
  restaurant: Restaurant;
  restaurants: Restaurant[];
  orders: Order[];
  canSwitchOutlets?: boolean;
  isAdminPreview?: boolean;
  onExitPreview?: () => void;
  onSelectRestaurant: (restaurantId: string) => void;
  onOpenMenu: () => void;
  onSelectItem: (item: MenuItem) => void;
  onQuickAddItem: (item: MenuItem) => void;
  onOrderCombo: (items: MenuItem[]) => void;
}

function getFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] || 'Guest';
}

export function PublicKitchenShowcase({
  restaurant,
  restaurants,
  orders,
  canSwitchOutlets = false,
  isAdminPreview = false,
  onExitPreview,
  onSelectRestaurant,
  onOpenMenu,
  onSelectItem,
  onQuickAddItem,
  onOrderCombo,
}: PublicKitchenShowcaseProps) {
  const [galleryCategory, setGalleryCategory] = useState<string>('All');
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Interactive guest reviews
  const [customReviews, setCustomReviews] = useState<Record<string, GuestReview[]>>({});
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revAuthor, setRevAuthor] = useState('');
  const [revDish, setRevDish] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');

  const availableMenu = useMemo(
    () => restaurant.menu.filter((m) => m.isAvailable !== false),
    [restaurant.menu]
  );

  const restaurantOrders = useMemo(
    () => orders.filter((o) => o.restaurantId === restaurant.id),
    [orders, restaurant.id]
  );

  const liveQueue = useMemo(() => {
    const byOldest = (a: Order, b: Order) => a.tokenNumber - b.tokenNumber;
    return {
      placed: restaurantOrders.filter((o) => o.status === 'placed').sort(byOldest),
      preparing: restaurantOrders.filter((o) => o.status === 'preparing').sort(byOldest),
      ready: restaurantOrders.filter((o) => o.status === 'ready').sort(byOldest),
    };
  }, [restaurantOrders]);

  // Real live order counter anchored with established kitchen volume so every new order increments live
  const baseLifetimeOrders = restaurant.id === 'swad-41' ? 1420 : 680;
  const totalOrdersServed = baseLifetimeOrders + restaurantOrders.length;

  // Dish of the Day (Signature / Chef's Pick)
  const dishOfTheDay = useMemo(() => {
    if (availableMenu.length === 0) return null;
    return (
      availableMenu.find((m) => m.id === 'paneer-tikka-masala-omelette') ??
      availableMenu.find((m) => m.dietaryTag?.toLowerCase().includes('chef')) ??
      availableMenu.find((m) => m.dietaryTag?.toLowerCase().includes('bestseller')) ??
      availableMenu[0]
    );
  }, [availableMenu]);

  // Meal of the Week (Curated Chef Combo built from real menu items so clicking Order adds them straight to cart)
  const mealOfTheWeek = useMemo(() => {
    if (availableMenu.length === 0) return null;
    if (restaurant.id === 'swad-41') {
      const kulcha = availableMenu.find((m) => m.id === 'butter-kulcha-omelette');
      const bhurji = availableMenu.find((m) => m.id === 'butter-masala-bhurji');
      const bread = availableMenu.find((m) => m.id === 'addon-bread-2pcs');
      const items = [kulcha, bhurji, bread].filter((x): x is MenuItem => Boolean(x));
      if (items.length > 0) {
        return {
          title: 'The Swad 41 Tawa Feast',
          tagline: 'Most-ordered dinner combo this week',
          description:
            'Sizzling Butter Kulcha Omelette paired with classic Delhi-style Butter Masala Bhurji and 2 butter-toasted breads — cooked fresh on the same iron tawa.',
          items,
          image: '/assets/dishes/kulcha_omelette.jpg',
          totalPrice: items.reduce((s, i) => s + i.price, 0),
          prepMinutes: Math.max(...items.map((i) => i.prepMinutes)) + 3,
        };
      }
    }
    const items = availableMenu.slice(0, Math.min(2, availableMenu.length));
    return {
      title: `${restaurant.name} Signature Combo`,
      tagline: 'Top-ordered pairing this week',
      description: `Chef's curated pairing of ${items.map((i) => i.name).join(' and ')}, freshly prepared together for peak warmth and flavor.`,
      items,
      image: items[0]?.image ?? '/assets/dishes/special.jpg',
      totalPrice: items.reduce((s, i) => s + i.price, 0),
      prepMinutes: Math.max(...items.map((i) => i.prepMinutes)) + 2,
    };
  }, [availableMenu, restaurant.id, restaurant.name]);

  // Gallery categories & showcase items (diverse dishes across categories)
  const galleryCategories = useMemo(() => {
    const cats = ['All'];
    availableMenu.forEach((item) => {
      if (!cats.includes(item.category)) cats.push(item.category);
    });
    return cats.slice(0, 7);
  }, [availableMenu]);

  const galleryItems = useMemo(() => {
    if (galleryCategory !== 'All') {
      return availableMenu.filter((m) => m.category === galleryCategory).slice(0, 6);
    }
    // Curated showcase picking 1-2 hero items from distinct categories for visual variety
    const picked: MenuItem[] = [];
    const seenCatCount = new Map<string, number>();
    for (const item of availableMenu) {
      const c = seenCatCount.get(item.category) ?? 0;
      if (c < 1 && picked.length < 9) {
        picked.push(item);
        seenCatCount.set(item.category, c + 1);
      }
    }
    return picked.slice(0, 6);
  }, [availableMenu, galleryCategory]);

  const reviews = useMemo(() => {
    const base = DEFAULT_REVIEWS[restaurant.id] ?? DEFAULT_REVIEWS['swad-41'];
    const added = customReviews[restaurant.id] ?? [];
    return [...added, ...base];
  }, [restaurant.id, customReviews]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return '4.9';
    const sum = reviews.reduce((s, r) => s + r.rating, 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

  const isAcceptingOrders = restaurant.acceptingOrders !== false;

  const triggerAddedFeedback = (label: string) => {
    setAddedFeedback(label);
    window.setTimeout(() => setAddedFeedback(null), 2600);
  };

  const handleAddSingleDish = (item: MenuItem) => {
    if (!isAcceptingOrders) return;
    onQuickAddItem(item);
    triggerAddedFeedback(`Added ${item.name} to your order bag.`);
  };

  const handleAddMealOfWeek = () => {
    if (!isAcceptingOrders || !mealOfTheWeek) return;
    onOrderCombo(mealOfTheWeek.items);
    triggerAddedFeedback(`Added ${mealOfTheWeek.title} to your order bag.`);
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!revAuthor.trim() || !revComment.trim()) return;
    const created: GuestReview = {
      id: `rev-user-${Date.now().toString(36)}`,
      author: revAuthor.trim().slice(0, 60),
      context: 'Verified Guest · Open Kitchen',
      dishOrdered: revDish.trim() || dishOfTheDay?.name || 'Kitchen Special',
      rating: revRating,
      comment: revComment.trim().slice(0, 260),
      dateLabel: 'Just now',
    };
    setCustomReviews((prev) => ({
      ...prev,
      [restaurant.id]: [created, ...(prev[restaurant.id] ?? [])],
    }));
    setRevAuthor('');
    setRevDish('');
    setRevComment('');
    setRevRating(5);
    setShowReviewForm(false);
  };

  const headOfChef = restaurant.headOfChefName || 'Master Chef Harish Chandra';

  return (
    <div className="bg-[#F7F7F5] text-[#141413] pb-28 lg:pb-16">
      {isAdminPreview && onExitPreview && (
        <div className="bg-[#141413] text-white px-4 py-2.5 border-b border-[#2D302D]">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs">
            <span>Previewing the Public Kitchen Showcase seen by customers.</span>
            <button
              type="button"
              onClick={onExitPreview}
              className="min-h-[34px] px-3.5 rounded-lg bg-white text-[#141413] font-semibold cursor-pointer whitespace-nowrap"
            >
              Return to Kitchen Control Desk
            </button>
          </div>
        </div>
      )}

      {addedFeedback && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-40 rounded-xl bg-[#166534] text-white px-4 py-3 text-xs sm:text-sm font-medium shadow-lg flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{addedFeedback}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-10 space-y-10 sm:space-y-16">
        {!isAcceptingOrders && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3.5 sm:px-5 sm:py-4 flex items-start gap-3 text-[#991B1B]"
          >
            <BellOff className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#7F1D1D]">
                {restaurant.name} is currently not accepting new orders
              </p>
              <p className="text-xs sm:text-sm text-[#991B1B] leading-relaxed">
                Ordering has been temporarily paused by the kitchen. Feel free to browse our dishes and check back shortly.
              </p>
            </div>
          </div>
        )}

        {/* ── 01. EDITORIAL KITCHEN HERO & 4-COLUMN PROOF STRIP ─────────── */}
        <section className="space-y-5 sm:space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-stretch">
            <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-9 flex flex-col justify-between gap-5 sm:gap-6">
              <div className="space-y-3 sm:space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[#575752]">
                    {restaurant.name} · Open Live Kitchen
                  </p>
                  {canSwitchOutlets && restaurants.length > 1 && (
                    <select
                      aria-label="Choose restaurant kitchen"
                      value={restaurant.id}
                      onChange={(e) => {
                        onSelectRestaurant(e.target.value);
                        setGalleryCategory('All');
                      }}
                      className="min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413]"
                    >
                      {restaurants.map((r) => (
                        <option key={r.id} value={r.id}>
                          Kitchen: {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <h1 className="font-display text-2xl sm:text-4xl lg:text-[2.75rem] font-semibold text-[#141413] leading-[1.14] tracking-tight text-balance">
                  Fresh off the seasoned tawa, made right before your eyes.
                </h1>

                <p className="text-sm sm:text-base text-[#575752] leading-relaxed max-w-xl">
                  Every dish at {restaurant.name} is cracked, spiced, and griddled to order by our
                  culinary team using 100% pure ingredients. No batch-heated trays, no waiting in
                  crowded lines — scan, order, and taste it hot off the flame.
                </p>
              </div>

              <div className="pt-4 sm:pt-5 border-t border-[#ECECE7] flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={onOpenMenu}
                  className="w-full sm:w-auto min-h-[46px] px-5 sm:px-6 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Order Fresh from This Kitchen
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#kitchen-spotlights"
                  className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl border border-[#E5E5E0] hover:border-[#141413] bg-white text-[#141413] text-sm font-semibold inline-flex items-center justify-center transition-colors whitespace-nowrap"
                >
                  Today&apos;s Chef Specials
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#E5E5E0] h-56 sm:h-auto sm:min-h-[340px] bg-[#1C1B18]">
              {!failedImages.hero ? (
                <img
                  src={KITCHEN_HERO_IMG}
                  alt={`${restaurant.name} open live tawa kitchen`}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((p) => ({ ...p, hero: true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 text-white font-display text-2xl">
                  {restaurant.name} Open Kitchen
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4 sm:p-6 text-white">
                <p className="text-[11px] sm:text-xs font-medium text-[#FDE68A]">
                  {restaurant.kitchenHygieneNote}
                </p>
                <p className="mt-1 text-sm sm:text-lg font-display font-semibold">
                  Zero pre-cooked batches · Prepared fresh in {restaurant.estimatedPrepMinutes} min
                </p>
              </div>
            </div>
          </div>

          {/* 4-Column Quantitative Proof Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">Total Orders Served</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-3xl font-semibold text-[#141413]">
                {totalOrdersServed.toLocaleString('en-IN')}+
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-[#575752] font-mono tabular-nums">
                {restaurantOrders.length} live · {liveQueue.placed.length + liveQueue.preparing.length} on tawa
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">Guest Kitchen Rating</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-3xl font-semibold text-[#141413] flex items-baseline gap-1">
                {avgRating}
                <span className="text-xs sm:text-sm font-normal text-[#6B6B65]">/ 5.0</span>
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-[#575752]">
                {reviews.length} verified reviews
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">Avg Fresh Prep</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-3xl font-semibold text-[#141413]">
                {restaurant.estimatedPrepMinutes} min
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-[#575752]">FIFO token · Phone ping</p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#6B6B65]">Live Kitchen Menu</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-3xl font-semibold text-[#166534]">
                {availableMenu.length} dishes
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-[#575752]">Desi Ghee option</p>
            </div>
          </div>
        </section>

        {/* ── 02. MEET THE KITCHEN LEADERSHIP & STANDARDS ───────────────── */}
        <section className="space-y-6" aria-labelledby="kitchen-leadership-heading">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[#E5E5E0]">
            <div>
              <p className="text-xs font-medium text-[#575752]">01. Behind the Counter</p>
              <h2
                id="kitchen-leadership-heading"
                className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413]"
              >
                Kitchen Leadership &amp; Standards
              </h2>
            </div>
            <p className="text-xs text-[#575752]">
              Full transparency — know who crafts and stands behind every plate.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Editorial Chef Portrait */}
            <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#E5E5E0] min-h-[280px] bg-[#1C1B18]">
              {!failedImages.chef ? (
                <img
                  src={KITCHEN_CHEF_IMG}
                  alt={`${restaurant.chefName} plating fresh dishes at ${restaurant.name}`}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((p) => ({ ...p, chef: true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 text-white font-display text-xl">
                  {restaurant.chefName}
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-5 text-white">
                <p className="text-xs text-[#FDE68A]">On Duty Today</p>
                <p className="font-display text-xl font-semibold mt-0.5">{restaurant.chefName}</p>
                <p className="text-xs text-white/85 mt-1">{restaurant.chefSpecialty}</p>
              </div>
            </div>

            {/* 4 Clean Leadership & Standard Cards */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6B6B65]">Head of Chef</span>
                  <Award className="w-4 h-4 text-[#B45309]" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#141413]">
                    {headOfChef}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#575752] leading-relaxed">
                    Culinary Director overseeing daily spice blends, ingredient sourcing, and recipe
                    consistency across every shift.
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6B6B65]">Head Chef on Duty</span>
                  <ChefHat className="w-4 h-4 text-[#166534]" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#141413]">
                    {restaurant.chefName}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#575752] leading-relaxed">
                    {restaurant.chefSpecialty}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6B6B65]">Restaurant Owner</span>
                  <UserCheck className="w-4 h-4 text-[#166534]" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#141413]">
                    {restaurant.ownerName}
                  </h3>
                  <p className="mt-1 text-xs font-mono tabular-nums text-[#141413]">
                    {restaurant.ownerPhone}
                  </p>
                  <p className="mt-1 text-xs text-[#575752] leading-relaxed">
                    {restaurant.address}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6B6B65]">Kitchen Standard</span>
                  <Sparkles className="w-4 h-4 text-[#166534]" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#141413]">
                    {restaurant.kitchenHygieneNote}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#575752] leading-relaxed">
                    Sanitized steel prep tables, fresh farm eggs inspected every morning, and pure
                    butter or Pure Desi Ghee cooking on request.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 03. DISH OF THE DAY & MEAL OF THE WEEK (SALES SPOTLIGHTS) ──── */}
        {(dishOfTheDay || mealOfTheWeek) && (
          <section id="kitchen-spotlights" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[#E5E5E0]">
              <div>
                <p className="text-xs font-medium text-[#575752]">02. Chef&apos;s Highlights</p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
                  Dish of the Day &amp; Meal of the Week
                </h2>
              </div>
              <p className="text-xs text-[#575752]">
                Handpicked by {restaurant.chefName} — add directly to your live order.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              {/* Dish of the Day */}
              {dishOfTheDay && (
                <article className="bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="aspect-[16/10] bg-[#EFECE5] overflow-hidden relative">
                      <img
                        src={dishOfTheDay.image}
                        alt={dishOfTheDay.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-5 text-white">
                        <p className="text-xs font-medium text-[#FDE68A]">
                          Dish of the Day · Recommended by {restaurant.chefName}
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-semibold">
                          {dishOfTheDay.name}
                        </h3>
                      </div>
                    </div>

                    <div className="p-6 space-y-3">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#575752]">
                        <DietIcon isVeg={dishOfTheDay.isVeg} />
                        <span>{dishOfTheDay.category}</span>
                        {dishOfTheDay.spiceLevel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                              <Flame className="w-3.5 h-3.5" />
                              {dishOfTheDay.spiceLevel}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          {dishOfTheDay.prepMinutes} min fresh cook
                        </span>
                      </div>
                      <p className="text-sm text-[#575752] leading-relaxed">
                        {dishOfTheDay.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 sm:px-6 pb-5 sm:pb-6 pt-4 border-t border-[#ECECE7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[#6B6B65]">Fresh off the tawa</p>
                      <p className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-[#141413]">
                        {formatMoney(dishOfTheDay.price, restaurant.currencySymbol)}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 sm:flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectItem(dishOfTheDay)}
                        className="min-h-[44px] px-4 rounded-xl border border-[#E5E5E0] hover:border-[#141413] text-xs font-semibold text-[#141413] transition-colors cursor-pointer"
                      >
                        Customize
                      </button>
                      <button
                        type="button"
                        disabled={!isAcceptingOrders}
                        onClick={() => handleAddSingleDish(dishOfTheDay)}
                        className={`min-h-[44px] px-4 sm:px-5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                          isAcceptingOrders
                            ? 'bg-[#166534] hover:bg-[#14532D] text-white cursor-pointer'
                            : 'bg-[#E5E5E0] text-[#6B6B65] cursor-not-allowed'
                        }`}
                      >
                        {isAcceptingOrders ? (
                          <>
                            <Plus className="w-4 h-4 shrink-0" />
                            <span>Add Dish</span>
                          </>
                        ) : (
                          <>
                            <BellOff className="w-4 h-4 shrink-0" />
                            <span>Orders Paused</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              )}

              {/* Meal of the Week */}
              {mealOfTheWeek && (
                <article className="bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="aspect-[16/10] bg-[#EFECE5] overflow-hidden relative">
                      <img
                        src={mealOfTheWeek.image}
                        alt={mealOfTheWeek.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-5 text-white">
                        <p className="text-xs font-medium text-[#86EFAC]">
                          Meal of the Week · {mealOfTheWeek.tagline}
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-semibold">
                          {mealOfTheWeek.title}
                        </h3>
                      </div>
                    </div>

                    <div className="p-6 space-y-3">
                      <p className="text-sm text-[#575752] leading-relaxed">
                        {mealOfTheWeek.description}
                      </p>
                      <div className="pt-2 space-y-1.5">
                        <p className="text-xs font-semibold text-[#141413]">Included in this meal:</p>
                        <ul className="space-y-1 text-xs text-[#575752]">
                          {mealOfTheWeek.items.map((item) => (
                            <li key={item.id} className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2">
                                <DietIcon isVeg={item.isVeg} />
                                {item.name}
                              </span>
                              <span className="font-mono tabular-nums text-[#6B6B65]">
                                {formatMoney(item.price, restaurant.currencySymbol)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 sm:px-6 pb-5 sm:pb-6 pt-4 border-t border-[#ECECE7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[#6B6B65] font-mono tabular-nums">
                        Ready in ~{mealOfTheWeek.prepMinutes} min
                      </p>
                      <p className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-[#141413]">
                        {formatMoney(mealOfTheWeek.totalPrice, restaurant.currencySymbol)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!isAcceptingOrders}
                      onClick={handleAddMealOfWeek}
                      className={`w-full sm:w-auto min-h-[44px] px-5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                        isAcceptingOrders
                          ? 'bg-[#141413] hover:bg-[#2C2C2A] text-white cursor-pointer'
                          : 'bg-[#E5E5E0] text-[#6B6B65] cursor-not-allowed'
                      }`}
                    >
                      {isAcceptingOrders ? (
                        <>
                          <Plus className="w-4 h-4" />
                          Order Meal of the Week
                        </>
                      ) : (
                        <>
                          <BellOff className="w-4 h-4" />
                          Orders Paused
                        </>
                      )}
                    </button>
                  </div>
                </article>
              )}
            </div>
          </section>
        )}

        {/* ── 04. DISHES PHOTOGRAPHY GALLERY ────────────────────────────── */}
        <section className="space-y-6" aria-labelledby="kitchen-gallery-heading">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-3 border-b border-[#E5E5E0]">
            <div>
              <p className="text-xs font-medium text-[#575752]">03. Kitchen Gallery</p>
              <h2
                id="kitchen-gallery-heading"
                className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413]"
              >
                Fresh from Our Tawa
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#ECECE7] overflow-x-auto no-scrollbar max-w-full">
              {galleryCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setGalleryCategory(cat)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    galleryCategory === cat
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {galleryItems.map((item) => (
              <article
                key={item.id}
                className="group bg-white rounded-2xl border border-[#E5E5E0] hover:border-[#C5C5BD] overflow-hidden flex flex-col justify-between transition-colors"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="block w-full aspect-[4/3] bg-[#EFECE5] overflow-hidden cursor-pointer"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </button>
                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#6B6B65]">
                      <span className="inline-flex items-center gap-1.5">
                        <DietIcon isVeg={item.isVeg} />
                        {item.category}
                      </span>
                      <span className="font-mono tabular-nums">{item.prepMinutes} min</span>
                    </div>
                    <h3 className="font-semibold text-base text-[#141413] leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#575752] leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-[#ECECE7] flex items-center justify-between gap-3">
                  <span className="font-mono tabular-nums text-base font-semibold text-[#141413]">
                    {item.priceLabel ?? formatMoney(item.price, restaurant.currencySymbol)}
                  </span>
                  <button
                    type="button"
                    disabled={!isAcceptingOrders}
                    onClick={() => handleAddSingleDish(item)}
                    className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                      isAcceptingOrders
                        ? 'border-[#166534] bg-[#166534]/[0.06] hover:bg-[#166534] text-[#166534] hover:text-white cursor-pointer'
                        : 'border-[#E5E5E0] bg-[#F2F2EE] text-[#8E8E87] cursor-not-allowed'
                    }`}
                  >
                    {isAcceptingOrders ? (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        Add to Order
                      </>
                    ) : (
                      <>
                        <BellOff className="w-3.5 h-3.5" />
                        Paused
                      </>
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>

          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={onOpenMenu}
              className="min-h-[46px] px-6 rounded-xl border border-[#141413] text-[#141413] hover:bg-[#141413] hover:text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              Browse All {availableMenu.length} Dishes on Menu
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* ── 05. VERIFIED GUEST REVIEWS ────────────────────────────────── */}
        <section className="space-y-6" aria-labelledby="kitchen-reviews-heading">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[#E5E5E0]">
            <div>
              <p className="text-xs font-medium text-[#575752]">04. Diner Proof</p>
              <h2
                id="kitchen-reviews-heading"
                className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413]"
              >
                What Guests Say About Our Kitchen
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowReviewForm((v) => !v)}
              className="min-h-[40px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:border-[#141413] text-xs font-semibold text-[#141413] self-start sm:self-auto transition-colors cursor-pointer whitespace-nowrap"
            >
              {showReviewForm ? 'Close Form' : 'Write a Kitchen Review'}
            </button>
          </div>

          {showReviewForm && (
            <form
              onSubmit={handleSubmitReview}
              className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">Your Name</label>
                  <input
                    type="text"
                    required
                    value={revAuthor}
                    onChange={(e) => setRevAuthor(e.target.value)}
                    placeholder="e.g. Amit Verma"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">
                    Dish You Tried
                  </label>
                  <input
                    type="text"
                    value={revDish}
                    onChange={(e) => setRevDish(e.target.value)}
                    placeholder="e.g. Butter Kulcha Omelette"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">Rating</label>
                  <select
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm font-medium"
                  >
                    <option value={5}>5 Stars — Outstanding</option>
                    <option value={4}>4 Stars — Very Good</option>
                    <option value={3}>3 Stars — Good</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">Your Review</label>
                <textarea
                  required
                  rows={2}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Tell others about the freshness, taste, or speed of service..."
                  className="w-full p-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm"
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold cursor-pointer"
              >
                Publish Review
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="bg-white rounded-2xl border border-[#E5E5E0] p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5 text-[#D97706]" aria-label={`${rev.rating} out of 5 stars`}>
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                      ))}
                    </div>
                    <span className="text-[11px] text-[#6B6B65]">{rev.dateLabel}</span>
                  </div>
                  <p className="text-sm text-[#141413] leading-relaxed">
                    &ldquo;{rev.comment}&rdquo;
                  </p>
                </div>

                <div className="pt-4 border-t border-[#ECECE7]">
                  <p className="text-sm font-semibold text-[#141413]">{rev.author}</p>
                  <p className="text-xs text-[#6B6B65] mt-0.5">{rev.context}</p>
                  <p className="text-xs font-medium text-[#166534] mt-1">
                    Ordered: {rev.dishOrdered}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ── 06. LIVE KITCHEN COUNTER BOARD (ANONYMIZED) ───────────────── */}
        <section className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-7 space-y-5">
          <div className="pb-4 border-b border-[#ECECE7]">
            <p className="text-xs font-medium text-[#575752]">05. Live Counter Transparency</p>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-semibold text-[#141413]">
              Live Kitchen Token Board
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#FAF9F7] border border-[#ECECE7] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#141413]">
                <span>In Queue</span>
                <span className="font-mono tabular-nums text-[#6B6B65]">
                  {liveQueue.placed.length}
                </span>
              </div>
              {liveQueue.placed.length === 0 ? (
                <p className="text-xs text-[#8E8E87]">No tokens waiting — order now for fastest prep.</p>
              ) : (
                <div className="space-y-1.5">
                  {liveQueue.placed.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between text-xs text-[#141413] py-1 border-b border-[#ECECE7] last:border-0"
                    >
                      <span className="font-mono tabular-nums font-semibold">
                        #{o.tokenNumber} · {getFirstName(o.customerName)}
                      </span>
                      <span className="text-[#6B6B65] font-mono tabular-nums">
                        ~{o.estimatedMinutes}m
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#FAF9F7] border border-[#ECECE7] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#B45309]">
                <span>Preparing on Tawa</span>
                <span className="font-mono tabular-nums">{liveQueue.preparing.length}</span>
              </div>
              {liveQueue.preparing.length === 0 ? (
                <p className="text-xs text-[#8E8E87]">Tawa is hot and ready for the next order.</p>
              ) : (
                <div className="space-y-1.5">
                  {liveQueue.preparing.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between text-xs text-[#141413] py-1 border-b border-[#ECECE7] last:border-0"
                    >
                      <span className="font-mono tabular-nums font-semibold">
                        #{o.tokenNumber} · {getFirstName(o.customerName)}
                      </span>
                      <span className="text-[#B45309] font-medium">Cooking</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#FAF9F7] border border-[#ECECE7] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#166534]">
                <span>Ready for Pickup</span>
                <span className="font-mono tabular-nums">{liveQueue.ready.length}</span>
              </div>
              {liveQueue.ready.length === 0 ? (
                <p className="text-xs text-[#8E8E87]">Ready orders will appear here &amp; ping your phone.</p>
              ) : (
                <div className="space-y-1.5">
                  {liveQueue.ready.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between text-xs text-[#141413] py-1 border-b border-[#ECECE7] last:border-0"
                    >
                      <span className="font-mono tabular-nums font-semibold">
                        #{o.tokenNumber} · {getFirstName(o.customerName)}
                      </span>
                      <span className="text-[#166534] font-semibold">Ready</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B6B65]">
            <span className="inline-flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5" />
              {restaurant.name} · {restaurant.address}
            </span>
            <span className="font-mono tabular-nums">Owner Desk: {restaurant.ownerPhone}</span>
          </div>
        </section>
      </div>
    </div>
  );
}
