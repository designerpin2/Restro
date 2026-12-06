export type FulfillmentType = 'dine_in' | 'takeaway' | 'street_queue';

export type OrderStatus = 'placed' | 'preparing' | 'ready' | 'completed';

export type PaymentMethod = 'upi' | 'card' | 'counter';

export type VenueMode = 'hybrid' | 'street_counter';

export type SpiceLevel = 'Non-Spicy' | 'Mild' | 'Medium' | 'Spicy';

export type MenuCategory =
  | 'Omelette'
  | 'Bhurji'
  | 'Kulcha Omelette'
  | 'Egg Burger'
  | 'Half Fry'
  | 'Egg Roll'
  | 'Boil Egg'
  | 'Special'
  | 'Extra Add-On';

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
  category: MenuCategory;
  description: string;
  price: number;
  priceLabel?: string;
  prepMinutes: number;
  spiceLevel: SpiceLevel;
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
  prepMinutes: number;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  specialInstructions: string;
}

export interface CustomerPing {
  id: string;
  message: string;
  sentAt: string;
  channel: 'screen' | 'whatsapp' | 'sms';
}

export interface Order {
  id: string;
  tokenNumber: number;
  status: OrderStatus;
  fulfillmentType: FulfillmentType;
  tableNumber?: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'pay_at_counter';
  items: CartItem[];
  estimatedMinutes: number;
  subtotal: number;
  tax: number;
  total: number;
  createdAt: string;
  preparingAt?: string;
  readyAt?: string;
  completedAt?: string;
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
}

export interface LiveAppState {
  settings: VenueSettings;
  orders: Order[];
  nextTokenNumber: number;
}

export type ServerWsEvent =
  | { type: 'state:init'; payload: LiveAppState }
  | { type: 'order:created'; payload: Order }
  | { type: 'order:updated'; payload: Order }
  | { type: 'order:pinged'; payload: { orderId: string; ping: CustomerPing; order: Order } }
  | { type: 'settings:updated'; payload: VenueSettings };
