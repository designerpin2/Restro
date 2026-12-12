import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Minus,
  Plus,
  Trash2,
  CreditCard,
  Smartphone,
  Store,
  CheckCircle2,
  AlertCircle,
  Clock,
  BellOff,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import type {
  CartItem,
  FulfillmentType,
  Order,
  PaymentMethod,
  VenueSettings,
} from '../types/order';
import { estimateOrderPrepMinutes, formatMoney } from '../utils/format';
import { buildUpiPaymentUri } from '../utils/upi';
import { getIndianPhoneError, normalizeIndianPhoneInput } from '../utils/validation';

interface CheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  settings: VenueSettings;
  acceptingOrders?: boolean;
  fulfillmentType: FulfillmentType;
  tableNumber: string;
  customerName: string;
  customerPhone: string;
  onFulfillmentChange: (next: FulfillmentType) => void;
  onTableNumberChange: (next: string) => void;
  onCustomerNameChange: (next: string) => void;
  onCustomerPhoneChange: (next: string) => void;
  onUpdateQuantity: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onPlaceOrder: (
    paymentMethod: PaymentMethod,
    options?: { upiRefLast4?: string }
  ) => Promise<Order>;
  onClose: () => void;
}

export function CheckoutDrawer({
  isOpen,
  items,
  settings,
  acceptingOrders = true,
  fulfillmentType,
  tableNumber,
  customerName,
  customerPhone,
  onFulfillmentChange,
  onTableNumberChange,
  onCustomerNameChange,
  onCustomerPhoneChange,
  onUpdateQuantity,
  onRemoveItem,
  onPlaceOrder,
  onClose,
}: CheckoutDrawerProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiRefLast4, setUpiRefLast4] = useState('');
  const [upiCopied, setUpiCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const tax = subtotal * settings.taxRate;
  const total = subtotal + tax;
  const currency = settings.currencySymbol;
  const estimatedMinutes = estimateOrderPrepMinutes(items, settings.estimatedPrepMinutes);
  const directUpiId = settings.upiId?.trim() || '';
  const directUpiPayee = settings.upiPayeeName?.trim() || settings.venueName;
  const hasDirectUpi = Boolean(directUpiId);
  const upiUri = hasDirectUpi
    ? buildUpiPaymentUri({
        upiId: directUpiId,
        payeeName: directUpiPayee,
        amount: total,
        note: `${settings.venueName} QR Order`,
      })
    : '';

  const isStreetOnly = settings.venueMode === 'street_counter';
  const effectiveFulfillment: FulfillmentType =
    isStreetOnly && fulfillmentType === 'dine_in' ? 'street_queue' : fulfillmentType;

  const handleCopyUpiId = async () => {
    if (!directUpiId) return;
    try {
      await navigator.clipboard.writeText(directUpiId);
      setUpiCopied(true);
      window.setTimeout(() => setUpiCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!acceptingOrders) {
      setError(
        `${settings.venueName} is currently paused and not accepting new orders right now. Please check back shortly.`
      );
      return;
    }
    if (items.length === 0) {
      setError('Add at least one item before placing your order.');
      return;
    }
    if (customerName.trim().length < 2) {
      setError('Please enter your name (at least 2 characters) so the kitchen can call your order.');
      return;
    }
    const phoneValidationError = getIndianPhoneError(customerPhone);
    if (phoneValidationError) {
      setError(phoneValidationError);
      return;
    }
    if (effectiveFulfillment === 'dine_in' && !tableNumber.trim()) {
      setError('Enter your table number shown on the QR sticker.');
      return;
    }

    setSubmitting(true);
    try {
      await onPlaceOrder(paymentMethod, {
        upiRefLast4:
          paymentMethod === 'upi' && hasDirectUpi && upiRefLast4.trim()
            ? upiRefLast4.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
            : undefined,
      });
      setUpiRefLast4('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong placing your order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141413]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-drawer-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-[100dvh] flex flex-col border-l border-[#E5E5E0] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E5E5E0] flex items-center justify-between">
          <div>
            <h2
              id="checkout-drawer-title"
              className="font-display text-xl font-semibold text-[#141413]"
            >
              Your Order
            </h2>
            <p className="text-xs text-[#6B6B65] mt-0.5 inline-flex items-center gap-1.5">
              <span>{settings.venueName}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#166534] font-medium">
                <Clock className="w-3 h-3" />
                Est. {estimatedMinutes} min
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order bag"
            className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#575752] hover:bg-[#F7F7F5] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <p className="font-display text-lg font-medium text-[#141413]">Your bag is empty</p>
            <p className="text-sm text-[#6B6B65] mt-1.5 max-w-xs">
              Tap + Add on any omelette, bhurji, kulcha, burger, or egg roll to build your order.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#141413] text-white text-sm font-medium hover:bg-[#2C2C2A] transition-colors cursor-pointer"
            >
              Browse Menu
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
              {!acceptingOrders && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2.5"
                >
                  <BellOff className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold text-[#7F1D1D]">Orders Paused:</strong>{' '}
                    {settings.venueName} is not accepting new orders right now. Your bag is saved — you can submit as soon as ordering resumes.
                  </span>
                </div>
              )}

              {/* Itemized List */}
              <div className="divide-y divide-[#ECECE7]">
                {items.map((item) => (
                  <div key={item.cartItemId} className="py-3.5 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-semibold text-[#141413]">{item.name}</p>
                          {item.promoTag && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#FFF7ED] border border-[#FDBA74] text-[#C2410C] text-[10px] font-bold uppercase tracking-wide leading-none">
                              {item.promoTag}
                            </span>
                          )}
                        </div>
                        {item.selectedModifiers.length > 0 && (
                          <p className="text-xs text-[#6B6B65] mt-0.5 leading-relaxed">
                            {item.selectedModifiers.map((m) => m.optionLabel).join(' · ')}
                          </p>
                        )}
                        {item.specialInstructions && (
                          <p className="text-xs text-[#8A5A1A] mt-1">
                            Note: {item.specialInstructions}
                          </p>
                        )}
                      </div>
                      <span className="font-mono tabular-nums text-sm font-semibold text-[#141413] shrink-0">
                        {formatMoney(item.unitPrice * item.quantity, currency)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E5E5E0] rounded-lg bg-[#F7F7F5]">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.cartItemId, -1)}
                          aria-label={`Remove one ${item.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#141413] hover:bg-[#ECECE7] rounded-l-lg cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center font-mono tabular-nums text-xs font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.cartItemId, 1)}
                          aria-label={`Add one ${item.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#141413] hover:bg-[#ECECE7] rounded-r-lg cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.cartItemId)}
                        className="min-h-[40px] px-2 text-xs text-[#6B6B65] hover:text-[#B91C1C] inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Fulfillment Mode */}
              <div className="pt-5 border-t border-[#ECECE7] space-y-3">
                <h3 className="text-sm font-semibold text-[#141413]">How are you ordering?</h3>
                <div
                  className={`grid gap-1.5 p-1 rounded-xl bg-[#F2F2EE] ${
                    isStreetOnly ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {!isStreetOnly && (
                    <button
                      type="button"
                      onClick={() => onFulfillmentChange('dine_in')}
                      className={`min-h-[42px] px-1.5 sm:px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        effectiveFulfillment === 'dine_in'
                          ? 'bg-white text-[#141413] shadow-xs'
                          : 'text-[#575752] hover:text-[#141413]'
                      }`}
                    >
                      Dine-In
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onFulfillmentChange('takeaway')}
                    className={`min-h-[42px] px-1.5 sm:px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      effectiveFulfillment === 'takeaway'
                        ? 'bg-white text-[#141413] shadow-xs'
                        : 'text-[#575752] hover:text-[#141413]'
                    }`}
                  >
                    Takeaway
                  </button>
                  <button
                    type="button"
                    onClick={() => onFulfillmentChange('street_queue')}
                    className={`min-h-[42px] px-1.5 sm:px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      effectiveFulfillment === 'street_queue'
                        ? 'bg-white text-[#141413] shadow-xs'
                        : 'text-[#575752] hover:text-[#141413]'
                    }`}
                  >
                    <span className="sm:hidden">Queue</span>
                    <span className="hidden sm:inline">Counter Queue</span>
                  </button>
                </div>

                {effectiveFulfillment === 'dine_in' && !isStreetOnly && (
                  <div>
                    <label
                      htmlFor="checkout-table-number"
                      className="block text-xs font-medium text-[#575752] mb-1.5"
                    >
                      Table number (from your table QR sticker)
                    </label>
                    <input
                      id="checkout-table-number"
                      type="text"
                      value={tableNumber}
                      onChange={(e) => onTableNumberChange(e.target.value)}
                      placeholder="e.g. 3"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm font-mono text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                )}

                {effectiveFulfillment === 'street_queue' && (
                  <p className="text-xs text-[#575752] leading-relaxed">
                    No seating required — you&apos;ll receive a live queue token number and an
                    instant ping when your order is ready at the counter.
                  </p>
                )}
              </div>

              {/* Customer Contact for Kitchen Ping */}
              <div className="pt-5 border-t border-[#ECECE7] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#141413]">Pickup ping details</h3>
                  <p className="text-xs text-[#6B6B65] mt-0.5">
                    The kitchen uses this to ping you on WhatsApp, SMS, or screen when ready.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label
                      htmlFor="customer-name"
                      className="block text-xs font-medium text-[#575752] mb-1"
                    >
                      Your name
                    </label>
                    <input
                      id="customer-name"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => onCustomerNameChange(e.target.value)}
                      placeholder="e.g. Rohit Kumar"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="customer-phone"
                      className="block text-xs font-medium text-[#575752] mb-1"
                    >
                      Mobile phone number
                    </label>
                    <input
                      id="customer-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      pattern="[6-9][0-9]{9}"
                      title="Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9"
                      required
                      value={customerPhone}
                      onChange={(e) => onCustomerPhoneChange(normalizeIndianPhoneInput(e.target.value))}
                      placeholder="10-digit mobile (e.g. 9811045231)"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm font-mono text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-[#6B6B65]">
                      10-digit Indian mobile number starting with 6, 7, 8, or 9.
                    </p>
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div className="pt-5 border-t border-[#ECECE7] space-y-3">
                <h3 className="text-sm font-semibold text-[#141413]">Payment</h3>
                <div className="space-y-2">
                  {[
                    {
                      id: 'upi' as const,
                      label: hasDirectUpi
                        ? 'Direct UPI QR (GPay · PhonePe · Paytm)'
                        : 'UPI (GPay · PhonePe · Paytm)',
                      sub: hasDirectUpi
                        ? `Pay exact ${formatMoney(total, currency)} directly to ${directUpiPayee}`
                        : 'Instant confirmation straight to kitchen',
                      icon: Smartphone,
                    },
                    {
                      id: 'card' as const,
                      label: 'Credit / Debit Card',
                      sub: 'RuPay, Visa, Mastercard tap checkout',
                      icon: CreditCard,
                    },
                    {
                      id: 'counter' as const,
                      label: 'Pay Cash / UPI at Counter',
                      sub: 'Pay when collecting your order',
                      icon: Store,
                    },
                  ].map((method) => {
                    const Icon = method.icon;
                    const active = paymentMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => setPaymentMethod(method.id)}
                        className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          active
                            ? 'border-[#166534] bg-[#166534]/[0.05]'
                            : 'border-[#E5E5E0] bg-white hover:border-[#C5C5BD]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-[#166534]' : 'text-[#575752]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#141413]">{method.label}</p>
                            <p className="text-xs text-[#6B6B65] truncate">{method.sub}</p>
                          </div>
                        </div>
                        {active && <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Dynamic Exact-Amount Direct UPI QR Code */}
                {paymentMethod === 'upi' && hasDirectUpi && (
                  <div className="rounded-2xl border border-[#166534]/25 bg-[#F0FDF4]/60 p-4 space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#166534] inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Scan &amp; Pay Exact Amount · 0% Fee
                        </p>
                        <p className="text-[11px] text-[#575752] mt-0.5">
                          Payee: <strong className="text-[#141413]">{directUpiPayee}</strong>
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-sm font-bold text-[#141413]">
                        {formatMoney(total, currency)}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <div className="p-2.5 rounded-xl bg-white border border-[#E5E5E0] shrink-0 shadow-xs">
                        <QRCodeSVG
                          value={upiUri}
                          size={136}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#141413"
                        />
                      </div>

                      <div className="flex-1 w-full space-y-2.5 min-w-0">
                        <a
                          href={upiUri}
                          className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Smartphone className="w-3.5 h-3.5 shrink-0" />
                          Pay {formatMoney(total, currency)} via UPI App
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>

                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-[#E5E5E0]">
                          <span className="font-mono text-[11px] text-[#141413] truncate">
                            {directUpiId}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyUpiId}
                            className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-[#166534] hover:text-[#14532D] cursor-pointer"
                          >
                            {upiCopied ? (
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
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-upi-utr"
                        className="block text-[11px] font-medium text-[#575752] mb-1"
                      >
                        Last 4 digits of UPI Ref / UTR (optional — speeds up verification)
                      </label>
                      <input
                        id="checkout-upi-utr"
                        type="text"
                        maxLength={12}
                        value={upiRefLast4}
                        onChange={(e) =>
                          setUpiRefLast4(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12))
                        }
                        placeholder="e.g. 4821"
                        className="w-full min-h-[40px] px-3 rounded-xl border border-[#E5E5E0] bg-white font-mono text-xs text-[#141413] focus:border-[#166534] focus:outline-none"
                      />
                    </div>

                    <p className="text-[11px] text-[#575752] leading-relaxed">
                      After completing payment in your UPI app, tap{' '}
                      <strong className="text-[#141413]">I&apos;ve Paid · Send to Kitchen</strong>.
                      The kitchen verifies receipt on their UPI app / soundbox.
                    </p>
                  </div>
                )}
              </div>

              {/* Totals */}
              <div className="pt-5 border-t border-[#ECECE7] space-y-2 text-sm">
                <div className="flex justify-between text-[#575752]">
                  <span>Estimated cook &amp; serve time</span>
                  <span className="font-mono tabular-nums font-medium text-[#141413]">
                    ~{estimatedMinutes} mins
                  </span>
                </div>
                <div className="flex justify-between text-[#575752]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(subtotal, currency)}
                  </span>
                </div>
                {settings.taxRate > 0 ? (
                  <div className="flex justify-between text-[#575752]">
                    <span>GST ({Math.round(settings.taxRate * 100)}%)</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(tax, currency)}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-[#6B6B65]">All menu prices are inclusive of taxes.</p>
                )}
                <div className="flex justify-between pt-2 border-t border-[#ECECE7] text-base font-semibold text-[#141413]">
                  <span>Total Payable</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(total, currency)}
                  </span>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="p-4 sm:px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-[#E5E5E0] bg-white">
              <button
                type="submit"
                disabled={submitting || !acceptingOrders}
                className={`w-full min-h-[50px] px-5 rounded-xl text-sm font-semibold flex items-center justify-between transition-all ${
                  acceptingOrders
                    ? 'bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white cursor-pointer'
                    : 'bg-[#E5E5E0] text-[#6B6B65] cursor-not-allowed'
                }`}
              >
                <span>
                  {!acceptingOrders
                    ? 'Ordering Currently Paused'
                    : submitting
                      ? 'Sending to Kitchen...'
                      : paymentMethod === 'counter'
                        ? 'Place Order (Pay at Counter)'
                        : paymentMethod === 'upi' && hasDirectUpi
                          ? "I've Paid · Send to Kitchen"
                          : 'Pay & Send to Kitchen'}
                </span>
                <span className="font-mono tabular-nums">
                  {formatMoney(total, currency)}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
