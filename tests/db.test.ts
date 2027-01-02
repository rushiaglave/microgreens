// Runs the real Supabase migration files on an in-memory Postgres (PGlite)
// and checks the billing rules and access rules.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const ADMIN = '11111111-1111-1111-1111-111111111111';
const CUSTOMER = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const MIGRATIONS = ['schema.sql', 'seed.sql', '02_customer_accounts.sql', '03_shop_billing.sql', '04_receipt_links.sql', '05_finance.sql', '06_fssai.sql', '07_exact_totals.sql', '08_rewards.sql'];

let db: PGlite;
let migrationReport: Record<string, unknown>[] = [];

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

let clientSeq = 0;
const newClientId = () => `00000000-0000-4000-8000-${String(++clientSeq).padStart(12, '0')}`;

type BillResult = {
  bill_number: number;
  display_number: string;
  subtotal_paise: number;
  discount_paise: number;
  round_off_paise: number;
  total_paise: number;
  change_paise: number | null;
  duplicate: boolean;
  items: { product_name: string; rate_paise: number; amount_paise: number }[];
};

const createBill = async (bill: Record<string, unknown>) =>
  (await one<{ r: BillResult }>('select public.create_bill($1::jsonb) as r', [JSON.stringify(bill)])).r;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    insert into auth.users values ('${ADMIN}', 'admin@example.com'), ('${CUSTOMER}', null);
  `);
  for (const file of MIGRATIONS) {
    const results = await db.exec(readFileSync(join(__dirname, '..', 'supabase', file), 'utf8'));
    if (file === '03_shop_billing.sql') migrationReport = results[results.length - 1].rows;
  }
  await db.exec(`insert into public.admins values ('${ADMIN}', 'Admin')`);
});

describe('rates migration', () => {
  it('gives products a unit and a rate from the old prices', async () => {
    await as('postgres');
    const tomato = await one<{ unit: string; rate_paise: number }>(
      `select unit, rate_paise from public.products where id = 'veg-tomato'`);
    expect(tomato).toEqual({ unit: 'kg', rate_paise: 7000 }); // ₹35 for 500 g → ₹70/kg
    const banana = await one<{ unit: string }>(`select unit from public.products where id = 'fr-banana'`);
    expect(banana.unit).toBe('dozen');
  });

  it('reads pack sizes from size names', async () => {
    const sizes = (await db.query<{ label: string; pack_milli: number }>(
      `select label, pack_milli from public.product_variants where product_id = 'veg-tomato' order by sort_order`)).rows;
    expect(sizes.find((s) => s.label === '500g')?.pack_milli).toBe(500);
    expect(sizes.every((s) => s.pack_milli !== null)).toBe(true);
  });

  it('keeps every on-sale size usable and reports changed prices', async () => {
    const broken = await one<{ n: number }>(`
      select count(*)::int n from public.product_variants v join public.products p on p.id = v.product_id
      where v.is_available and (v.pack_milli is null or p.rate_paise is null)`);
    expect(broken.n).toBe(0);
    expect(Array.isArray(migrationReport)).toBe(true);
  });
});

describe('access rules', () => {
  it('blocks visitors and customers from bills and billing functions', async () => {
    await as('anon');
    expect(await failure('select * from public.bills')).not.toBeNull();
    expect(await failure(`select public.create_bill('{}'::jsonb)`)).not.toBeNull();

    await as('authenticated', CUSTOMER);
    expect((await one<{ n: number }>('select count(*)::int n from public.bills')).n).toBe(0);
    expect(await failure(`select public.create_bill('{"client_id":"${newClientId()}"}'::jsonb)`)).toMatch(/NOT_ADMIN/);
    expect(await failure(`select public.daily_report(current_date)`)).toMatch(/NOT_ADMIN/);
    expect(await failure(`select public.find_customer_by_phone('9876543210')`)).toMatch(/NOT_ADMIN/);
    expect(await failure(`update public.products set rate_paise = 1 where id = 'veg-tomato'`)).toBeNull();
    await as('postgres');
    expect((await one<{ rate_paise: number }>(`select rate_paise from public.products where id = 'veg-tomato'`)).rate_paise).toBe(7000);
  });

  it('never lets anyone delete a bill', async () => {
    await as('authenticated', ADMIN);
    expect(await failure('delete from public.bills')).not.toBeNull();
    expect(await failure('delete from public.bill_items')).not.toBeNull();
  });
});

describe('create_bill', () => {
  it('calculates weighed lines in whole paise and keeps the exact total', async () => {
    await as('authenticated', ADMIN);
    const bill = await createBill({
      client_id: newClientId(),
      counter_code: 'K1',
      items: [
        { product_id: 'veg-tomato', rate_paise: 4000, weight_grams: 750 }, // ₹30.00
        { product_id: 'veg-tomato', rate_paise: 3000, weight_grams: 2200 }, // ₹66.00
        { product_id: 'veg-tomato', rate_paise: 4000, weight_grams: 320 }, // ₹12.80
        { product_id: 'veg-tomato', rate_paise: 18000, weight_grams: 1150 }, // ₹207.00
      ],
      payments: [{ mode: 'cash', amount_paise: 31580 }],
      cash_received_paise: 50000,
    });
    expect(bill.items.map((i) => i.amount_paise)).toEqual([3000, 6600, 1280, 20700]);
    expect(bill.subtotal_paise).toBe(31580);
    expect(bill.round_off_paise).toBe(0);
    expect(bill.total_paise).toBe(31580);
    expect(bill.change_paise).toBe(18420);
    expect(bill.display_number).toBe('S-1001');
  });

  it('rounds ₹219.80 to ₹220 only when round off is switched on in Settings', async () => {
    const bill = {
      counter_code: 'K1',
      items: [{ product_id: 'veg-kobi', rate_paise: 21980, quantity: 1 }],
      payments: [{ mode: 'upi', amount_paise: 22000 }],
    };
    expect(await failure('select public.create_bill($1::jsonb)', [JSON.stringify({ ...bill, client_id: newClientId() })]))
      .toMatch(/PAYMENT_MISMATCH/); // exact total is ₹219.80
    await db.query('update public.shop_settings set round_off = true');
    const rounded = await createBill({ ...bill, client_id: newClientId() });
    expect(rounded.total_paise).toBe(22000);
    expect(rounded.round_off_paise).toBe(20);
    await db.query('update public.shop_settings set round_off = false');
  });

  it('does not let customers switch round off', async () => {
    await as('authenticated', CUSTOMER);
    await db.query('update public.shop_settings set round_off = true');
    await as('authenticated', ADMIN);
    expect((await one<{ round_off: boolean }>('select round_off from public.shop_settings')).round_off).toBe(false);
  });

  it('applies amount and percent discounts', async () => {
    const amount = await createBill({
      client_id: newClientId(), counter_code: 'K1',
      items: [{ product_id: 'veg-tomato', rate_paise: 4000, weight_grams: 1000 }],
      discount: { type: 'amount', value: 500 },
      payments: [{ mode: 'cash', amount_paise: 3500 }],
    });
    expect(amount.total_paise).toBe(3500);
    const percent = await createBill({
      client_id: newClientId(), counter_code: 'K1',
      items: [{ product_id: 'veg-tomato', rate_paise: 4000, weight_grams: 1000 }],
      discount: { type: 'percent', value: 1000 }, // 10 %
      payments: [{ mode: 'cash', amount_paise: 1600 }, { mode: 'upi', amount_paise: 2000 }],
    });
    expect(percent.discount_paise).toBe(400);
    expect(percent.total_paise).toBe(3600);
  });

  it('rejects payments that do not add up to the total', async () => {
    expect(await failure('select public.create_bill($1::jsonb)', [JSON.stringify({
      client_id: newClientId(), counter_code: 'K1',
      items: [{ product_id: 'veg-tomato', rate_paise: 4000, weight_grams: 1000 }],
      payments: [{ mode: 'cash', amount_paise: 3000 }],
    })])).toMatch(/PAYMENT_MISMATCH/);
  });

  it('rejects a weight on a counted product, and zero weight', async () => {
    const base = { counter_code: 'K1', payments: [{ mode: 'cash', amount_paise: 100 }] };
    expect(await failure('select public.create_bill($1::jsonb)', [JSON.stringify({
      ...base, client_id: newClientId(), items: [{ product_id: 'veg-kobi', rate_paise: 100, weight_grams: 500 }],
    })])).toMatch(/INVALID_QUANTITY/);
    expect(await failure('select public.create_bill($1::jsonb)', [JSON.stringify({
      ...base, client_id: newClientId(), items: [{ product_id: 'veg-tomato', rate_paise: 100, weight_grams: 0 }],
    })])).toMatch(/INVALID_WEIGHT/);
  });

  it('does not create a duplicate when an offline bill is sent again', async () => {
    const clientId = newClientId();
    const bill = {
      client_id: clientId, counter_code: 'K1', offline_number: 'T-K1-0005',
      items: [{ product_id: 'veg-tomato', rate_paise: 4000, weight_grams: 500 }],
      payments: [{ mode: 'cash', amount_paise: 2000 }],
    };
    const first = await createBill(bill);
    const retry = await createBill(bill);
    expect(first.duplicate).toBe(false);
    expect(retry.duplicate).toBe(true);
    expect(retry.bill_number).toBe(first.bill_number);
    const n = await one<{ n: number }>('select count(*)::int n from public.bills where client_id = $1', [clientId]);
    expect(n.n).toBe(1);
  });

  it('keeps bill numbers sequential without gaps after a failed bill', async () => {
    const numbers = (await db.query<{ bill_number: number }>('select bill_number from public.bills order by bill_number')).rows
      .map((r) => r.bill_number);
    expect(numbers).toEqual(numbers.map((_, i) => 1001 + i));
  });

  it('does not change old bills when a rate changes, and logs the change', async () => {
    const bill = await createBill({
      client_id: newClientId(), counter_code: 'K1',
      items: [{ product_id: 'veg-tomato', rate_paise: 7000, weight_grams: 1000 }],
      payments: [{ mode: 'cash', amount_paise: 7000 }],
    });
    await db.query(`update public.products set rate_paise = 9000 where id = 'veg-tomato'`);
    const saved = await one<{ rate_paise: number; amount_paise: number }>(`
      select i.rate_paise, i.amount_paise from public.bill_items i join public.bills b on b.id = i.bill_id
      where b.bill_number = $1`, [bill.bill_number]);
    expect(saved).toEqual({ rate_paise: 7000, amount_paise: 7000 });
    const history = await one<{ old_rate_paise: number; new_rate_paise: number }>(
      `select old_rate_paise, new_rate_paise from public.price_history where product_id = 'veg-tomato' order by id desc limit 1`);
    expect(history).toEqual({ old_rate_paise: 7000, new_rate_paise: 9000 });
  });

  it('saves the customer and finds them by mobile', async () => {
    await createBill({
      client_id: newClientId(), counter_code: 'K2', customer: { name: 'Ramesh', phone: '9876500000' },
      items: [{ product_id: 'veg-kothambir', rate_paise: 1500, quantity: 2 }],
      payments: [{ mode: 'upi', amount_paise: 3000 }],
    });
    const found = await one<{ r: { name: string } }>(`select public.find_customer_by_phone('9876500000') as r`);
    expect(found.r.name).toBe('Ramesh');
  });
});

describe('cancel and report', () => {
  it('cancels with a reason and leaves cancelled bills out of the report', async () => {
    await as('authenticated', ADMIN);
    const before = (await one<{ r: { sales_paise: number; bill_count: number } }>(
      `select public.daily_report((now() at time zone 'Asia/Kolkata')::date) as r`)).r;
    const id = (await one<{ id: number }>('select id from public.bills order by id limit 1')).id;
    const total = (await one<{ total_paise: number }>('select total_paise from public.bills where id = $1', [id])).total_paise;

    expect(await failure('select public.cancel_bill($1, $2)', [id, ''])).toMatch(/REASON_REQUIRED/);
    await db.query('select public.cancel_bill($1, $2)', [id, 'Customer returned items']);
    expect(await failure('select public.cancel_bill($1, $2)', [id, 'Again please'])).toMatch(/NOT_CANCELLABLE/);

    const after = (await one<{ r: { sales_paise: number; bill_count: number; cancelled_count: number; cash_paise: number; upi_paise: number } }>(
      `select public.daily_report((now() at time zone 'Asia/Kolkata')::date) as r`)).r;
    expect(after.bill_count).toBe(before.bill_count - 1);
    expect(after.sales_paise).toBe(before.sales_paise - total);
    expect(after.cancelled_count).toBe(1);
    expect(after.cash_paise + after.upi_paise).toBe(after.sales_paise);
  });
});

describe('online orders use the rate', () => {
  it('prices packs from the product rate', async () => {
    await as('postgres');
    await db.query(`update public.products set rate_paise = 7000 where id = 'veg-tomato'`);
    const variant = await one<{ id: string }>(
      `select id from public.product_variants where product_id = 'veg-tomato' and label = '500g'`);
    await as('anon');
    const r = (await one<{ r: { subtotal: number; delivery_fee: number } }>(
      `select public.place_order('Asha Patil', '9876543210', 'Flat 2, Green Society, Baner', '411045', $1::jsonb) as r`,
      [JSON.stringify([{ variant_id: variant.id, quantity: 2 }])])).r;
    expect(Number(r.subtotal)).toBe(70);
    expect(Number(r.delivery_fee)).toBe(50);
  });

  it('hides products not sold online from visitors', async () => {
    await as('postgres');
    await db.query(`update public.products set sold_online = false where id = 'veg-kobi'`);
    await as('anon');
    expect((await db.query(`select id from public.products where id = 'veg-kobi'`)).rows.length).toBe(0);
  });
});

describe('bill QR links', () => {
  it('starts with the Instagram and Google review links', async () => {
    await as('authenticated', ADMIN);
    const row = await one<{ review_url: string | null; instagram_url: string }>('select review_url, instagram_url from public.shop_settings');
    expect(row).toEqual({ review_url: 'https://g.page/r/CeZtH1-u4SjUEBM/review', instagram_url: 'https://www.instagram.com/prakriti__greens/' });
  });

  it('lets admins set a review link but refuses non-https links', async () => {
    await db.query(`update public.shop_settings set review_url = 'https://g.page/r/example/review'`);
    expect((await one<{ review_url: string }>('select review_url from public.shop_settings')).review_url).toBe('https://g.page/r/example/review');
    expect(await failure(`update public.shop_settings set review_url = 'javascript:alert(1)'`)).not.toBeNull();
    expect(await failure(`update public.shop_settings set instagram_url = 'http://insecure.example'`)).not.toBeNull();
  });

  it('does not let customers change the links', async () => {
    await as('authenticated', CUSTOMER);
    await db.query(`update public.shop_settings set review_url = 'https://evil.example/x'`);
    await as('authenticated', ADMIN);
    expect((await one<{ review_url: string }>('select review_url from public.shop_settings')).review_url).toBe('https://g.page/r/example/review');
  });
});

describe('FSSAI number', () => {
  it('starts with the registration number and accepts only 14 digits', async () => {
    await as('authenticated', ADMIN);
    expect((await one<{ fssai_no: string }>('select fssai_no from public.shop_settings')).fssai_no).toBe('21526084013509');
    expect(await failure(`update public.shop_settings set fssai_no = '12345'`)).not.toBeNull();
    await as('authenticated', CUSTOMER);
    await db.query(`update public.shop_settings set fssai_no = '11111111111111'`);
    await as('authenticated', ADMIN);
    expect((await one<{ fssai_no: string }>('select fssai_no from public.shop_settings')).fssai_no).toBe('21526084013509');
  });
});

describe('rewards list', () => {
  it('lists bill discounts with the customer, value and who gave them', async () => {
    await as('authenticated', ADMIN);
    await createBill({
      client_id: newClientId(), counter_code: 'K1', customer: { name: 'Meena Joshi', phone: '9822000001' },
      items: [{ product_id: 'veg-tomato', rate_paise: 4000, weight_grams: 1000 }],
      discount: { type: 'percent', value: 1000 },
      payments: [{ mode: 'upi', amount_paise: 3600 }],
    });
    const today = (await one<{ d: string }>(`select (now() at time zone 'Asia/Kolkata')::date::text d`)).d;
    const rows = (await one<{ r: { customer_name: string; customer_phone: string; value_type: string; discount_value: number; value_paise: number; given_by: string; ref: string }[] }>(
      'select public.rewards_list($1::date, $1::date) as r', [today])).r;
    const meena = rows.find((x) => x.customer_phone === '9822000001');
    expect(meena).toMatchObject({ customer_name: 'Meena Joshi', value_type: 'percent', discount_value: 1000, value_paise: 400, given_by: 'Admin' });
    expect(meena?.ref).toMatch(/^S-\d+$/);
    expect(rows.every((x) => x.value_paise > 0)).toBe(true);
  });

  it('keeps the rewards list away from visitors and customers', async () => {
    await as('anon');
    expect(await failure(`select public.rewards_list(current_date, current_date)`)).not.toBeNull();
    await as('authenticated', CUSTOMER);
    expect(await failure(`select public.rewards_list(current_date, current_date)`)).toMatch(/NOT_ADMIN/);
  });
});
