-- Shop counter billing, and one rate per product for both the shop and the online store.
-- Run after schema.sql, seed.sql and 02_customer_accounts.sql:
-- SQL Editor > New query > paste this file > Run. Run it once.
--
-- Main rules
-- • Weight is never stored on a product. A product has a selling unit and a rate.
-- • Weights are whole grams, money is whole paise.
-- • Line amount = round(grams × rate per kg ÷ 1000); totals are recalculated here.
-- • Online pack prices are calculated from the rate (500 g at ₹70/kg = ₹35), rounded to whole rupees.
-- • Bills are never deleted, only cancelled with a reason.
--
-- At the end this shows a list of online pack prices that changed because of the move to
-- one rate per product. Check them, and adjust rates in the admin page if needed.

-- ── Money helpers (same rules as lib/billing/money.ts) ──────────

create function public.weight_amount_paise(p_grams bigint, p_rate_paise bigint) returns bigint
language sql immutable as $$ select (p_grams * p_rate_paise + 500) / 1000 $$;

create function public.round_to_rupee(p_paise bigint) returns bigint
language sql immutable as $$ select ((p_paise + 50) / 100) * 100 $$;

-- Pack size is in thousandths of the unit: 500 g of a kg product = 500, half a dozen = 500.
create function public.pack_price_paise(p_pack_milli int, p_rate_paise int) returns int
language sql immutable as $$ select public.round_to_rupee(public.weight_amount_paise(p_pack_milli, p_rate_paise))::int $$;

-- ── Products: one unit and one rate ─────────────────────────────

alter table public.products
  add column unit text not null default 'kg'
    check (unit in ('kg', 'piece', 'dozen', 'bunch', 'box', 'tray', 'pack')),
  add column rate_paise int check (rate_paise > 0 and rate_paise < 10000000), -- per kg, or per piece/bunch/...
  add column sold_in_shop boolean not null default true,
  add column sold_online boolean not null default true;

update public.products set unit = case
  when id in ('veg-dudhi', 'veg-kobi', 'veg-flower', 'fr-naral') then 'piece'
  when id in ('veg-kothambir') then 'bunch'
  when id in ('fr-kesar', 'fr-hapus', 'fr-banana') then 'dozen'
  when id in ('mg-beetroot', 'mg1', 'mg3') then 'tray'
  else 'kg' end;

-- Online sizes: how much of the unit each pack holds.
alter table public.product_variants
  add column pack_milli int check (pack_milli > 0 and pack_milli <= 1000000);

-- Weighed products: read the weight from the size name ("500g", "1kg Crate", "2 Punnets (400g)").
update public.product_variants v
set pack_milli = coalesce(
  round(substring(v.label from '(?i)(\d+(?:\.\d+)?)\s*kg') ::numeric * 1000)::int,
  substring(v.label from '(?i)(\d+)\s*g\M')::int)
from public.products p
where p.id = v.product_id and p.unit = 'kg';

-- Counted products: sizes named in the original catalogue.
update public.product_variants v
set pack_milli = m.milli
from (values
  ('veg-dudhi', '1 pc (~700g)', 1000), ('veg-dudhi', '2 pcs', 2000),
  ('veg-kobi', '1 Whole Head', 1000), ('veg-kobi', '2 Heads', 2000),
  ('veg-flower', '1 Whole Head', 1000), ('veg-flower', '2 Heads', 2000),
  ('fr-naral', '1 Coconut', 1000), ('fr-naral', '2 Coconuts', 2000), ('fr-naral', 'Pack of 4', 4000),
  ('veg-kothambir', '1 Bunch', 1000), ('veg-kothambir', '2 Bunches', 2000),
  ('fr-kesar', '6 pcs', 500), ('fr-kesar', '1 Dozen', 1000), ('fr-kesar', '2 Dozens', 2000),
  ('fr-hapus', '6 pcs', 500), ('fr-hapus', '1 Dozen', 1000), ('fr-hapus', '2 Dozens', 2000),
  ('fr-banana', '6 pcs', 500), ('fr-banana', '1 Dozen', 1000), ('fr-banana', '2 Dozens', 2000),
  ('mg-beetroot', '1 Living Tray', 1000), ('mg-beetroot', '2 Trays', 2000),
  ('mg1', '1 Living Tray', 1000), ('mg1', '2 Trays', 2000),
  ('mg3', '1 Living Tray', 1000), ('mg3', '2 Trays', 2000)
) as m (product_id, label, milli)
where v.product_id = m.product_id and v.label = m.label;

-- Each product's rate comes from its first size on sale: 500 g at ₹35 → ₹70/kg.
update public.products p
set rate_paise = d.rate
from (
  select distinct on (v.product_id) v.product_id, round(v.price * 100 * 1000 / v.pack_milli)::int as rate
  from public.product_variants v
  where v.is_available and v.price is not null and v.pack_milli is not null
  order by v.product_id, v.sort_order
) d
where d.product_id = p.id;

-- Record which on-sale prices change, so the result can be checked.
create temporary table price_change_report on commit drop as
select p.name as product, v.label as size, v.price as old_price,
  case when v.pack_milli is null or p.rate_paise is null then null
       else public.pack_price_paise(v.pack_milli, p.rate_paise) / 100.0 end as new_price,
  case when v.pack_milli is null then 'Hidden: size not understood, set it in Products'
       when p.rate_paise is null then 'Hidden: no rate yet, set it in Today''s rates'
       else 'Price now follows the rate' end as note
from public.product_variants v
join public.products p on p.id = v.product_id
where v.is_available
  and (v.pack_milli is null or p.rate_paise is null
       or public.pack_price_paise(v.pack_milli, p.rate_paise) <> round(v.price * 100));

update public.product_variants v set is_available = false
from public.products p
where p.id = v.product_id and v.is_available and (v.pack_milli is null or p.rate_paise is null);

alter table public.product_variants drop column price; -- prices now come from the product rate
alter table public.product_variants
  add constraint product_variants_on_sale_needs_size check (not is_available or pack_milli is not null);

-- Customers only see products sold online.
drop policy "Anyone can view products" on public.products;
create policy "Anyone can view products sold online" on public.products
  for select using (sold_online);

-- ── Rate history ────────────────────────────────────────────────

create table public.price_history (
  id             bigint generated always as identity primary key,
  product_id     text not null references public.products (id) on delete cascade,
  old_unit       text,
  new_unit       text,
  old_rate_paise int,
  new_rate_paise int,
  changed_at     timestamptz not null default now(),
  changed_by     uuid default auth.uid()
);
create index price_history_product_idx on public.price_history (product_id, changed_at desc);

create function public.log_price_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rate_paise is distinct from old.rate_paise or new.unit is distinct from old.unit then
    insert into public.price_history (product_id, old_unit, new_unit, old_rate_paise, new_rate_paise)
    values (new.id, old.unit, new.unit, old.rate_paise, new.rate_paise);
  end if;
  return new;
end;
$$;
create trigger products_price_history after update on public.products
  for each row execute function public.log_price_change();

-- ── Shop settings (one row) ─────────────────────────────────────

create table public.shop_settings (
  id             int primary key default 1 check (id = 1),
  shop_name      text not null default 'Prakriti Greens',
  address        text not null default 'Shop No. A2-8, Nancy Hill View Phase 1, Pan Card Road, Baner, Pune',
  phone          text not null default '+91 9518554338',
  gstin          text,            -- printed on bills only when set
  receipt_footer text not null default 'Thank you! Visit again.',
  updated_at     timestamptz not null default now()
);
insert into public.shop_settings (id) values (1);

-- ── Counter customers (name optional, found by mobile) ──────────

create table public.shop_customers (
  id         uuid primary key default gen_random_uuid(),
  phone      text not null unique check (phone ~ '^[6-9][0-9]{9}$'),
  name       text check (char_length(name) <= 80),
  created_at timestamptz not null default now()
);

-- ── Bills ───────────────────────────────────────────────────────

-- One locked row hands out bill numbers: sequential, no gaps, safe with two counters.
create table public.bill_counters (
  name        text primary key,
  last_number int not null
);
insert into public.bill_counters values ('shop', 1000); -- first bill is S-1001

create table public.bills (
  id                   bigint generated always as identity primary key,
  client_id            uuid not null unique,       -- made by the browser; a retry can't duplicate
  bill_number          int not null unique,        -- shown as S-1001
  offline_number       text,                       -- e.g. T-K1-0005 when billed offline
  counter_code         text not null check (counter_code ~ '^[A-Z0-9]{1,6}$'),
  shop_customer_id     uuid references public.shop_customers (id) on delete set null,
  customer_name        text,
  customer_phone       text,
  subtotal_paise       int not null check (subtotal_paise >= 0),
  discount_type        text not null default 'none' check (discount_type in ('none', 'amount', 'percent')),
  discount_value       int not null default 0,     -- paise, or basis points for percent (250 = 2.5 %)
  discount_paise       int not null default 0 check (discount_paise >= 0),
  round_off_paise      int not null,
  total_paise          int not null check (total_paise >= 0),
  cash_received_paise  int,
  change_paise         int,
  status               text not null default 'paid' check (status in ('paid', 'cancelled')),
  cancel_reason        text,
  cancelled_at         timestamptz,
  cancelled_by         uuid,
  billed_at            timestamptz not null,       -- when the bill was made at the counter
  created_at           timestamptz not null default now(), -- when it reached the database
  created_by           uuid default auth.uid()
);
create index bills_billed_at_idx on public.bills (billed_at desc);
create index bills_customer_phone_idx on public.bills (customer_phone);

create table public.bill_items (
  id            bigint generated always as identity primary key,
  bill_id       bigint not null references public.bills (id) on delete restrict,
  line_no       int not null,
  product_id    text references public.products (id) on delete set null,
  product_name  text not null,  -- copied, so later changes never alter old bills
  unit          text not null,
  rate_paise    int not null check (rate_paise > 0),
  weight_grams  int,
  quantity      int,
  amount_paise  int not null check (amount_paise >= 0),
  unique (bill_id, line_no),
  check (
    (unit = 'kg' and weight_grams between 1 and 1000000 and quantity is null)
    or (unit <> 'kg' and quantity between 1 and 10000 and weight_grams is null)
  )
);
create index bill_items_bill_idx on public.bill_items (bill_id);

create table public.payments (
  id           bigint generated always as identity primary key,
  bill_id      bigint not null references public.bills (id) on delete restrict,
  mode         text not null check (mode in ('cash', 'upi')),
  amount_paise int not null check (amount_paise > 0)
);
create index payments_bill_idx on public.payments (bill_id);

-- ── Access rules: only admins can see or touch shop data ────────

alter table public.price_history  enable row level security;
alter table public.shop_settings  enable row level security;
alter table public.shop_customers enable row level security;
alter table public.bill_counters  enable row level security;
alter table public.bills          enable row level security;
alter table public.bill_items     enable row level security;
alter table public.payments       enable row level security;

create policy "Admins view rate history" on public.price_history for select to authenticated using (public.is_admin());
create policy "Admins view settings" on public.shop_settings for select to authenticated using (public.is_admin());
create policy "Admins change settings" on public.shop_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins view shop customers" on public.shop_customers for select to authenticated using (public.is_admin());
create policy "Admins view bills" on public.bills for select to authenticated using (public.is_admin());
create policy "Admins view bill items" on public.bill_items for select to authenticated using (public.is_admin());
create policy "Admins view payments" on public.payments for select to authenticated using (public.is_admin());
-- No insert, update or delete rules: bills are written only by create_bill() and cancel_bill().

revoke all on public.price_history, public.shop_settings, public.shop_customers, public.bill_counters,
  public.bills, public.bill_items, public.payments from anon, authenticated;
grant select on public.price_history, public.shop_settings, public.shop_customers,
  public.bills, public.bill_items, public.payments to authenticated;
grant update (shop_name, address, phone, gstin, receipt_footer, updated_at) on public.shop_settings to authenticated;

-- ── Save a bill (one transaction) ───────────────────────────────
-- p_bill = {
--   client_id, counter_code, offline_number?, billed_at?,
--   customer?: { name?, phone? },
--   items: [{ product_id, rate_paise, weight_grams? | quantity? }],
--   discount?: { type: 'none'|'amount'|'percent', value },
--   payments: [{ mode: 'cash'|'upi', amount_paise }],
--   cash_received_paise?
-- }
-- The rate on each line is the one shown at the counter when the item was billed
-- (it may be from the offline cache). Every amount and total is recalculated here.

create function public.bill_json(p_bill_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', b.id, 'client_id', b.client_id, 'bill_number', b.bill_number, 'display_number', 'S-' || b.bill_number,
    'offline_number', b.offline_number, 'counter_code', b.counter_code,
    'customer_name', b.customer_name, 'customer_phone', b.customer_phone,
    'subtotal_paise', b.subtotal_paise, 'discount_type', b.discount_type, 'discount_value', b.discount_value,
    'discount_paise', b.discount_paise, 'round_off_paise', b.round_off_paise, 'total_paise', b.total_paise,
    'cash_received_paise', b.cash_received_paise, 'change_paise', b.change_paise,
    'status', b.status, 'cancel_reason', b.cancel_reason, 'cancelled_at', b.cancelled_at,
    'billed_at', b.billed_at, 'created_at', b.created_at,
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'line_no', i.line_no, 'product_id', i.product_id, 'product_name', i.product_name, 'unit', i.unit,
        'rate_paise', i.rate_paise, 'weight_grams', i.weight_grams, 'quantity', i.quantity, 'amount_paise', i.amount_paise
      ) order by i.line_no), '[]'::jsonb) from public.bill_items i where i.bill_id = b.id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('mode', p.mode, 'amount_paise', p.amount_paise) order by p.id), '[]'::jsonb)
      from public.payments p where p.bill_id = b.id)
  )
  from public.bills b where b.id = p_bill_id;
$$;

create function public.create_bill(p_bill jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_client_id uuid;
  v_existing bigint;
  v_bill_id bigint;
  v_number int;
  v_counter text := upper(coalesce(p_bill ->> 'counter_code', 'K1'));
  v_billed_at timestamptz := coalesce((p_bill ->> 'billed_at')::timestamptz, now());
  v_name text := nullif(btrim(coalesce(p_bill #>> '{customer,name}', '')), '');
  v_phone text := nullif(btrim(coalesce(p_bill #>> '{customer,phone}', '')), '');
  v_customer uuid;
  v_item jsonb;
  v_line int := 0;
  v_product public.products%rowtype;
  v_rate int;
  v_grams int;
  v_qty int;
  v_amount bigint;
  v_subtotal bigint := 0;
  v_discount_type text := coalesce(p_bill #>> '{discount,type}', 'none');
  v_discount_value bigint := coalesce((p_bill #>> '{discount,value}')::bigint, 0);
  v_discount bigint := 0;
  v_before_round bigint;
  v_total bigint;
  v_paid bigint := 0;
  v_cash bigint := 0;
  v_cash_received bigint := (p_bill ->> 'cash_received_paise')::bigint;
  v_payment jsonb;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;

  v_client_id := (p_bill ->> 'client_id')::uuid;
  if v_client_id is null then raise exception 'MISSING_CLIENT_ID'; end if;

  -- Same bill sent again (retry after a network error): return the saved one.
  select id into v_existing from public.bills where client_id = v_client_id;
  if v_existing is not null then
    return public.bill_json(v_existing) || jsonb_build_object('duplicate', true);
  end if;

  if v_counter !~ '^[A-Z0-9]{1,6}$' then raise exception 'INVALID_COUNTER'; end if;
  if v_billed_at > now() + interval '10 minutes' then v_billed_at := now(); end if;
  if v_phone is not null and v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'INVALID_PHONE'; end if;
  if char_length(coalesce(v_name, '')) > 80 then raise exception 'INVALID_NAME'; end if;
  if jsonb_typeof(p_bill -> 'items') is distinct from 'array'
     or jsonb_array_length(p_bill -> 'items') not between 1 and 200 then
    raise exception 'INVALID_ITEMS';
  end if;

  -- Bill number: this locks the counter row until the transaction ends, so two
  -- counters saving at the same moment get consecutive numbers, never the same one.
  update public.bill_counters set last_number = last_number + 1 where name = 'shop'
  returning last_number into v_number;

  if v_phone is not null then
    insert into public.shop_customers (phone, name) values (v_phone, v_name)
    on conflict (phone) do update set name = coalesce(excluded.name, public.shop_customers.name)
    returning id into v_customer;
  end if;

  insert into public.bills (client_id, bill_number, offline_number, counter_code, shop_customer_id,
    customer_name, customer_phone, subtotal_paise, discount_type, discount_value, discount_paise,
    round_off_paise, total_paise, billed_at)
  values (v_client_id, v_number, nullif(p_bill ->> 'offline_number', ''), v_counter, v_customer,
    v_name, v_phone, 0, 'none', 0, 0, 0, 0, v_billed_at)
  returning id into v_bill_id;

  for v_item in select * from jsonb_array_elements(p_bill -> 'items') loop
    v_line := v_line + 1;
    select * into v_product from public.products where id = v_item ->> 'product_id';
    if not found then raise exception 'UNKNOWN_PRODUCT'; end if;
    v_rate := (v_item ->> 'rate_paise')::int;
    if v_rate is null or v_rate <= 0 or v_rate >= 10000000 then raise exception 'INVALID_RATE'; end if;

    if v_product.unit = 'kg' then
      v_grams := (v_item ->> 'weight_grams')::int;
      if v_grams is null or v_grams not between 1 and 1000000 then raise exception 'INVALID_WEIGHT'; end if;
      v_qty := null;
      v_amount := public.weight_amount_paise(v_grams, v_rate);
    else
      v_qty := (v_item ->> 'quantity')::int;
      if v_qty is null or v_qty not between 1 and 10000 then raise exception 'INVALID_QUANTITY'; end if;
      v_grams := null;
      v_amount := v_qty::bigint * v_rate;
    end if;

    insert into public.bill_items (bill_id, line_no, product_id, product_name, unit, rate_paise, weight_grams, quantity, amount_paise)
    values (v_bill_id, v_line, v_product.id, v_product.name, v_product.unit, v_rate, v_grams, v_qty, v_amount);
    v_subtotal := v_subtotal + v_amount;
  end loop;

  if v_discount_type = 'amount' then
    if v_discount_value < 0 then raise exception 'INVALID_DISCOUNT'; end if;
    v_discount := least(v_discount_value, v_subtotal);
  elsif v_discount_type = 'percent' then
    if v_discount_value not between 0 and 10000 then raise exception 'INVALID_DISCOUNT'; end if;
    v_discount := (v_subtotal * v_discount_value + 5000) / 10000;
  elsif v_discount_type <> 'none' then
    raise exception 'INVALID_DISCOUNT';
  else
    v_discount_value := 0;
  end if;

  v_before_round := v_subtotal - v_discount;
  v_total := public.round_to_rupee(v_before_round);

  if jsonb_typeof(p_bill -> 'payments') is distinct from 'array' then raise exception 'INVALID_PAYMENT'; end if;
  for v_payment in select * from jsonb_array_elements(p_bill -> 'payments') loop
    if v_payment ->> 'mode' not in ('cash', 'upi') or (v_payment ->> 'amount_paise')::bigint <= 0 then
      raise exception 'INVALID_PAYMENT';
    end if;
    insert into public.payments (bill_id, mode, amount_paise)
    values (v_bill_id, v_payment ->> 'mode', (v_payment ->> 'amount_paise')::int);
    v_paid := v_paid + (v_payment ->> 'amount_paise')::bigint;
    if v_payment ->> 'mode' = 'cash' then v_cash := v_cash + (v_payment ->> 'amount_paise')::bigint; end if;
  end loop;
  if v_paid <> v_total then raise exception 'PAYMENT_MISMATCH'; end if;
  if v_cash_received is not null and v_cash_received < v_cash then raise exception 'NOT_ENOUGH_CASH'; end if;

  update public.bills set
    subtotal_paise = v_subtotal, discount_type = v_discount_type, discount_value = v_discount_value,
    discount_paise = v_discount, round_off_paise = v_total - v_before_round, total_paise = v_total,
    cash_received_paise = case when v_cash > 0 then coalesce(v_cash_received, v_cash) end,
    change_paise = case when v_cash > 0 then coalesce(v_cash_received, v_cash) - v_cash end
  where id = v_bill_id;

  return public.bill_json(v_bill_id) || jsonb_build_object('duplicate', false);
end;
$$;

create function public.cancel_bill(p_bill_id bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'REASON_REQUIRED'; end if;
  update public.bills
  set status = 'cancelled', cancel_reason = btrim(p_reason), cancelled_at = now(), cancelled_by = auth.uid()
  where id = p_bill_id and status = 'paid';
  if not found then raise exception 'NOT_CANCELLABLE'; end if;
  return public.bill_json(p_bill_id);
end;
$$;

-- Name for a mobile number, from counter customers or online customers.
create function public.find_customer_by_phone(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  select name into v_name from public.shop_customers where phone = p_phone;
  if v_name is null then
    select name into v_name from public.customers where phone = p_phone order by updated_at desc limit 1;
  end if;
  return case when v_name is null then null else jsonb_build_object('name', v_name) end;
end;
$$;

-- Day report for the Asia/Kolkata calendar day. Cancelled bills are left out.
create function public.daily_report(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  with day_bills as (
    select * from public.bills
    where status = 'paid' and (billed_at at time zone 'Asia/Kolkata')::date = p_day
  )
  select jsonb_build_object(
    'day', p_day,
    'bill_count', (select count(*) from day_bills),
    'sales_paise', (select coalesce(sum(total_paise), 0) from day_bills),
    'discount_paise', (select coalesce(sum(discount_paise), 0) from day_bills),
    'cash_paise', (select coalesce(sum(p.amount_paise), 0) from public.payments p join day_bills b on b.id = p.bill_id where p.mode = 'cash'),
    'upi_paise', (select coalesce(sum(p.amount_paise), 0) from public.payments p join day_bills b on b.id = p.bill_id where p.mode = 'upi'),
    'cancelled_count', (select count(*) from public.bills where status = 'cancelled' and (billed_at at time zone 'Asia/Kolkata')::date = p_day),
    'products', (select coalesce(jsonb_agg(x order by x.amount_paise desc), '[]'::jsonb) from (
        select i.product_id, max(i.product_name) as product_name, i.unit,
          coalesce(sum(i.weight_grams), 0) as weight_grams, coalesce(sum(i.quantity), 0) as quantity,
          sum(i.amount_paise) as amount_paise, count(*) as lines
        from public.bill_items i join day_bills b on b.id = i.bill_id
        group by i.product_id, i.unit) x)
  ) into v;
  return v;
end;
$$;

revoke all on function public.create_bill(jsonb), public.cancel_bill(bigint, text), public.find_customer_by_phone(text),
  public.daily_report(date), public.bill_json(bigint) from public;
grant execute on function public.create_bill(jsonb), public.cancel_bill(bigint, text), public.find_customer_by_phone(text),
  public.daily_report(date) to authenticated;

-- ── Online orders: prices now come from the product rate ────────

create or replace function public.place_order(
  p_name text,
  p_phone text,
  p_address text,
  p_pincode text,
  p_items jsonb,
  p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_order_id bigint;
  v_requested int;
  v_found int;
  v_quantities_ok boolean;
  v_subtotal_paise bigint;
  v_subtotal numeric(10, 2);
  v_fee numeric(10, 2);
  v_customer uuid := auth.uid();
begin
  p_name := btrim(coalesce(p_name, ''));
  p_phone := btrim(coalesce(p_phone, ''));
  p_address := btrim(coalesce(p_address, ''));
  p_pincode := btrim(coalesce(p_pincode, ''));
  p_note := nullif(btrim(coalesce(p_note, '')), '');

  if char_length(p_name) not between 2 and 80 then raise exception 'INVALID_NAME'; end if;
  if p_phone !~ '^[6-9][0-9]{9}$' then raise exception 'INVALID_PHONE'; end if;
  if char_length(p_address) not between 10 and 500 then raise exception 'INVALID_ADDRESS'; end if;
  if p_pincode !~ '^[1-9][0-9]{5}$' then raise exception 'INVALID_PINCODE'; end if;
  if char_length(coalesce(p_note, '')) > 300 then raise exception 'INVALID_NOTE'; end if;
  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'INVALID_ITEMS';
  end if;

  with requested_items as (
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as quantity
    from jsonb_array_elements(p_items) as e
    group by 1
  )
  select count(*), count(v.id),
    coalesce(sum(public.pack_price_paise(v.pack_milli, v.rate_paise)::bigint * r.quantity), 0),
    bool_and(r.quantity between 1 and 50)
    into v_requested, v_found, v_subtotal_paise, v_quantities_ok
  from requested_items r
  left join (
    select pv.id, pv.pack_milli, p.rate_paise
    from public.product_variants pv
    join public.products p on p.id = pv.product_id
    where pv.is_available and pv.pack_milli is not null
      and p.is_available and p.sold_online and p.rate_paise is not null
  ) v on v.id = r.variant_id;

  if v_quantities_ok is not true then raise exception 'INVALID_QUANTITY'; end if;
  if v_found < v_requested then raise exception 'ITEM_UNAVAILABLE'; end if;

  v_subtotal := v_subtotal_paise / 100.0;
  v_fee := case when v_subtotal >= 499 then 0 else 50 end;

  insert into public.orders (customer_id, customer_name, phone, address, pincode, note, subtotal, delivery_fee, total)
  values (v_customer, p_name, p_phone, p_address, p_pincode, p_note, v_subtotal, v_fee, v_subtotal + v_fee)
  returning id into v_order_id;

  insert into public.order_items (order_id, variant_id, product_name, variant_label, unit_price, quantity, line_total)
  with requested_items as (
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as quantity
    from jsonb_array_elements(p_items) as e
    group by 1
  )
  select v_order_id, v.id, p.name, v.label,
    public.pack_price_paise(v.pack_milli, p.rate_paise) / 100.0,
    r.quantity,
    public.pack_price_paise(v.pack_milli, p.rate_paise) * r.quantity / 100.0
  from requested_items r
  join public.product_variants v on v.id = r.variant_id
  join public.products p on p.id = v.product_id
  order by p.sort_order, v.sort_order;

  if v_customer is not null then
    insert into public.customers (id, name, phone, address, pincode)
    values (v_customer, p_name, p_phone, p_address, p_pincode)
    on conflict (id) do update
      set name = excluded.name, phone = excluded.phone, address = excluded.address,
          pincode = excluded.pincode, updated_at = now();
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'subtotal', v_subtotal,
    'delivery_fee', v_fee,
    'total', v_subtotal + v_fee
  );
end;
$$;

-- ── Check these online price changes (shown as this query's result) ──
select * from price_change_report order by product, size;
