import { supabase, SUPABASE_MISSING_MESSAGE } from './supabase';
import { CartItem, Category, Product } from '../types';
import { packPricePaise } from './billing/money';

interface ProductRow {
  id: string;
  name: string;
  description: string;
  image: string;
  category: Category;
  badge: string | null;
  benefits: string[];
  is_available: boolean;
  sold_online: boolean;
  rate_paise: number | null;
  product_variants: { id: string; label: string; pack_milli: number | null; is_available: boolean; sort_order: number }[];
}

export async function fetchProducts(): Promise<Product[]> {
  if (!supabase) throw new Error(SUPABASE_MISSING_MESSAGE);
  const { data, error } = await supabase
    .from('products')
    .select('id, name, description, image, category, badge, benefits, is_available, sold_online, rate_paise, product_variants (id, label, pack_milli, is_available, sort_order)')
    .eq('sold_online', true)
    .order('sort_order');
  if (error) throw error;

  return (data as ProductRow[]).map((row) => {
    // Pack prices come from the product's rate (500 g at ₹70/kg = ₹35), in whole rupees.
    // An admin who is logged in can read hidden sizes too, so filter them here as well.
    const rate = row.rate_paise;
    const variants = row.product_variants
      .filter((v) => v.is_available && v.pack_milli !== null && rate !== null)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((v) => ({ id: v.id, label: v.label, price: packPricePaise(v.pack_milli!, rate!) / 100 }));
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      image: row.image,
      category: row.category,
      badge: row.badge ?? undefined,
      benefits: row.benefits ?? [],
      inStock: row.is_available && variants.length > 0,
      variants,
    };
  });
}

export interface CustomerDetails {
  name: string;
  phone: string;
  address: string;
  pincode: string;
}

export interface PlacedOrder {
  orderId: number;
  orderNumber: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
}

const ORDER_ERRORS: Record<string, string> = {
  INVALID_NAME: 'Please enter your name.',
  INVALID_PHONE: 'Please enter a valid 10-digit mobile number.',
  INVALID_ADDRESS: 'Please enter your full delivery address.',
  INVALID_PINCODE: 'Please enter a valid 6-digit PIN code.',
  INVALID_ITEMS: 'Your cart is empty.',
  INVALID_QUANTITY: 'Please check the quantities in your cart.',
  ITEM_UNAVAILABLE: 'Some items in your cart just went out of stock or changed. Please refresh the page and try again.',
};

export class OrderError extends Error {
  // true when the problem is with what the customer entered, so a WhatsApp fallback won't help.
  constructor(message: string, readonly isCustomerFixable: boolean) {
    super(message);
  }
}

export async function placeOrder(customer: CustomerDetails, cart: CartItem[]): Promise<PlacedOrder> {
  if (!supabase) throw new OrderError(SUPABASE_MISSING_MESSAGE, false);
  await ensureCustomerSession();
  const { data, error } = await supabase.rpc('place_order', {
    p_name: customer.name,
    p_phone: customer.phone,
    p_address: customer.address,
    p_pincode: customer.pincode,
    p_items: cart.map((item) => ({ variant_id: item.variant.id, quantity: item.quantity })),
  });
  if (error) {
    const code = Object.keys(ORDER_ERRORS).find((key) => error.message.includes(key));
    if (code) throw new OrderError(ORDER_ERRORS[code], true);
    throw new OrderError('We could not save your order right now.', false);
  }
  const result = data as { order_id: number; subtotal: number; delivery_fee: number; total: number };
  return {
    orderId: result.order_id,
    orderNumber: formatOrderNumber(result.order_id),
    subtotal: Number(result.subtotal),
    deliveryFee: Number(result.delivery_fee),
    total: Number(result.total),
  };
}

export const formatOrderNumber = (id: number) => `PG-${id}`;

// Before the first order, create the silent account so the order is remembered.
export async function ensureCustomerSession(): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  // If this fails (for example anonymous sign-ins are switched off), the order is still
  // placed; it just isn't remembered.
  await supabase.auth.signInAnonymously();
}
