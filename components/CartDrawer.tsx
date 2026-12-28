import React, { useEffect, useState } from 'react';
import { CartItem } from '../types';
import { WHATSAPP_NUMBER, FREE_DELIVERY_THRESHOLD, DELIVERY_FEE } from '../constants';
import { placeOrder, OrderError, PlacedOrder, CustomerDetails } from '../lib/shop';
import { useCustomer } from '../lib/customer';
import GoogleButton from './GoogleButton';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQuantity: (variantId: string, delta: number) => void;
  onRemoveItem: (variantId: string) => void;
  onOrderPlaced: () => void;
  notice?: string | null; // e.g. items from a past order that are no longer available
}

const inputClass =
  'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#15803d] focus:ring-1 focus:ring-[#15803d]';
const labelClass = 'block text-[11px] font-bold text-slate-700 mb-1 font-[Outfit]';

function validate(c: CustomerDetails): string | null {
  if (c.name.trim().length < 2) return 'Please enter your name.';
  if (!/^[6-9]\d{9}$/.test(c.phone)) return 'Please enter a valid 10-digit mobile number.';
  if (c.address.trim().length < 10) return 'Please enter your full delivery address (house, society, area).';
  if (!/^[1-9]\d{5}$/.test(c.pincode)) return 'Please enter a valid 6-digit PIN code.';
  return null;
}

function buildWhatsAppText(customer: CustomerDetails, items: CartItem[], totals: { subtotal: number; deliveryFee: number; total: number }, orderNumber?: string) {
  let msg = orderNumber ? `*🛒 ORDER ${orderNumber} - PRAKRITI GREENS*\n\n` : `*🛒 NEW ORDER - PRAKRITI GREENS*\n\n`;
  msg += `*Name:* ${customer.name.trim()}\n`;
  msg += `*Mobile:* ${customer.phone}\n`;
  msg += `*Address:* ${customer.address.trim()}\n`;
  msg += `*PIN Code:* ${customer.pincode}\n\n`;
  msg += `*Items:*\n`;
  items.forEach((item, idx) => {
    msg += `${idx + 1}. ${item.product.name} (${item.variant.label}) × ${item.quantity} = ₹${item.variant.price * item.quantity}\n`;
  });
  msg += `\n*Subtotal:* ₹${totals.subtotal}\n`;
  msg += `*Delivery:* ${totals.deliveryFee === 0 ? 'FREE' : '₹' + totals.deliveryFee}\n`;
  msg += `*Total:* ₹${totals.total}\n\n`;
  msg += orderNumber
    ? `Please confirm my order. Thank you! 🌱`
    : `Please confirm availability and delivery time. Thank you! 🌱`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  onUpdateQuantity,
  onRemoveItem,
  onOrderPlaced,
  notice,
}) => {
  const { profile, isGuest, refresh } = useCustomer();
  const [editing, setEditing] = useState(false);
  const [customer, setCustomer] = useState<CustomerDetails>({ name: '', phone: '', address: '', pincode: '' });
  const [error, setError] = useState<string | null>(null);
  const [showWhatsAppFallback, setShowWhatsAppFallback] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // After a successful order the cart is emptied, so keep a copy for the confirmation screen.
  const [placed, setPlaced] = useState<{ order: PlacedOrder; items: CartItem[]; customer: CustomerDetails } | null>(null);

  // Fill the form with the saved details once they load.
  useEffect(() => {
    if (profile) setCustomer((prev) => (prev.name || prev.phone || prev.address ? prev : profile));
  }, [profile]);

  if (!isOpen) return null;

  const useSaved = !!profile && !editing;

  const totalItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const isFreeDelivery = subtotal >= FREE_DELIVERY_THRESHOLD;
  const deliveryFee = isFreeDelivery || subtotal === 0 ? 0 : DELIVERY_FEE;
  const grandTotal = subtotal + deliveryFee;

  const update = (field: keyof CustomerDetails, value: string) => {
    setCustomer((prev) => ({ ...prev, [field]: value }));
    setError(null);
    setShowWhatsAppFallback(false);
  };

  const handleClose = () => {
    setPlaced(null);
    onClose();
  };

  const handlePlaceOrder = async () => {
    const details = useSaved && profile ? profile : customer;
    const problem = validate(details);
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError(null);
    setShowWhatsAppFallback(false);
    try {
      const order = await placeOrder(details, cart);
      setPlaced({ order, items: cart, customer: details });
      setEditing(false);
      onOrderPlaced();
      refresh();
    } catch (e) {
      const fixable = e instanceof OrderError && e.isCustomerFixable;
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setShowWhatsAppFallback(!fixable);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      {/* Click outside to close */}
      <div className="absolute inset-0" onClick={handleClose} />

      <div
        className="relative w-full max-w-lg bg-white h-full shadow-2xl flex flex-col justify-between z-10 text-left"
        role="dialog"
        aria-modal="true"
        aria-label="Your cart"
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-[#15803d]">
              <i className="fa-solid fa-cart-shopping text-sm" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-slate-900">Your Harvest Box</h3>
              <p className="text-[11px] text-slate-500 font-[Outfit]">
                {placed ? 'Order received' : `${totalItemCount} ${totalItemCount === 1 ? 'item' : 'items'}`}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
            aria-label="Close cart"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        {placed ? (
          /* ── Order confirmation ─────────────────────────────── */
          <div className="flex-1 overflow-y-auto p-6 text-center font-[Outfit]">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-[#15803d] flex items-center justify-center mx-auto mb-4">
              <i className="fa-solid fa-check text-2xl" />
            </div>
            <p className="text-xs uppercase tracking-wider font-bold text-slate-500">Your order number</p>
            <p className="text-3xl font-black text-slate-900 font-serif mt-1">{placed.order.orderNumber}</p>
            <p className="text-sm text-slate-600 mt-3 max-w-xs mx-auto">
              We've received your order. Total <strong className="text-slate-900">₹{placed.order.total}</strong>
              {placed.order.deliveryFee === 0 ? ' with free delivery.' : ` including ₹${placed.order.deliveryFee} delivery.`}
            </p>
            <p className="text-xs text-slate-500 mt-2 max-w-xs mx-auto">
              Send it to us on WhatsApp so we can confirm the delivery time quickly.
            </p>
            <a
              href={buildWhatsAppText(placed.customer, placed.items, placed.order, placed.order.orderNumber)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 w-full py-3.5 bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold uppercase tracking-wider rounded-xl flex items-center justify-center gap-2"
            >
              <i className="fa-brands fa-whatsapp text-lg" />
              Send order on WhatsApp
            </a>
            <button
              type="button"
              onClick={handleClose}
              className="mt-3 text-xs font-bold text-slate-600 underline underline-offset-4"
            >
              Continue shopping
            </button>

            <div className="mt-6 pt-5 border-t border-slate-100 text-left">
              <p className="text-sm font-bold text-slate-900">
                <i className="fa-solid fa-bookmark text-[#15803d] mr-1.5" />
                Your details are saved
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Next time, ordering is one tap, and you can repeat this order from <strong>Account</strong>.
              </p>
              {isGuest && (
                <>
                  <p className="text-xs text-slate-500 mt-3">They're saved on this phone. To keep them on any phone:</p>
                  <GoogleButton className="mt-2" />
                </>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Free Delivery Bar */}
            <div className="bg-emerald-50 px-4 py-2 border-b border-emerald-100 text-xs text-emerald-900 flex items-center justify-between font-[Outfit]">
              <span className="flex items-center gap-1.5 font-medium">
                <i className="fa-solid fa-truck-fast text-emerald-600" />
                {isFreeDelivery
                  ? '🎉 You unlocked FREE delivery!'
                  : `Add ₹${FREE_DELIVERY_THRESHOLD - subtotal} more for FREE delivery`}
              </span>
              <span className="font-bold text-emerald-800">₹{FREE_DELIVERY_THRESHOLD}</span>
            </div>

            {/* Main Scrollable Content */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {cart.length === 0 ? (
                <div className="h-96 flex flex-col items-center justify-center text-center text-slate-400 p-6">
                  <div className="w-20 h-20 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                    <i className="fa-solid fa-basket-shopping text-3xl" />
                  </div>
                  {notice && (
                    <p className="mb-4 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900" role="status">
                      {notice}
                    </p>
                  )}
                  <p className="text-base font-bold text-slate-800 font-[Outfit]">Your harvest box is empty</p>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Add fresh vegetables, fruits and microgreens to get started.
                  </p>
                  <button
                    onClick={handleClose}
                    className="mt-5 px-5 py-2.5 bg-[#15803d] text-white rounded-xl text-xs font-bold tracking-wide uppercase shadow-sm hover:bg-[#166534] transition-all font-[Outfit]"
                  >
                    Browse Fresh Produce
                  </button>
                </div>
              ) : (
                <>
                  {/* 1. Items in Cart */}
                  <div className="p-4 space-y-3 bg-white">
                    {notice && (
                      <p className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900" role="status">
                        {notice}
                      </p>
                    )}
                    {cart.map((item) => (
                      <div
                        key={item.variant.id}
                        className="bg-slate-50/70 rounded-xl p-3 border border-slate-200/80 flex items-center gap-3"
                      >
                        <div className="w-14 h-14 rounded-lg bg-white border border-slate-200 shrink-0 p-1 flex items-center justify-center">
                          <img src={item.product.image} alt="" className="w-full h-full object-contain" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-bold text-slate-900 truncate font-[Outfit]">{item.product.name}</h4>
                          <p className="text-[11px] text-slate-500 truncate">{item.variant.label}</p>
                          <p className="text-xs font-bold text-[#15803d] mt-0.5">
                            ₹{item.variant.price}
                            <span className="text-[10px] font-normal text-slate-400 ml-1">
                              (₹{item.variant.price * item.quantity})
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                          <button
                            onClick={() => onUpdateQuantity(item.variant.id, -1)}
                            className="w-6 h-6 flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 text-xs font-bold"
                            aria-label={`Remove one ${item.product.name} ${item.variant.label}`}
                          >
                            -
                          </button>
                          <span className="w-5 text-center text-xs font-bold text-slate-900 font-[Outfit]">{item.quantity}</span>
                          <button
                            onClick={() => onUpdateQuantity(item.variant.id, 1)}
                            className="w-6 h-6 flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 text-xs font-bold"
                            aria-label={`Add one more ${item.product.name} ${item.variant.label}`}
                          >
                            +
                          </button>
                        </div>

                        <button
                          onClick={() => onRemoveItem(item.variant.id)}
                          className="text-slate-300 hover:text-red-500 p-1.5 rounded-lg transition-colors"
                          aria-label={`Remove ${item.product.name} ${item.variant.label}`}
                        >
                          <i className="fa-solid fa-trash-can text-xs" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* 2. Delivery details */}
                  <div className="p-4 bg-slate-50/50 space-y-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 font-[Outfit] flex items-center gap-1.5">
                      <i className="fa-solid fa-clipboard-check text-[#15803d]" />
                      Delivery details
                    </span>

                    {useSaved && profile ? (
                      <div className="bg-white rounded-xl p-3.5 border border-slate-200 flex items-start gap-3">
                        <i className="fa-solid fa-location-dot text-[#15803d] mt-1" />
                        <div className="flex-1 min-w-0 text-xs text-slate-600">
                          <p className="font-bold text-slate-900 text-sm">{profile.name}</p>
                          <p>{profile.phone}</p>
                          <p className="whitespace-pre-line">{profile.address}</p>
                          <p>PIN {profile.pincode}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomer(profile);
                            setEditing(true);
                          }}
                          className="text-xs font-bold text-[#15803d] underline underline-offset-4"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                    <div className="bg-white rounded-xl p-3.5 border border-slate-200 space-y-3">
                      <div>
                        <label htmlFor="cust-name" className={labelClass}>
                          Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="cust-name"
                          type="text"
                          autoComplete="name"
                          value={customer.name}
                          onChange={(e) => update('name', e.target.value)}
                          placeholder="Your full name"
                          className={inputClass}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label htmlFor="cust-phone" className={labelClass}>
                            Mobile <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="cust-phone"
                            type="tel"
                            inputMode="numeric"
                            autoComplete="tel-national"
                            value={customer.phone}
                            onChange={(e) => update('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                            placeholder="10-digit number"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label htmlFor="cust-pincode" className={labelClass}>
                            PIN code <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="cust-pincode"
                            type="text"
                            inputMode="numeric"
                            autoComplete="postal-code"
                            value={customer.pincode}
                            onChange={(e) => update('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="e.g. 411001"
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="cust-address" className={labelClass}>
                          Delivery address <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          id="cust-address"
                          rows={2}
                          autoComplete="street-address"
                          value={customer.address}
                          onChange={(e) => update('address', e.target.value)}
                          placeholder="House / flat no, society, street and landmark"
                          className={inputClass}
                        />
                      </div>
                    </div>
                    )}

                    {/* 3. Price summary */}
                    <div className="bg-white rounded-xl p-3.5 border border-slate-200 space-y-2 font-[Outfit]">
                      <div className="flex justify-between items-center text-xs text-slate-600">
                        <span>Subtotal ({totalItemCount} {totalItemCount === 1 ? 'item' : 'items'})</span>
                        <span className="font-semibold text-slate-900">₹{subtotal}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs text-slate-600">
                        <span>Delivery</span>
                        <span className={isFreeDelivery ? 'text-emerald-700 font-bold' : 'font-semibold text-slate-900'}>
                          {isFreeDelivery ? 'FREE' : `₹${deliveryFee}`}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-sm font-bold text-slate-900 border-t border-slate-100 pt-2">
                        <span>Total</span>
                        <span className="text-base text-[#15803d]">₹{grandTotal}</span>
                      </div>
                    </div>

                    {error && (
                      <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-800 text-xs font-[Outfit]" role="alert">
                        <p className="flex items-start gap-2">
                          <i className="fa-solid fa-circle-exclamation text-red-500 mt-0.5" />
                          <span>{error}</span>
                        </p>
                        {showWhatsAppFallback && (
                          <a
                            href={buildWhatsAppText(customer, cart, { subtotal, deliveryFee, total: grandTotal })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1.5 font-bold text-[#15803d] underline underline-offset-4"
                          >
                            <i className="fa-brands fa-whatsapp" />
                            Send this order on WhatsApp instead
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Checkout Bar */}
            {cart.length > 0 && (
              <div className="p-4 border-t border-slate-200 bg-white shadow-lg space-y-2.5">
                <div className="flex items-center justify-between text-xs font-[Outfit]">
                  <span className="text-[11px] text-slate-400 uppercase font-bold">Total to pay</span>
                  <span className="text-lg font-black text-slate-900 font-serif">₹{grandTotal}</span>
                </div>
                <button
                  type="button"
                  onClick={handlePlaceOrder}
                  disabled={submitting}
                  className="w-full py-3.5 bg-[#15803d] hover:bg-[#166534] disabled:opacity-60 disabled:cursor-wait text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-md flex items-center justify-center gap-2 font-[Outfit]"
                >
                  {submitting ? 'Placing order...' : 'Place order'}
                  {!submitting && <i className="fa-solid fa-arrow-right text-xs" />}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CartDrawer;
