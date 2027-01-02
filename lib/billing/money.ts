// Money and weight rules shared by the shop counter and the online shop.
// Weights are whole grams and money is whole paise: never decimals.
// The database uses exactly the same rules (supabase/03_shop_billing.sql), and its results are final.

export type Unit = 'kg' | 'piece' | 'dozen' | 'bunch' | 'box' | 'tray' | 'pack';

export const UNITS: { value: Unit; label: string; short: string }[] = [
  { value: 'kg', label: 'per kg (weighed)', short: 'kg' },
  { value: 'piece', label: 'per piece', short: 'pc' },
  { value: 'dozen', label: 'per dozen', short: 'dozen' },
  { value: 'bunch', label: 'per bunch', short: 'bunch' },
  { value: 'box', label: 'per box', short: 'box' },
  { value: 'tray', label: 'per tray', short: 'tray' },
  { value: 'pack', label: 'per pack', short: 'pack' },
];

export const unitShort = (unit: Unit) => UNITS.find((u) => u.value === unit)?.short ?? unit;
export const isWeighed = (unit: Unit) => unit === 'kg';

const assertWhole = (n: number, name: string) => {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${name} must be a whole number of 0 or more`);
};

/** round(grams × rate per kg ÷ 1000), halves rounded up. 750 g at 4000 paise/kg = 3000 paise. */
export function weightAmountPaise(grams: number, ratePaisePerKg: number): number {
  assertWhole(grams, 'grams');
  assertWhole(ratePaisePerKg, 'rate');
  return Math.floor((grams * ratePaisePerKg + 500) / 1000);
}

export function quantityAmountPaise(quantity: number, ratePaise: number): number {
  assertWhole(quantity, 'quantity');
  assertWhole(ratePaise, 'rate');
  return quantity * ratePaise;
}

export function lineAmountPaise(unit: Unit, ratePaise: number, amount: { grams?: number; quantity?: number }): number {
  return isWeighed(unit)
    ? weightAmountPaise(amount.grams ?? 0, ratePaise)
    : quantityAmountPaise(amount.quantity ?? 0, ratePaise);
}

/** Nearest whole rupee, halves rounded up. 21980 → 22000. */
export function roundToRupee(paise: number): number {
  assertWhole(paise, 'amount');
  return Math.floor((paise + 50) / 100) * 100;
}

/**
 * Online pack price from the product's rate, rounded to whole rupees.
 * packMilli is thousandths of the unit: 500 g of a kg product = 500, half a dozen = 500, 2 trays = 2000.
 */
export function packPricePaise(packMilli: number, ratePaise: number): number {
  return roundToRupee(weightAmountPaise(packMilli, ratePaise));
}

export type Discount =
  | { type: 'none' }
  | { type: 'amount'; paise: number }
  | { type: 'percent'; basisPoints: number }; // 250 = 2.5 %

export function discountPaise(subtotalPaise: number, discount: Discount): number {
  if (discount.type === 'amount') {
    assertWhole(discount.paise, 'discount');
    return Math.min(discount.paise, subtotalPaise);
  }
  if (discount.type === 'percent') {
    assertWhole(discount.basisPoints, 'discount');
    const bp = Math.min(discount.basisPoints, 10000);
    return Math.floor((subtotalPaise * bp + 5000) / 10000);
  }
  return 0;
}

export interface BillTotals {
  subtotalPaise: number;
  discountPaise: number;
  roundOffPaise: number; // may be negative, e.g. 22030 → 22000 is −30
  totalPaise: number;
}

/** Total = items total − discount, exact to the paisa. With roundOff, rounded to the nearest rupee. */
export function billTotals(lineAmounts: number[], discount: Discount, roundOff = false): BillTotals {
  const subtotal = lineAmounts.reduce((sum, a) => sum + a, 0);
  const off = discountPaise(subtotal, discount);
  const beforeRound = subtotal - off;
  const total = roundOff ? roundToRupee(beforeRound) : beforeRound;
  return { subtotalPaise: subtotal, discountPaise: off, roundOffPaise: total - beforeRound, totalPaise: total };
}

/** "By amount" helper: ₹20 at ₹40/kg → 500 g target. */
export function targetGramsForAmount(amountPaise: number, ratePaisePerKg: number): number {
  assertWhole(amountPaise, 'amount');
  if (ratePaisePerKg <= 0) return 0;
  return Math.floor((amountPaise * 1000 + Math.floor(ratePaisePerKg / 2)) / ratePaisePerKg);
}

// ── Text in and out (no floating-point arithmetic) ───────────────

/** "40", "40.5", "₹ 40.50" → 4050. Returns null if not a valid amount. */
export function parseRupees(text: string): number | null {
  const m = text.replace(/[₹,\s]/g, '').match(/^(\d{1,7})(?:\.(\d{0,2}))?$/);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** "750" g → 750; "2.2" kg → 2200. Returns null if not valid. */
export function parseWeightToGrams(text: string, unit: 'g' | 'kg'): number | null {
  const clean = text.replace(/\s/g, '');
  if (unit === 'g') {
    const m = clean.match(/^(\d{1,7})$/);
    return m ? Number(m[1]) : null;
  }
  const m = clean.match(/^(\d{1,4})(?:\.(\d{0,3}))?$/);
  if (!m) return null;
  return Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0'));
}

/** Thousandths of a unit from text: "0.5" dozen → 500, "2" trays → 2000. */
export function parseMilli(text: string): number | null {
  const m = text.replace(/\s/g, '').match(/^(\d{1,4})(?:\.(\d{0,3}))?$/);
  if (!m) return null;
  return Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0'));
}

export function formatMilli(milli: number): string {
  const whole = Math.floor(milli / 1000);
  const frac = String(milli % 1000).padStart(3, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

/** 3000 → "₹30.00"; −20 → "−₹0.20". */
export function formatRupees(paise: number): string {
  const sign = paise < 0 ? '−' : '';
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100).toLocaleString('en-IN');
  return `${sign}₹${rupees}.${String(abs % 100).padStart(2, '0')}`;
}

/** Whole rupees when there are no paise: 3500 → "₹35", 3550 → "₹35.50". */
export function formatRupeesShort(paise: number): string {
  return paise % 100 === 0 ? `₹${(paise / 100).toLocaleString('en-IN')}` : formatRupees(paise);
}

/** 750 → "750 g"; 2200 → "2.200 kg". */
export function formatGrams(grams: number): string {
  if (grams < 1000) return `${grams} g`;
  return `${Math.floor(grams / 1000)}.${String(grams % 1000).padStart(3, '0')} kg`;
}

/** "10" → 1000 basis points, "2.5" → 250. Returns null if not 0–100 with at most 2 decimals. */
export function parsePercent(text: string): number | null {
  const m = text.replace(/[%\s]/g, '').match(/^(\d{1,3})(?:\.(\d{0,2}))?$/);
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return bp <= 10000 ? bp : null;
}

/** 1000 → "10", 250 → "2.5". */
export function formatPercent(basisPoints: number): string {
  const whole = Math.floor(basisPoints / 100);
  const frac = String(basisPoints % 100).padStart(2, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}
