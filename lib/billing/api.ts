// Billing counter: database calls and things remembered on this computer.
import { supabase } from '../supabase';
import type { DraftBill, SavedBill, ShopProduct } from './bill';
import type { Unit } from './money';
import { FSSAI_NUMBER } from '../../constants';

export interface ShopSettings {
  shop_name: string;
  address: string;
  phone: string;
  gstin: string | null;
  receipt_footer: string;
  review_url: string | null; // QR codes at the bottom of the bill (04_receipt_links.sql)
  instagram_url: string | null;
  fssai_no: string | null; // 06_fssai.sql
  round_off: boolean; // 07_exact_totals.sql: false = exact totals
}

export const DEFAULT_SETTINGS: ShopSettings = {
  shop_name: 'Prakriti Greens',
  address: 'Shop No. A2-8, Nancy Hill View Phase 1, Pan Card Road, Baner, Pune',
  phone: '+91 9518554338',
  gstin: null,
  fssai_no: FSSAI_NUMBER,
  receipt_footer: 'Thank you! Visit again.',
  review_url: 'https://g.page/r/CeZtH1-u4SjUEBM/review',
  instagram_url: 'https://www.instagram.com/prakriti__greens/',
  round_off: false,
};

export async function fetchShopProducts(): Promise<ShopProduct[]> {
  const { data, error } = await supabase!
    .from('products')
    .select('id, name, category, unit, rate_paise, is_available, image, sort_order')
    .eq('sold_in_shop', true)
    .not('rate_paise', 'is', null)
    .order('sort_order');
  if (error) throw new Error(error.message);
  return (data as { id: string; name: string; category: string; unit: Unit; rate_paise: number; is_available: boolean; image: string }[])
    .map((p) => ({ id: p.id, name: p.name, category: p.category, unit: p.unit, ratePaise: p.rate_paise, inStock: p.is_available, image: p.image }));
}

export async function fetchShopSettings(): Promise<ShopSettings> {
  const { data, error } = await supabase!
    .from('shop_settings')
    .select('*')
    .eq('id', 1)
    .single();
  if (error) throw new Error(error.message);
  // Before 04_receipt_links.sql is run the link columns are missing: use the defaults for them.
  const row = data as Partial<ShopSettings>;
  // Before 07_exact_totals.sql is run the database still rounds every bill, so the page must too,
  // or the totals won't match and bills can't be saved.
  const roundOff = row.round_off ?? true;
  write(KEYS.roundOff, roundOff);
  return { ...DEFAULT_SETTINGS, ...row, round_off: roundOff };
}

/** The round off setting last read from the database, for when it can't be reached. */
export const getRememberedRoundOff = () => read<boolean>(KEYS.roundOff, false);

const BILL_ERRORS: Record<string, string> = {
  NOT_ADMIN: 'Only admins can save bills. Please sign in again.',
  UNKNOWN_PRODUCT: 'A product on this bill was deleted. Remove it and try again.',
  INVALID_RATE: 'A rate on this bill is not valid.',
  INVALID_WEIGHT: 'A weight on this bill is not valid.',
  INVALID_QUANTITY: 'A quantity on this bill is not valid.',
  INVALID_DISCOUNT: 'The discount is not valid.',
  INVALID_PAYMENT: 'The payment is not valid.',
  PAYMENT_MISMATCH: 'Payments do not add up to the total. Check the payment.',
  NOT_ENOUGH_CASH: 'Cash received is less than the cash part.',
  INVALID_PHONE: 'Mobile number must be 10 digits, starting with 6–9.',
  INVALID_NAME: 'Customer name is too long.',
  INVALID_ITEMS: 'A bill needs 1 to 200 items.',
  INVALID_COUNTER: 'The counter code in Settings is not valid.',
};

export class BillSaveError extends Error {
  /** true when the internet or server failed, so trying again with the same bill is safe. */
  constructor(message: string, readonly canRetry: boolean) {
    super(message);
  }
}

export async function saveBill(payload: object): Promise<SavedBill> {
  let result;
  try {
    result = await supabase!.rpc('create_bill', { p_bill: payload });
  } catch {
    throw new BillSaveError('No internet connection. The bill is still here: try again.', true);
  }
  const { data, error } = result;
  if (error) {
    const code = Object.keys(BILL_ERRORS).find((key) => error.message.includes(key));
    if (code) throw new BillSaveError(BILL_ERRORS[code], false);
    throw new BillSaveError('Could not reach the server. The bill is still here: try again.', true);
  }
  return data as SavedBill;
}

export async function findCustomerName(phone: string): Promise<string | null> {
  const { data, error } = await supabase!.rpc('find_customer_by_phone', { p_phone: phone });
  if (error || !data) return null;
  return (data as { name: string | null }).name ?? null;
}

// ── Remembered on this computer ─────────────────────────────────

const KEYS = {
  counter: 'pg.billing.counterCode',
  autoPrint: 'pg.billing.autoPrint',
  held: 'pg.billing.heldBills',
  current: 'pg.billing.currentBill',
  roundOff: 'pg.billing.roundOff',
};

const read = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: billing still works, it just isn't remembered.
  }
};

export const COUNTER_PATTERN = /^[A-Z0-9]{1,6}$/;
export const getCounterCode = () => {
  const code = read<string>(KEYS.counter, 'K1');
  return COUNTER_PATTERN.test(code) ? code : 'K1';
};
export const setCounterCode = (code: string) => write(KEYS.counter, code);

export const getAutoPrint = () => read<boolean>(KEYS.autoPrint, true);
export const setAutoPrint = (on: boolean) => write(KEYS.autoPrint, on);

export interface HeldBill {
  heldAt: string;
  draft: DraftBill;
}
export const getHeldBills = () => read<HeldBill[]>(KEYS.held, []);
export const setHeldBills = (bills: HeldBill[]) => write(KEYS.held, bills);

/** The bill on screen, so a page refresh doesn't lose it. */
export const getCurrentDraft = () => read<DraftBill | null>(KEYS.current, null);
export const setCurrentDraft = (draft: DraftBill | null) => write(KEYS.current, draft);
