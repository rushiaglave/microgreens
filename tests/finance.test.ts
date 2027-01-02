// Runs the real migrations (up to 05_finance.sql) on an in-memory Postgres
// and checks the finance rules: owner-only access, entries, fixed costs and the report.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const OWNER = '11111111-1111-1111-1111-111111111111';
const STAFF = '33333333-3333-3333-3333-333333333333';
const CUSTOMER = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BEFORE_FINANCE = ['schema.sql', 'seed.sql', '02_customer_accounts.sql', '03_shop_billing.sql', '04_receipt_links.sql'];

let db: PGlite;
let seq = 0;
const uuid = () => `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}`;

const as = (role: 'postgres' | 'anon' | 'authenticated', uid = '') =>
  db.exec(`reset role; set test.uid = '${uid}'; set role ${role};`);
const one = async <T = Record<string, unknown>>(sql: string, params?: unknown[]) =>
  (await db.query<T>(sql, params)).rows[0];
const failure = async (sql: string, params?: unknown[]) => {
  try {
    await db.query(sql, params);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

type Entry = { id: number; amount_paise: number; duplicate: boolean; segment: string; status: string };
const save = async (entry: Record<string, unknown>) =>
  (await one<{ r: Entry }>('select public.save_finance_entry($1::jsonb) as r', [JSON.stringify(entry)])).r;

const today = async () => (await one<{ d: string }>(`select public.kolkata_today()::text as d`)).d;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    insert into auth.users values ('${OWNER}', 'owner@example.com'), ('${STAFF}', 'staff@example.com'), ('${CUSTOMER}', null);
  `);
  for (const file of BEFORE_FINANCE) await db.exec(readFileSync(join(__dirname, '..', 'supabase', file), 'utf8'));
  // An admin who exists before the finance migration becomes an owner.
  await db.exec(`insert into public.admins (user_id, name) values ('${OWNER}', 'Owner')`);
  await db.exec(readFileSync(join(__dirname, '..', 'supabase', '05_finance.sql'), 'utf8'));
  await db.exec(`insert into public.admins (user_id, name) values ('${STAFF}', 'Counter staff')`);
});

describe('owner role', () => {
  it('makes existing admins owners and new admins staff', async () => {
    await as('postgres');
    const roles = (await db.query<{ name: string; role: string }>('select name, role from public.admins order by name')).rows;
    expect(roles).toEqual([{ name: 'Counter staff', role: 'staff' }, { name: 'Owner', role: 'owner' }]);
  });

  it('keeps finance away from visitors, customers and staff', async () => {
    for (const [role, uid] of [['anon', ''], ['authenticated', CUSTOMER], ['authenticated', STAFF]] as const) {
      await as(role, uid);
      const rows = await failure('select * from public.finance_entries');
      if (role === 'anon') expect(rows).not.toBeNull();
      else expect((await one<{ n: number }>('select count(*)::int n from public.finance_entries')).n).toBe(0);
      expect(await failure(`select public.finance_report(current_date, current_date, 'day')`)).toMatch(/NOT_OWNER|permission denied/);
      expect(await failure(`select public.save_finance_entry('{}'::jsonb)`)).toMatch(/NOT_OWNER|permission denied/);
      expect(await failure(`select public.post_recurring_costs()`)).toMatch(/NOT_OWNER|permission denied/);
    }
  });

  it('still lets staff do billing', async () => {
    await as('authenticated', STAFF);
    expect(await failure(`select public.daily_report(current_date)`)).toBeNull();
  });
});

describe('entries', () => {
  it('adds an entry once, even if the same one is sent twice', async () => {
    await as('authenticated', OWNER);
    const client_id = uuid();
    const entry = { client_id, kind: 'purchase', category_id: 'stock-mandi', entry_date: await today(), amount_paise: 450000, payment_mode: 'cash' };
    const first = await save(entry);
    const again = await save(entry);
    expect(first.duplicate).toBe(false);
    expect(again.duplicate).toBe(true);
    expect(again.id).toBe(first.id);
  });

  it('checks the category, amount and date', async () => {
    const d = await today();
    expect(await failure('select public.save_finance_entry($1::jsonb)', [JSON.stringify(
      { client_id: uuid(), kind: 'expense', category_id: 'stock-mandi', entry_date: d, amount_paise: 100 })])).toMatch(/BAD_CATEGORY/);
    expect(await failure('select public.save_finance_entry($1::jsonb)', [JSON.stringify(
      { client_id: uuid(), kind: 'expense', category_id: 'rent', entry_date: d, amount_paise: 0 })])).toMatch(/BAD_AMOUNT/);
    expect(await failure('select public.save_finance_entry($1::jsonb)', [JSON.stringify(
      { client_id: uuid(), kind: 'expense', category_id: 'rent', entry_date: '2099-01-01', amount_paise: 100 })])).toMatch(/BAD_DATE/);
  });

  it('takes the microgreens group from the category', async () => {
    const e = await save({ client_id: uuid(), kind: 'purchase', category_id: 'mg-seeds', entry_date: await today(), amount_paise: 80000, payment_mode: 'upi' });
    expect(e.segment).toBe('microgreens');
  });

  it('keeps the old values when an entry is edited', async () => {
    const e = await save({ client_id: uuid(), kind: 'expense', category_id: 'electricity', entry_date: await today(), amount_paise: 120000, payment_mode: 'upi' });
    await save({ id: e.id, kind: 'expense', category_id: 'electricity', entry_date: await today(), amount_paise: 135000, payment_mode: 'upi', note: 'Bill corrected' });
    const change = await one<{ old_amount: number; new_amount: number }>(
      `select (old_row->>'amount_paise')::int old_amount, (new_row->>'amount_paise')::int new_amount
       from public.finance_entry_changes where entry_id = $1`, [e.id]);
    expect(change).toEqual({ old_amount: 120000, new_amount: 135000 });
  });

  it('cancels with a reason and never deletes', async () => {
    const e = await save({ client_id: uuid(), kind: 'expense', category_id: 'marketing', entry_date: await today(), amount_paise: 50000, payment_mode: 'cash' });
    expect(await failure('select public.cancel_finance_entry($1, $2)', [e.id, ''])).toMatch(/REASON_REQUIRED/);
    await db.query('select public.cancel_finance_entry($1, $2)', [e.id, 'Entered twice']);
    expect(await failure('select public.save_finance_entry($1::jsonb)', [JSON.stringify(
      { id: e.id, kind: 'expense', category_id: 'marketing', entry_date: await today(), amount_paise: 1 })])).toMatch(/ENTRY_CANCELLED/);
    expect(await failure('delete from public.finance_entries')).not.toBeNull();
    expect(await failure(`insert into public.finance_entries (client_id, kind, category_id, entry_date, amount_paise)
      values ('${uuid()}', 'sale', 'sale-other', current_date, 100)`)).not.toBeNull();
    expect(await failure(`update public.finance_entries set amount_paise = 1`)).not.toBeNull();
  });

  it('lets the owner add their own category', async () => {
    const c = (await one<{ r: { id: string; kind: string } }>(
      `select public.add_finance_category('expense', 'Cleaning', 'general', false) as r`)).r;
    expect(c.kind).toBe('expense');
    expect(await failure(`select public.add_finance_category('expense', 'cleaning', 'general', false)`)).toMatch(/CATEGORY_EXISTS/);
  });
});

describe('online orders', () => {
  it('records the delivery time when an order is delivered', async () => {
    await as('anon');
    const variant = await one<{ id: string }>(`select id from public.product_variants where product_id = 'veg-tomato' and label = '500g'`);
    const order = (await one<{ r: { order_id: number } }>(
      `select public.place_order('Asha Patil', '9876543210', 'Flat 2, Green Society, Baner', '411045', $1::jsonb) as r`,
      [JSON.stringify([{ variant_id: variant.id, quantity: 2 }])])).r;
    await as('authenticated', OWNER);
    await db.query(`update public.orders set status = 'packed' where id = $1`, [order.order_id]);
    expect((await one<{ d: string | null }>('select delivered_at d from public.orders where id = $1', [order.order_id])).d).toBeNull();
    await db.query(`update public.orders set status = 'delivered' where id = $1`, [order.order_id]);
    expect((await one<{ d: string | null }>('select delivered_at d from public.orders where id = $1', [order.order_id])).d).not.toBeNull();
  });
});

describe('fixed costs', () => {
  it('adds each month once, from the start month up to now', async () => {
    await as('authenticated', OWNER);
    const start = (await one<{ d: string }>(`select (date_trunc('month', public.kolkata_today()::timestamp) - interval '2 months')::date::text d`)).d;
    const r = (await one<{ r: { id: number } }>('select public.save_recurring_cost($1::jsonb) as r',
      [JSON.stringify({ category_id: 'rent', amount_paise: 2500000, day_of_month: 1, payment_mode: 'bank', starts_on: start })])).r;
    expect((await one<{ n: number }>('select public.post_recurring_costs() n')).n).toBe(3);
    expect((await one<{ n: number }>('select public.post_recurring_costs() n')).n).toBe(0);

    // A cancelled month does not come back.
    const first = await one<{ id: number }>('select id from public.finance_entries where recurring_id = $1 order by entry_date limit 1', [r.id]);
    await db.query('select public.cancel_finance_entry($1, $2)', [first.id, 'Paid in a different way']);
    expect((await one<{ n: number }>('select public.post_recurring_costs() n')).n).toBe(0);

    await db.query('select public.stop_recurring_cost($1)', [r.id]);
    expect(await failure('select public.stop_recurring_cost($1)', [r.id])).toMatch(/NOT_FOUND/);
    await db.query('select public.cancel_finance_entry(id, $1) from public.finance_entries where recurring_id = $2 and status = $3',
      ['Test cleanup', r.id, 'active']);
  });
});

type Totals = Record<string, number>;
type Report = {
  totals: Totals;
  previous: Totals;
  series: { start: string; sales: number; stock_cost: number; expenses: number }[];
  payments: { shop_cash: number; shop_upi: number; manual: Record<string, number> };
  customers: { with_phone: number; repeat: number };
  top_products: { product_id: string; amount_paise: number }[];
  outstanding: { customers_owe: number; online_unpaid: number; online_unpaid_count: number; we_owe: number };
  since_start: { totals: Totals | null };
};

describe('report', () => {
  it('adds up sales and costs from every source', async () => {
    await as('authenticated', OWNER);
    const d = await today();
    const before = (await one<{ r: Report }>(`select public.finance_report($1::date, $1::date, 'day') as r`, [d])).r;

    // A shop bill with one microgreens line: ₹140 tomato + microgreens.
    const mg = await one<{ unit: string; rate_paise: number }>(`select unit, rate_paise from public.products where id = 'mg-beetroot'`);
    const mgLine = mg.unit === 'kg' ? { product_id: 'mg-beetroot', rate_paise: mg.rate_paise, weight_grams: 1000 }
      : { product_id: 'mg-beetroot', rate_paise: mg.rate_paise, quantity: 1 };
    const bill = (await one<{ r: { total_paise: number; subtotal_paise: number } }>('select public.create_bill($1::jsonb) as r', [JSON.stringify({
      client_id: uuid(), counter_code: 'K1', customer: { phone: '9876543210', name: 'Asha' },
      items: [{ product_id: 'veg-tomato', rate_paise: 7000, weight_grams: 2000 }, mgLine],
      payments: [{ mode: 'upi', amount_paise: Math.round((14000 + mg.rate_paise) / 100) * 100 }],
    })])).r;

    // An unpaid other sale, a rent expense (fixed), wastage, an investment and owner's money.
    await save({ client_id: uuid(), kind: 'sale', category_id: 'sale-restaurant', entry_date: d, amount_paise: 300000, is_paid: false, party: 'Cafe Baner' });
    await save({ client_id: uuid(), kind: 'expense', category_id: 'rent', entry_date: d, amount_paise: 2000000, payment_mode: 'bank' });
    await save({ client_id: uuid(), kind: 'expense', category_id: 'delivery', entry_date: d, amount_paise: 10000, payment_mode: 'cash' });
    await save({ client_id: uuid(), kind: 'wastage', category_id: 'waste-spoiled', entry_date: d, amount_paise: 25000 });
    await save({ client_id: uuid(), kind: 'investment', category_id: 'inv-equipment', entry_date: d, amount_paise: 1500000, payment_mode: 'upi' });
    await save({ client_id: uuid(), kind: 'capital', category_id: 'cap-owner', entry_date: d, amount_paise: 5000000, payment_mode: 'bank' });

    const r = (await one<{ r: Report }>(`select public.finance_report($1::date, $1::date, 'day') as r`, [d])).r;
    const diff = (k: string) => r.totals[k] - before.totals[k];
    expect(diff('shop_sales')).toBe(bill.total_paise);
    expect(diff('shop_bills')).toBe(1);
    expect(diff('mg_sales')).toBe(Math.round(mg.rate_paise * bill.total_paise / bill.subtotal_paise));
    expect(diff('manual_sales')).toBe(300000);
    expect(diff('unpaid_sales')).toBe(300000);
    expect(diff('expenses')).toBe(2010000);
    expect(diff('fixed_expenses')).toBe(2000000);
    expect(diff('delivery_cost')).toBe(10000);
    expect(diff('wastage')).toBe(25000);
    expect(diff('investment')).toBe(1500000);
    expect(diff('capital')).toBe(5000000);
    expect(r.payments.shop_upi - before.payments.shop_upi).toBe(bill.total_paise);
    expect(r.payments.manual.credit).toBe(300000);
    expect(r.outstanding.customers_owe).toBe(300000);
    expect(r.customers.with_phone).toBeGreaterThanOrEqual(1);
    expect(r.top_products.some((p) => p.product_id === 'veg-tomato')).toBe(true);
    expect(r.series).toHaveLength(1);
    expect(r.since_start.totals).not.toBeNull();
  });

  it('counts the delivered online order with its delivery charge apart', async () => {
    const d = await today();
    const r = (await one<{ r: Report }>(`select public.finance_report($1::date, $1::date, 'day') as r`, [d])).r;
    expect(r.totals.online_orders).toBe(1);
    expect(r.totals.online_sales).toBe(7000);
    expect(r.totals.delivery_income).toBe(5000);
    expect(r.outstanding.online_unpaid).toBe(12000);
  });

  it('leaves cancelled entries and cancelled bills out', async () => {
    const d = await today();
    const before = (await one<{ r: Report }>(`select public.finance_report($1::date, $1::date, 'day') as r`, [d])).r;
    const e = await save({ client_id: uuid(), kind: 'expense', category_id: 'repairs', entry_date: d, amount_paise: 70000, payment_mode: 'cash' });
    await db.query('select public.cancel_finance_entry($1, $2)', [e.id, 'Wrong shop']);
    const billId = (await one<{ id: number }>(`select id from public.bills where status = 'paid' order by id desc limit 1`)).id;
    const total = (await one<{ t: number }>('select total_paise t from public.bills where id = $1', [billId])).t;
    await db.query('select public.cancel_bill($1, $2)', [billId, 'Customer returned items']);
    const after = (await one<{ r: Report }>(`select public.finance_report($1::date, $1::date, 'day') as r`, [d])).r;
    expect(after.totals.expenses).toBe(before.totals.expenses);
    expect(after.totals.shop_sales).toBe(before.totals.shop_sales - total);
  });

  it('makes week and month buckets for the chart', async () => {
    const r = (await one<{ r: Report }>(`select public.finance_report('2026-04-01', '2027-03-31', 'month') as r`)).r;
    expect(r.series).toHaveLength(12);
    expect(r.series[0].start).toBe('2026-04-01');
    const w = (await one<{ r: Report }>(`select public.finance_report('2026-12-28', '2027-01-03', 'week') as r`)).r;
    expect(w.series).toHaveLength(1);
    expect(w.series[0].start).toBe('2026-12-28'); // a Monday
    expect(await failure(`select public.finance_report('2026-02-01', '2026-01-01', 'day')`)).toMatch(/BAD_RANGE/);
  });
});
