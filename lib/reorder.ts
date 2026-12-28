import { CartItem, Product } from '../types';
import { PastOrder } from './customer';

// Turns a past order back into cart lines at today's prices.
// Sizes that are no longer on sale are reported so the customer knows.
export function reorderItems(order: PastOrder, products: Product[]): { items: CartItem[]; unavailable: string[] } {
  const items: CartItem[] = [];
  const unavailable: string[] = [];
  for (const past of order.items) {
    const product = products.find((p) => p.inStock && p.variants.some((v) => v.id === past.variantId));
    const variant = product?.variants.find((v) => v.id === past.variantId);
    if (product && variant) items.push({ product, variant, quantity: past.quantity });
    else unavailable.push(`${past.productName} (${past.variantLabel})`);
  }
  return { items, unavailable };
}

// Adds lines to a cart, joining quantities of the same size.
export function mergeIntoCart(cart: CartItem[], add: CartItem[]): CartItem[] {
  const next = cart.map((item) => ({ ...item }));
  for (const line of add) {
    const existing = next.find((item) => item.variant.id === line.variant.id);
    if (existing) existing.quantity = Math.min(50, existing.quantity + line.quantity);
    else next.push({ ...line });
  }
  return next;
}
