// The bill being made at the counter: pure functions, no screen or network code.
// The database recalculates everything again when the bill is saved (create_bill).
import { billTotals, BillTotals, Discount, isWeighed, lineAmountPaise, parsePercent, parseRupees, Unit } from './money';

export interface ShopProduct {
  id: string;
  name: string;
  category: string;
  unit: Unit;
  ratePaise: number;
  inStock: boolean;
  image: string;
}

/** One line on the bill. The name, unit and rate are copied when the line is added. */
export interface BillLine {
  key: string;
  productId: string;
  name: string;
  unit: Unit;
  ratePaise: number;
  grams?: number; // weighed products
  quantity?: number; // everything else
  fromScale?: boolean; // weight read from the scale (shown with ⚖), otherwise typed
}

export interface DiscountInput {
  mode: 'amount' | 'percent';
  text: string; // as typed: "10" means ₹10 or 10 %
}

export interface DraftBill {
  clientId: string; // made once per bill, so a retried save can never make a second bill
  lines: BillLine[];
  discount: DiscountInput;
  customerName: string;
  customerPhone: string;
  startedAt: string;
}

export type PaymentMode = 'cash' | 'upi' | 'split';

export interface PaymentInput {
  mode: PaymentMode;
  cashReceived: string; // cash mode: what the customer handed over (optional)
  splitCash: string; // split mode: the cash part; the rest is UPI
}

export const newDraft = (): DraftBill => ({
  clientId: crypto.randomUUID(),
  lines: [],
  discount: { mode: 'amount', text: '' },
  customerName: '',
  customerPhone: '',
  startedAt: new Date().toISOString(),
});

export const lineAmount = (line: BillLine) =>
  lineAmountPaise(line.unit, line.ratePaise, { grams: line.grams, quantity: line.quantity });

export function makeLine(product: ShopProduct, amount: { grams?: number; quantity?: number }): BillLine {
  return {
    key: crypto.randomUUID(),
    productId: product.id,
    name: product.name,
    unit: product.unit,
    ratePaise: product.ratePaise,
    ...(isWeighed(product.unit) ? { grams: amount.grams } : { quantity: amount.quantity }),
  };
}

/** Discount as typed. Returns an error message instead when it can't be used. */
export function parseDiscount(input: DiscountInput): Discount | string {
  const text = input.text.trim();
  if (!text) return { type: 'none' };
  if (input.mode === 'percent') {
    const bp = parsePercent(text);
    return bp === null ? 'Discount % must be between 0 and 100.' : bp === 0 ? { type: 'none' } : { type: 'percent', basisPoints: bp };
  }
  const paise = parseRupees(text);
  return paise === null ? 'Discount must be an amount like 10 or 12.50.' : paise === 0 ? { type: 'none' } : { type: 'amount', paise };
}

/** roundOff must match the shop setting, which the database uses for the real total. */
export function draftTotals(draft: DraftBill, roundOff = false): BillTotals {
  const discount = parseDiscount(draft.discount);
  return billTotals(draft.lines.map(lineAmount), typeof discount === 'string' ? { type: 'none' } : discount, roundOff);
}

export interface PaymentPlan {
  payments: { mode: 'cash' | 'upi'; amount_paise: number }[];
  cashReceivedPaise: number | null;
  changePaise: number;
}

/** Works out the payments for a total. Returns an error message when the input is not usable. */
export function planPayment(totalPaise: number, input: PaymentInput): PaymentPlan | string {
  if (totalPaise === 0) return { payments: [], cashReceivedPaise: null, changePaise: 0 };
  if (input.mode === 'upi') {
    return { payments: [{ mode: 'upi', amount_paise: totalPaise }], cashReceivedPaise: null, changePaise: 0 };
  }
  if (input.mode === 'cash') {
    const text = input.cashReceived.trim();
    if (!text) return { payments: [{ mode: 'cash', amount_paise: totalPaise }], cashReceivedPaise: null, changePaise: 0 };
    const received = parseRupees(text);
    if (received === null) return 'Cash received must be an amount like 500.';
    if (received < totalPaise) return 'Cash received is less than the total.';
    return { payments: [{ mode: 'cash', amount_paise: totalPaise }], cashReceivedPaise: received, changePaise: received - totalPaise };
  }
  const cash = parseRupees(input.splitCash.trim());
  if (cash === null || cash <= 0 || cash >= totalPaise) return 'For split payment, enter the cash part (less than the total). The rest is UPI.';
  return {
    payments: [
      { mode: 'cash', amount_paise: cash },
      { mode: 'upi', amount_paise: totalPaise - cash },
    ],
    cashReceivedPaise: null,
    changePaise: 0,
  };
}

export const PHONE_PATTERN = /^[6-9][0-9]{9}$/;

/** Checks the bill before saving. Returns an error message, or null when it can be saved. */
export function checkDraft(draft: DraftBill): string | null {
  if (draft.lines.length === 0) return 'Add at least one item.';
  if (draft.lines.length > 200) return 'A bill can have at most 200 lines.';
  const discount = parseDiscount(draft.discount);
  if (typeof discount === 'string') return discount;
  const phone = draft.customerPhone.trim();
  if (phone && !PHONE_PATTERN.test(phone)) return 'Mobile number must be 10 digits, starting with 6–9.';
  if (draft.customerName.trim().length > 80) return 'Customer name is too long.';
  return null;
}

/** The data sent to create_bill in the database. */
export function billPayload(draft: DraftBill, plan: PaymentPlan, counterCode: string) {
  const discount = parseDiscount(draft.discount);
  const d = typeof discount === 'string' ? { type: 'none' as const } : discount;
  return {
    client_id: draft.clientId,
    counter_code: counterCode,
    billed_at: new Date().toISOString(),
    customer: { name: draft.customerName.trim() || null, phone: draft.customerPhone.trim() || null },
    items: draft.lines.map((l) => ({
      product_id: l.productId,
      rate_paise: l.ratePaise,
      ...(isWeighed(l.unit) ? { weight_grams: l.grams } : { quantity: l.quantity }),
    })),
    discount:
      d.type === 'amount' ? { type: 'amount', value: d.paise }
      : d.type === 'percent' ? { type: 'percent', value: d.basisPoints }
      : { type: 'none', value: 0 },
    payments: plan.payments,
    cash_received_paise: plan.cashReceivedPaise,
  };
}

/** A bill as saved in the database (create_bill's answer). */
export interface SavedBill {
  id: number;
  client_id: string;
  bill_number: number;
  display_number: string;
  offline_number: string | null;
  counter_code: string;
  customer_name: string | null;
  customer_phone: string | null;
  subtotal_paise: number;
  discount_type: 'none' | 'amount' | 'percent';
  discount_value: number;
  discount_paise: number;
  round_off_paise: number;
  total_paise: number;
  cash_received_paise: number | null;
  change_paise: number | null;
  status: 'paid' | 'cancelled';
  cancel_reason: string | null;
  billed_at: string;
  items: {
    line_no: number;
    product_id: string | null;
    product_name: string;
    unit: Unit;
    rate_paise: number;
    weight_grams: number | null;
    quantity: number | null;
    amount_paise: number;
  }[];
  payments: { mode: 'cash' | 'upi'; amount_paise: number }[];
  duplicate?: boolean;
}
