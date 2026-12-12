export type FulfillmentType = 'dine_in' | 'takeaway' | 'street_queue';

export type OrderStatus = 'placed' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export const ORDER_CANCEL_WINDOW_SECONDS = 90;

export type PaymentMethod = 'upi' | 'card' | 'counter';

export type PaymentStatus = 'paid' | 'pending_verification' | 'pay_at_counter';

export type VenueMode = 'hybrid' | 'street_counter';

export type RestaurantDietaryType = 'veg' | 'non_veg' | 'both';

export type SpiceLevel = 'Non-Spicy' | 'Mild' | 'Medium' | 'Spicy';

export type ReportPeriod = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'all';

export type AuthRole = 'restro_admin' | 'super_admin';

export type StaffTitle = 'Owner' | 'Manager' | 'Head Chef' | 'Kitchen Chef' | 'Cashier';

export type ExpenseCategory =
  | 'Raw Ingredients'
  | 'Staff Wages'
  | 'Gas & Utilities'
  | 'Packaging'
  | 'Rent & Misc';

export interface PlateSizePricing {
  full?: number;
  half?: number;
  quarter?: number;
}

export interface ModifierOption {
  id: string;
  label: string;
  priceDelta: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  required: boolean;
  multiSelect: boolean;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  costPrice: number;
  priceLabel?: string;
  prepMinutes: number;
  spiceLevel?: SpiceLevel;
  plateSizes?: PlateSizePricing;
  isVeg: boolean;
  isAvailable?: boolean;
  dietaryTag?: string;
  image: string;
  modifiers: ModifierGroup[];
}

export interface SelectedModifier {
  groupId: string;
  groupName: string;
  optionId: string;
  optionLabel: string;
  priceDelta: number;
}

export interface CartItem {
  cartItemId: string;
  menuItemId: string;
  name: string;
  basePrice: number;
  unitPrice: number;
  unitCost: number;
  prepMinutes: number;
  isVeg: boolean;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  specialInstructions: string;
  promoTag?: string;
  promoBannerId?: string;
}

export interface CustomerPing {
  id: string;
  message: string;
  sentAt: string;
  channel: 'screen' | 'whatsapp' | 'sms';
}

export interface DailyExpense {
  id: string;
  restaurantId: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  createdAt: string;
}

export interface Order {
  id: string;
  restaurantId: string;
  restaurantName: string;
  tokenNumber: number;
  status: OrderStatus;
  fulfillmentType: FulfillmentType;
  tableNumber?: string;
  customerName: string;
  customerPhone: string;
  phoneHash?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  upiRefLast4?: string;
  paymentVerifiedAt?: string;
  items: CartItem[];
  estimatedMinutes: number;
  subtotal: number;
  tax: number;
  total: number;
  estimatedCost: number;
  createdAt: string;
  preparingAt?: string;
  readyAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  pings: CustomerPing[];
}

export interface VenueSettings {
  venueName: string;
  venueSubtitle: string;
  venueMode: VenueMode;
  currencySymbol: string;
  taxRate: number;
  estimatedPrepMinutes: number;
  address?: string;
  phoneNumbers?: string[];
  upiId?: string;
  upiPayeeName?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  subtitle: string;
  venueMode: VenueMode;
  dietaryType?: RestaurantDietaryType;
  currencySymbol: string;
  taxRate: number;
  estimatedPrepMinutes: number;
  address: string;
  phoneNumbers: string[];
  ownerName: string;
  ownerPhone: string;
  headOfChefName?: string;
  chefName: string;
  chefSpecialty: string;
  kitchenHygieneNote: string;
  username?: string;
  customUrl?: string;
  restaurantEmail?: string;
  adminEmail?: string;
  upiId?: string;
  upiPayeeName?: string;
  isActive: boolean;
  acceptingOrders?: boolean;
  deletedAt?: string;
  createdAt: string;
  customCategories?: string[];
  menu: MenuItem[];
  expenses: DailyExpense[];
}

export interface AdminEmailGrant {
  email: string;
  role: AuthRole;
  restaurantId?: string;
  displayName: string;
  staffTitle?: StaffTitle;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  token: string;
  role: AuthRole;
  restaurantId?: string;
  displayName: string;
  email?: string;
  uid?: string;
}

export interface AuthStatus {
  restroAdminConfigured: boolean;
  superAdminConfigured: boolean;
  usingLocalFallback?: boolean;
}

export interface LiveAppState {
  restaurants: Restaurant[];
  orders: Order[];
  nextTokenNumber: number;
}

export type SpecialBannerType =
  | 'daily_special'
  | 'chef_recommendation'
  | 'combo_offer'
  | 'seasonal';

export interface DailySpecialBanner {
  id: string;
  restaurantId: string;
  type: SpecialBannerType;
  badge: string;
  title: string;
  subtitle: string;
  price?: number;
  originalPrice?: number;
  ctaLabel?: string;
  promoTag?: string;
  linkedDishId?: string;
  linkedDishIds?: string[];
  image: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type StoryStatus = 'draft' | 'published';

export interface StoryArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  authorName: string;
  coverImage: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  readTimeMinutes: number;
  status: StoryStatus;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type OnboardingStage =
  | 'new_lead'
  | 'contacted'
  | 'menu_collected'
  | 'outlet_configured'
  | 'qr_shared'
  | 'live'
  | 'on_hold'
  | 'dropped';

export type OnboardingLeadSource = 'homepage_form' | 'telecaller' | 'manual';

export interface OnboardingChecklist {
  outletCreated: boolean;
  menuUploaded: boolean;
  staffInvited: boolean;
  testOrderVerified: boolean;
  qrPackShared: boolean;
}

export interface OnboardingLead {
  id: string;
  trackingCode: string;
  restaurantName: string;
  city: string;
  serviceLayout: string;
  tables: string;
  ownerName: string;
  phone: string;
  email: string;
  configuredAdminEmail?: string;
  upiId?: string;
  upiPayeeName?: string;
  source: OnboardingLeadSource;
  stage: OnboardingStage;
  assignedTo: string;
  followUpDate: string;
  internalNotes: string;
  publicNote: string;
  linkedRestaurantId: string;
  linkedRestaurantSlug: string;
  checklist: OnboardingChecklist;
  welcomeSentAt?: string;
  wentLiveAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingTracker {
  trackingCode: string;
  leadId: string;
  restaurantName: string;
  city: string;
  serviceLayout: string;
  tables: string;
  stage: OnboardingStage;
  linkedRestaurantId: string;
  linkedRestaurantSlug: string;
  liveMenuUrl: string;
  adminLoginUrl: string;
  checklist: OnboardingChecklist;
  publicNote: string;
  wentLiveAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ServerWsEvent =
  | { type: 'state:init'; payload: LiveAppState }
  | { type: 'order:created'; payload: Order }
  | { type: 'order:updated'; payload: Order }
  | { type: 'order:pinged'; payload: { orderId: string; ping: CustomerPing; order: Order } }
  | { type: 'restaurant:created'; payload: Restaurant }
  | { type: 'restaurant:updated'; payload: Restaurant };
