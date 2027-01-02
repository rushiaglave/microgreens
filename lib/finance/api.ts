// Finance page: database calls (supabase/05_finance.sql). Only owners get any data back.
import { supabase } from '../supabase';
import type { EntryKind, FinanceReport } from './metrics';
import type { Period } from './period';

export type PaymentMode = 'cash' | 'upi' | 'bank' | 'card' | 'other';
export type Segment = 'general' | 'microgreens';

export interface FinanceCategory {
  id: string;
  kind: EntryKind;
  name: string;
  segment: Segment;
  is_fixed: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface FinanceEntry {
  id: number;
  client_id: string;
  kind: EntryKind;
  category_id: string;
  entry_date: string;
  amount_paise: number;
  segment: Segment;
  payment_mode: PaymentMode | null;
  is_paid: boolean;
  party: string | null;
  note: string | null;
  recurring_id: number | null;
  status: 'active' | 'cancelled';
  cancel_reason: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface EntryInput {
  id?: number;
  client_id?: string;
  kind: EntryKind;
  category_id: string;
  entry_date: string;
  amount_paise: number;
  segment: Segment;
  payment_mode: PaymentMode | null;
  is_paid: boolean;
  party: string | null;
  note: string | null;
}

export interface RecurringCost {
  id: number;
  category_id: string;
  amount_paise: number;
  day_of_month: number;
  payment_mode: PaymentMode | null;
  party: string | null;
  note: string | null;
  starts_on: string;
  ends_on: string | null;
  is_active: boolean;
}

export interface EntryChange {
  id: number;
  changed_at: string;
  old_row: Partial<FinanceEntry>;
  new_row: Partial<FinanceEntry>;
}

export const KINDS: { value: EntryKind; label: string; help: string }[] = [
  { value: 'sale', label: 'Other sale', help: 'Sales not made on the billing page or the website: phone orders, restaurants, events.' },
  { value: 'purchase', label: 'Stock bought', help: 'What you paid for vegetables, fruit and microgreens supplies.' },
  { value: 'expense', label: 'Expense', help: 'Running costs: rent, salaries, electricity, packaging, fuel.' },
  { value: 'wastage', label: 'Wastage', help: 'Value of stock thrown away. Already paid for under "Stock bought", so it is shown but not subtracted again.' },
  { value: 'investment', label: 'Investment', help: 'One-time spending on things that last: scale, fridge, shop setup, deposit.' },
  { value: 'capital', label: 'Money put in', help: "Money put into the business by you, a partner, or a loan. It isn't income." },
];
export const kindLabel = (kind: EntryKind) => KINDS.find((k) => k.value === kind)?.label ?? kind;

export const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];
export const modeLabel = (mode: string | null) =>
  mode === 'credit' ? 'Not paid yet' : PAYMENT_MODES.find((m) => m.value === mode)?.label ?? '–';

const ERRORS: Record<string, string> = {
  NOT_OWNER: 'Only the owner can see or change finance. Ask the owner to give your account the owner role.',
  BAD_CATEGORY: 'Pick a category that matches the type of entry.',
  BAD_DATE: 'The date is not valid. It cannot be in the future.',
  BAD_AMOUNT: 'Enter an amount above ₹0.',
  BAD_SEGMENT: 'The microgreens choice is not valid.',
  BAD_PAYMENT_MODE: 'The payment method is not valid.',
  TEXT_TOO_LONG: 'A name or note is too long.',
  ENTRY_CANCELLED: 'This entry was cancelled, so it cannot be changed.',
  NOT_CANCELLABLE: 'This entry is already cancelled.',
  REASON_REQUIRED: 'Write a reason (at least 3 letters).',
  CATEGORY_EXISTS: 'A category with this name already exists.',
  BAD_NAME: 'The name must be 2 to 60 letters.',
  BAD_DAY: 'Pick a day from 1 to 28.',
  BAD_RANGE: 'The dates are not valid.',
  NOT_FOUND: 'Not found. Refresh the page.',
};

/** True when 05_finance.sql hasn't been run yet. */
export class FinanceSetupError extends Error {}

function toError(error: { message: string; code?: string }): Error {
  const code = Object.keys(ERRORS).find((key) => error.message.includes(key));
  if (code) return new Error(ERRORS[code]);
  if (error.code === 'PGRST202' || error.code === '42P01' || error.code === 'PGRST205' || /finance_|does not exist|schema cache/.test(error.message)) {
    return new FinanceSetupError('The finance tables are missing. Run supabase/05_finance.sql in Supabase (see docs/ADMIN_SETUP.md).');
  }
  return new Error('Could not reach the server. Check the internet and try again.');
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  let result;
  try {
    result = await supabase!.rpc(fn, args);
  } catch {
    throw new Error('No internet connection. Try again.');
  }
  if (result.error) throw toError(result.error);
  return result.data as T;
}

export const fetchReport = (p: Period) =>
  rpc<FinanceReport>('finance_report', {
    p_from: p.from, p_to: p.to, p_bucket: p.bucket, p_prev_from: p.prevFrom, p_prev_to: p.prevTo,
  });

/** Adds rent and other monthly fixed costs that have come due. Returns how many were added. */
export const postRecurringCosts = () => rpc<number>('post_recurring_costs');

export const saveEntry = (entry: EntryInput) => rpc<FinanceEntry & { duplicate: boolean }>('save_finance_entry', { p: entry });
export const cancelEntry = (id: number, reason: string) => rpc<FinanceEntry>('cancel_finance_entry', { p_id: id, p_reason: reason });

export const addCategory = (kind: EntryKind, name: string, segment: Segment, isFixed: boolean) =>
  rpc<FinanceCategory>('add_finance_category', { p_kind: kind, p_name: name, p_segment: segment, p_is_fixed: isFixed });
export const setCategoryActive = (id: string, active: boolean) =>
  rpc<null>('set_finance_category_active', { p_id: id, p_active: active });

export const saveRecurring = (cost: Partial<RecurringCost>) => rpc<RecurringCost>('save_recurring_cost', { p: cost });
export const stopRecurring = (id: number) => rpc<null>('stop_recurring_cost', { p_id: id });

async function select<T>(build: () => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T> {
  let result;
  try {
    result = await build();
  } catch {
    throw new Error('No internet connection. Try again.');
  }
  if (result.error) throw toError(result.error);
  return result.data as T;
}

export const fetchCategories = async () =>
  (await select<FinanceCategory[]>(() => supabase!.from('finance_categories').select('*')))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

export const fetchEntries = (from: string, to: string) =>
  select<FinanceEntry[]>(() =>
    supabase!.from('finance_entries').select('*').gte('entry_date', from).lte('entry_date', to)
      .order('entry_date', { ascending: false }).order('id', { ascending: false }).limit(2000));

/** Unpaid entries from any date: money customers owe and money owed to suppliers. */
export const fetchUnpaidEntries = () =>
  select<FinanceEntry[]>(() =>
    supabase!.from('finance_entries').select('*').eq('status', 'active').eq('is_paid', false)
      .order('entry_date', { ascending: true }).limit(500));

export const fetchEntryChanges = (entryId: number) =>
  select<EntryChange[]>(() =>
    supabase!.from('finance_entry_changes').select('id, changed_at, old_row, new_row').eq('entry_id', entryId).order('changed_at'));

export const fetchRecurring = () =>
  select<RecurringCost[]>(() => supabase!.from('finance_recurring').select('*').order('is_active', { ascending: false }).order('id'));

// ── Spreadsheet export ──────────────────────────────────────────

/** One CSV cell. Text that a spreadsheet could run as a formula is made safe with a leading '. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const toCsv = (rows: (string | number | null | undefined)[][]) =>
  rows.map((row) => row.map(csvCell).join(',')).join('\r\n');

/** Paise as a plain rupee number for spreadsheets: 123450 → "1234.50". */
export const csvRupees = (paise: number) => {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
};

export function downloadCsv(fileName: string, csv: string) {
  // The byte order mark makes Excel read ₹ and Marathi/Hindi names correctly.
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
