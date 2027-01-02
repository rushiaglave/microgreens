-- Finance: money in and out, profit, and unit economics.
-- Run after 04_receipt_links.sql: SQL Editor > New query > paste this file > Run. Run it once.
--
-- • Shop bills and delivered online orders count as sales automatically.
-- • The owner adds everything else by hand: other sales, stock bought, expenses,
--   wastage, investments and money put into the business.
-- • Entries are never deleted. A wrong entry is cancelled with a reason, and every
--   edit is kept in finance_entry_changes.
-- • Only admins with the role 'owner' can see or change any of this.

-- ── Owner role ──────────────────────────────────────────────────
-- Everyone who is an admin today becomes an owner. Admins added later are 'staff'
-- (billing, rates and orders only) unless you add them with role 'owner'.

alter table public.admins
  add column role text not null default 'staff' check (role in ('owner', 'staff'));
update public.admins set role = 'owner';

create function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and role = 'owner');
$$;

-- ── When an online order was delivered ──────────────────────────
-- A delivered order is a sale on the day it was delivered.

alter table public.orders add column delivered_at timestamptz;
update public.orders set delivered_at = created_at where status = 'delivered';
create index orders_delivered_at_idx on public.orders (delivered_at) where delivered_at is not null;

create function public.track_delivery() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then
    new.delivered_at := now();
  elsif new.status <> 'delivered' then
    new.delivered_at := null;
  else
    new.delivered_at := old.delivered_at; -- can't be changed by hand
  end if;
  return new;
end;
$$;

create trigger orders_track_delivery before update on public.orders
  for each row execute function public.track_delivery();

-- ── Categories ──────────────────────────────────────────────────
-- kind:   sale       other sales (not from the billing page or the website)
--         purchase   stock bought to sell, and microgreens growing supplies
--         expense    running costs
--         wastage    stock thrown away (already paid for under purchase; shown, not subtracted again)
--         investment one-time spending on things that last (scale, fridge, shop setup)
--         capital    money put into the business by the owner, a partner or a loan
-- segment: 'microgreens' marks entries that belong to the microgreens business.
-- is_fixed: costs that stay the same whatever you sell (used for the break-even sales figure).

create table public.finance_categories (
  id         text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  kind       text not null check (kind in ('sale', 'purchase', 'expense', 'wastage', 'investment', 'capital')),
  name       text not null check (char_length(name) between 2 and 60),
  segment    text not null default 'general' check (segment in ('general', 'microgreens')),
  is_fixed   boolean not null default false,
  is_active  boolean not null default true,
  sort_order int not null default 100,
  unique (kind, name)
);

insert into public.finance_categories (id, kind, name, segment, is_fixed, sort_order) values
  ('sale-phone',       'sale',       'Phone / WhatsApp order',        'general',     false, 1),
  ('sale-restaurant',  'sale',       'Restaurant / hotel',            'general',     false, 2),
  ('sale-bulk',        'sale',       'Bulk / wholesale',              'general',     false, 3),
  ('sale-event',       'sale',       'Event / stall',                 'general',     false, 4),
  ('sale-microgreens', 'sale',       'Microgreens sale',              'microgreens', false, 5),
  ('sale-other',       'sale',       'Other sale',                    'general',     false, 9),
  ('stock-mandi',      'purchase',   'Mandi / market',                'general',     false, 1),
  ('stock-farmer',     'purchase',   'Farmer',                        'general',     false, 2),
  ('stock-wholesaler', 'purchase',   'Wholesaler',                    'general',     false, 3),
  ('mg-seeds',         'purchase',   'Microgreens seeds',             'microgreens', false, 4),
  ('mg-media',         'purchase',   'Soil / cocopeat',               'microgreens', false, 5),
  ('mg-supplies',      'purchase',   'Trays & growing supplies',      'microgreens', false, 6),
  ('stock-other',      'purchase',   'Other stock',                   'general',     false, 9),
  ('rent',             'expense',    'Rent',                          'general',     true,  1),
  ('salaries',         'expense',    'Salaries & wages',              'general',     true,  2),
  ('electricity',      'expense',    'Electricity & water',           'general',     false, 3),
  ('packaging',        'expense',    'Packaging & bags',              'general',     false, 4),
  ('delivery',         'expense',    'Delivery & fuel',               'general',     false, 5),
  ('marketing',        'expense',    'Marketing & ads',               'general',     false, 6),
  ('repairs',          'expense',    'Repairs & maintenance',         'general',     false, 7),
  ('phone-internet',   'expense',    'Phone, internet & software',    'general',     true,  8),
  ('fees',             'expense',    'Bank & payment fees',           'general',     false, 9),
  ('expense-other',    'expense',    'Other expense',                 'general',     false, 19),
  ('waste-spoiled',    'wastage',    'Spoiled / rotten',              'general',     false, 1),
  ('waste-damaged',    'wastage',    'Damaged',                       'general',     false, 2),
  ('waste-unsold',     'wastage',    'Unsold / expired',              'general',     false, 3),
  ('inv-equipment',    'investment', 'Equipment (scale, fridge, printer)', 'general', false, 1),
  ('inv-shop',         'investment', 'Shop setup & interiors',        'general',     false, 2),
  ('inv-deposit',      'investment', 'Security deposit',              'general',     false, 3),
  ('inv-website',      'investment', 'Website & software setup',      'general',     false, 4),
  ('inv-microgreens',  'investment', 'Microgreens setup (racks, lights)', 'microgreens', false, 5),
  ('inv-other',        'investment', 'Other investment',              'general',     false, 9),
  ('cap-owner',        'capital',    'Owner''s money',                'general',     false, 1),
  ('cap-partner',      'capital',    'Partner''s money',              'general',     false, 2),
  ('cap-loan',         'capital',    'Loan taken',                    'general',     false, 3);

-- ── Fixed costs that repeat every month (rent) ──────────────────

create table public.finance_recurring (
  id             bigint generated always as identity primary key,
  category_id    text not null references public.finance_categories (id),
  amount_paise   bigint not null check (amount_paise > 0 and amount_paise <= 10000000000),
  day_of_month   int not null check (day_of_month between 1 and 28),
  payment_mode   text check (payment_mode in ('cash', 'upi', 'bank', 'card', 'other')),
  party          text check (char_length(party) <= 120),
  note           text check (char_length(note) <= 500),
  starts_on      date not null,
  ends_on        date,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  created_by     uuid default auth.uid()
);

-- ── Entries ─────────────────────────────────────────────────────

create table public.finance_entries (
  id              bigint generated always as identity primary key,
  client_id       uuid not null unique,          -- made by the browser; a retry can't duplicate
  kind            text not null check (kind in ('sale', 'purchase', 'expense', 'wastage', 'investment', 'capital')),
  category_id     text not null references public.finance_categories (id),
  entry_date      date not null,                 -- Asia/Kolkata calendar day
  amount_paise    bigint not null check (amount_paise > 0 and amount_paise <= 10000000000), -- up to ₹10 crore
  segment         text not null default 'general' check (segment in ('general', 'microgreens')),
  payment_mode    text check (payment_mode in ('cash', 'upi', 'bank', 'card', 'other')),
  is_paid         boolean not null default true, -- false: customer owes us, or we owe the supplier
  party           text check (char_length(party) <= 120),  -- customer, supplier or person
  note            text check (char_length(note) <= 500),
  recurring_id    bigint references public.finance_recurring (id),
  recurring_month date,
  status          text not null default 'active' check (status in ('active', 'cancelled')),
  cancel_reason   text,
  cancelled_at    timestamptz,
  cancelled_by    uuid,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  updated_at      timestamptz,
  updated_by      uuid,
  unique (recurring_id, recurring_month),
  check (status = 'active' or char_length(cancel_reason) >= 3)
);
create index finance_entries_date_idx on public.finance_entries (entry_date);

-- Every edit and cancel keeps the old values.
create table public.finance_entry_changes (
  id         bigint generated always as identity primary key,
  entry_id   bigint not null references public.finance_entries (id) on delete restrict,
  changed_at timestamptz not null default now(),
  changed_by uuid,
  old_row    jsonb not null,
  new_row    jsonb not null
);
create index finance_entry_changes_entry_idx on public.finance_entry_changes (entry_id);

create function public.log_finance_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.finance_entry_changes (entry_id, changed_by, old_row, new_row)
  values (old.id, auth.uid(), to_jsonb(old), to_jsonb(new));
  return new;
end;
$$;

create trigger finance_entries_log_change after update on public.finance_entries
  for each row execute function public.log_finance_change();

-- ── Access rules: owner only, read only; writes go through the functions below ──

alter table public.finance_categories    enable row level security;
alter table public.finance_recurring     enable row level security;
alter table public.finance_entries       enable row level security;
alter table public.finance_entry_changes enable row level security;

create policy "Owner views finance categories" on public.finance_categories for select to authenticated using (public.is_owner());
create policy "Owner views fixed costs" on public.finance_recurring for select to authenticated using (public.is_owner());
create policy "Owner views finance entries" on public.finance_entries for select to authenticated using (public.is_owner());
create policy "Owner views finance edits" on public.finance_entry_changes for select to authenticated using (public.is_owner());

revoke all on public.finance_categories, public.finance_recurring, public.finance_entries, public.finance_entry_changes
  from anon, authenticated;
grant select on public.finance_categories, public.finance_recurring, public.finance_entries, public.finance_entry_changes
  to authenticated;

-- ── Helpers ─────────────────────────────────────────────────────

create function public.kolkata_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create function public.finance_text(p jsonb, p_key text, p_max int) returns text
language plpgsql immutable as $$
declare v text := nullif(btrim(coalesce(p ->> p_key, '')), '');
begin
  if char_length(v) > p_max then raise exception 'TEXT_TOO_LONG'; end if;
  return v;
end;
$$;

-- ── Add or edit an entry ────────────────────────────────────────
-- p = { id? (to edit) | client_id (new), kind, category_id, entry_date, amount_paise,
--       segment?, payment_mode?, is_paid?, party?, note? }

create function public.save_finance_entry(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := (p ->> 'id')::bigint;
  v_kind text := p ->> 'kind';
  v_category public.finance_categories%rowtype;
  v_date date := (p ->> 'entry_date')::date;
  v_amount bigint := (p ->> 'amount_paise')::bigint;
  v_segment text := p ->> 'segment';
  v_mode text := nullif(p ->> 'payment_mode', '');
  v_paid boolean := coalesce((p ->> 'is_paid')::boolean, true);
  v_party text := public.finance_text(p, 'party', 120);
  v_note text := public.finance_text(p, 'note', 500);
  v_row public.finance_entries%rowtype;
begin
  if not public.is_owner() then raise exception 'NOT_OWNER'; end if;

  select * into v_category from public.finance_categories where id = p ->> 'category_id';
  if not found or v_category.kind is distinct from v_kind then raise exception 'BAD_CATEGORY'; end if;
  v_segment := coalesce(v_segment, v_category.segment);
  if v_date is null or v_date < date '2020-01-01' or v_date > public.kolkata_today() + 1 then raise exception 'BAD_DATE'; end if;
  if v_amount is null or v_amount <= 0 or v_amount > 10000000000 then raise exception 'BAD_AMOUNT'; end if;
  if v_segment not in ('general', 'microgreens') then raise exception 'BAD_SEGMENT'; end if;
  if v_mode is not null and v_mode not in ('cash', 'upi', 'bank', 'card', 'other') then raise exception 'BAD_PAYMENT_MODE'; end if;
  if v_kind = 'wastage' then v_mode := null; v_paid := true; end if; -- nothing is paid for wastage

  if v_id is not null then
    select * into v_row from public.finance_entries where id = v_id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    if v_row.status <> 'active' then raise exception 'ENTRY_CANCELLED'; end if;
    if not v_category.is_active and v_category.id <> v_row.category_id then raise exception 'BAD_CATEGORY'; end if;
    update public.finance_entries set
      kind = v_kind, category_id = v_category.id, entry_date = v_date, amount_paise = v_amount,
      segment = v_segment, payment_mode = v_mode, is_paid = v_paid, party = v_party, note = v_note,
      updated_at = now(), updated_by = auth.uid()
    where id = v_id
    returning * into v_row;
    return to_jsonb(v_row) || jsonb_build_object('duplicate', false);
  end if;

  if (p ->> 'client_id') is null then raise exception 'CLIENT_ID_REQUIRED'; end if;
  select * into v_row from public.finance_entries where client_id = (p ->> 'client_id')::uuid;
  if found then return to_jsonb(v_row) || jsonb_build_object('duplicate', true); end if;
  if not v_category.is_active then raise exception 'BAD_CATEGORY'; end if;

  insert into public.finance_entries
    (client_id, kind, category_id, entry_date, amount_paise, segment, payment_mode, is_paid, party, note)
  values ((p ->> 'client_id')::uuid, v_kind, v_category.id, v_date, v_amount, v_segment, v_mode, v_paid, v_party, v_note)
  returning * into v_row;
  return to_jsonb(v_row) || jsonb_build_object('duplicate', false);
end;
$$;

create function public.cancel_finance_entry(p_id bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row public.finance_entries%rowtype;
begin
  if not public.is_owner() then raise exception 'NOT_OWNER'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'REASON_REQUIRED'; end if;
  if char_length(btrim(p_reason)) > 300 then raise exception 'TEXT_TOO_LONG'; end if;
  update public.finance_entries
  set status = 'cancelled', cancel_reason = btrim(p_reason), cancelled_at = now(), cancelled_by = auth.uid()
  where id = p_id and status = 'active'
  returning * into v_row;
  if not found then raise exception 'NOT_CANCELLABLE'; end if;
  return to_jsonb(v_row);
end;
$$;

-- ── Own categories ──────────────────────────────────────────────

create function public.add_finance_category(p_kind text, p_name text, p_segment text, p_is_fixed boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row public.finance_categories%rowtype;
begin
  if not public.is_owner() then raise exception 'NOT_OWNER'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) not between 2 and 60 then raise exception 'BAD_NAME'; end if;
  if exists (select 1 from public.finance_categories where kind = p_kind and lower(name) = lower(p_name)) then
    raise exception 'CATEGORY_EXISTS';
  end if;
  insert into public.finance_categories (id, kind, name, segment, is_fixed)
  values ('c-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10), p_kind, p_name,
          coalesce(p_segment, 'general'), coalesce(p_is_fixed, false) and p_kind = 'expense')
  returning * into v_row;
  return to_jsonb(v_row);
end;
$$;

create function public.set_finance_category_active(p_id text, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'NOT_OWNER'; end if;
  update public.finance_categories set is_active = p_active where id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
end;
$$;

-- ── Monthly fixed costs ─────────────────────────────────────────
-- p = { category_id, amount_paise, day_of_month, payment_mode?, party?, note?, starts_on }
-- The amount can be changed later; only months not yet added use the new amount.

create function public.save_recurring_cost(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := (p ->> 'id')::bigint;
  v_amount bigint := (p ->> 'amount_paise')::bigint;
  v_day int := (p ->> 'day_of_month')::int;
  v_start date := (p ->> 'starts_on')::date;
  v_mode text := nullif(p ->> 'payment_mode', '');
  v_row public.finance_recurring%rowtype;
begin
  if not public.is_owner() then raise exception 'NOT_OWNER'; end if;
  if not exists (select 1 from public.finance_categories where id = p ->> 'category_id' and kind = 'expense') then
    raise exception 'BAD_CATEGORY';
  end if;
  if v_amount is null or v_amount <= 0 or v_amount > 10000000000 then raise exception 'BAD_AMOUNT'; end if;
  if v_day is null or v_day not between 1 and 28 then raise exception 'BAD_DAY'; end if;
  if v_mode is not null and v_mode not in ('cash', 'upi', 'bank', 'card', 'other') then raise exception 'BAD_PAYMENT_MODE'; end if;

  if v_id is not null then
    update public.finance_recurring set
      category_id = p ->> 'category_id', amount_paise = v_amount, day_of_month = v_day, payment_mode = v_mode,
      party = public.finance_text(p, 'party', 120), note = public.finance_text(p, 'note', 500)
    where id = v_id and is_active
    returning * into v_row;
    if not found then raise exception 'NOT_FOUND'; end if;
    return to_jsonb(v_row);
  end if;

  if v_start is null or v_start < date '2020-01-01' or v_start > public.kolkata_today() + 366 then raise exception 'BAD_DATE'; end if;
  insert into public.finance_recurring (category_id, amount_paise, day_of_month, payment_mode, party, note, starts_on)
  values (p ->> 'category_id', v_amount, v_day, v_mode,
          public.finance_text(p, 'party', 120), public.finance_text(p, 'note', 500), v_start)
  returning * into v_row;
  return to_jsonb(v_row);
end;
$$;

-- Stopping is final (start a new one if the cost comes back), so paused months are never added later.
create function public.stop_recurring_cost(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'NOT_OWNER'; end if;
  update public.finance_recurring set is_active = false, ends_on = public.kolkata_today()
  where id = p_id and is_active;
  if not found then raise exception 'NOT_FOUND'; end if;
end;
$$;

-- Adds this month's (and any missed month's) fixed costs once their day has come.
-- Safe to call any number of times. A cancelled month is not added again.
create function public.post_recurring_costs() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_today date := public.kolkata_today();
  v_count int;
begin
  if not public.is_owner() then raise exception 'NOT_OWNER'; end if;
  insert into public.finance_entries
    (client_id, kind, category_id, entry_date, amount_paise, payment_mode, is_paid, party, note,
     recurring_id, recurring_month, segment, created_by)
  select gen_random_uuid(), 'expense', r.category_id, m.due, r.amount_paise,
         r.payment_mode, true, r.party, coalesce(r.note, 'Monthly fixed cost'), r.id, m.month,
         c.segment, r.created_by
  from public.finance_recurring r
  join public.finance_categories c on c.id = r.category_id
  cross join lateral (
    select g::date as month, g::date + (r.day_of_month - 1) as due
    from generate_series(date_trunc('month', r.starts_on::timestamp), date_trunc('month', v_today::timestamp), interval '1 month') g
  ) m
  where m.due between r.starts_on and v_today
    and (r.ends_on is null or m.due <= r.ends_on)
  on conflict (recurring_id, recurring_month) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ── Report ──────────────────────────────────────────────────────
-- One row per sale or cost in a date range (Asia/Kolkata days).
--   shop bills:      paid bills on the day billed (cancelled bills are left out)
--   online orders:   delivered orders on the day delivered; product sales and delivery charges are separate rows
--   manual entries:  active entries on their date
-- mg_amount is the microgreens part of the amount.

create function public.finance_ledger(p_from date, p_to date)
returns table (day date, source text, kind text, category_id text, amount bigint, mg_amount bigint, is_paid boolean)
language sql stable set search_path = public as $$
  select (b.billed_at at time zone 'Asia/Kolkata')::date, 'shop', 'sale', null::text, b.total_paise::bigint,
         case when b.subtotal_paise = 0 then 0::bigint else
           (coalesce((select sum(i.amount_paise) from public.bill_items i
                      join public.products pr on pr.id = i.product_id
                      where i.bill_id = b.id and pr.category = 'microgreens'), 0)::numeric
            * b.total_paise / b.subtotal_paise)::bigint end,
         true
  from public.bills b
  where b.status = 'paid'
    and b.billed_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
    and b.billed_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
  union all
  select (o.delivered_at at time zone 'Asia/Kolkata')::date, 'online', 'sale', null, round(o.subtotal * 100)::bigint,
         coalesce((select round(sum(i.line_total) * 100)::bigint from public.order_items i
                   join public.product_variants v on v.id = i.variant_id
                   join public.products pr on pr.id = v.product_id
                   where i.order_id = o.id and pr.category = 'microgreens'), 0),
         o.payment_status = 'paid'
  from public.orders o
  where o.status = 'delivered'
    and o.delivered_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
    and o.delivered_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
  union all
  select (o.delivered_at at time zone 'Asia/Kolkata')::date, 'online', 'delivery_income', null,
         round(o.delivery_fee * 100)::bigint, 0, o.payment_status = 'paid'
  from public.orders o
  where o.status = 'delivered' and o.delivery_fee > 0
    and o.delivered_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
    and o.delivered_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
  union all
  select e.entry_date, 'manual', e.kind, e.category_id, e.amount_paise,
         case when e.segment = 'microgreens' then e.amount_paise else 0 end, e.is_paid
  from public.finance_entries e
  where e.status = 'active' and e.entry_date between p_from and p_to;
$$;

-- Totals for a date range. All amounts in paise.
create function public.finance_totals(p_from date, p_to date) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'days', p_to - p_from + 1,
    'shop_sales',      coalesce(sum(l.amount) filter (where l.source = 'shop'), 0),
    'online_sales',    coalesce(sum(l.amount) filter (where l.source = 'online' and l.kind = 'sale'), 0),
    'manual_sales',    coalesce(sum(l.amount) filter (where l.source = 'manual' and l.kind = 'sale'), 0),
    'delivery_income', coalesce(sum(l.amount) filter (where l.kind = 'delivery_income'), 0),
    'mg_sales',        coalesce(sum(l.mg_amount) filter (where l.kind = 'sale'), 0),
    'stock_cost',      coalesce(sum(l.amount) filter (where l.kind = 'purchase'), 0),
    'mg_stock_cost',   coalesce(sum(l.mg_amount) filter (where l.kind = 'purchase'), 0),
    'expenses',        coalesce(sum(l.amount) filter (where l.kind = 'expense'), 0),
    'mg_expenses',     coalesce(sum(l.mg_amount) filter (where l.kind = 'expense'), 0),
    'fixed_expenses',  coalesce(sum(l.amount) filter (where l.kind = 'expense' and c.is_fixed), 0),
    'delivery_cost',   coalesce(sum(l.amount) filter (where l.kind = 'expense' and l.category_id = 'delivery'), 0),
    'packaging_cost',  coalesce(sum(l.amount) filter (where l.kind = 'expense' and l.category_id = 'packaging'), 0),
    'wastage',         coalesce(sum(l.amount) filter (where l.kind = 'wastage'), 0),
    'mg_wastage',      coalesce(sum(l.mg_amount) filter (where l.kind = 'wastage'), 0),
    'investment',      coalesce(sum(l.amount) filter (where l.kind = 'investment'), 0),
    'mg_investment',   coalesce(sum(l.mg_amount) filter (where l.kind = 'investment'), 0),
    'capital',         coalesce(sum(l.amount) filter (where l.kind = 'capital'), 0),
    'shop_bills',      count(*) filter (where l.source = 'shop'),
    'online_orders',   count(*) filter (where l.source = 'online' and l.kind = 'sale'),
    'manual_sale_count', count(*) filter (where l.source = 'manual' and l.kind = 'sale'),
    'unpaid_sales',    coalesce(sum(l.amount) filter (where l.kind in ('sale', 'delivery_income') and not l.is_paid), 0),
    'unpaid_costs',    coalesce(sum(l.amount) filter (where l.kind in ('purchase', 'expense', 'investment') and not l.is_paid), 0),
    'active_days',     count(distinct l.day) filter (where l.kind = 'sale')
  )
  from public.finance_ledger(p_from, p_to) l
  left join public.finance_categories c on c.id = l.category_id;
$$;

-- The whole Finance page in one call (owner only).
-- p_bucket: 'day', 'week' (Monday start) or 'month' for the chart.
-- p_prev_from/p_prev_to: the period to compare with (default: the same number of days just before).
create function public.finance_report(p_from date, p_to date, p_bucket text,
                                      p_prev_from date default null, p_prev_to date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_days int := p_to - p_from + 1;
  v_start date;
  v jsonb;
begin
  if not public.is_owner() then raise exception 'NOT_OWNER'; end if;
  if p_from is null or p_to is null or p_from > p_to or v_days > 3700 then raise exception 'BAD_RANGE'; end if;
  if p_bucket not in ('day', 'week', 'month') then raise exception 'BAD_BUCKET'; end if;
  if (p_prev_from is null) <> (p_prev_to is null) or p_prev_from > p_prev_to or p_prev_to - p_prev_from > 3700 then
    raise exception 'BAD_RANGE';
  end if;

  -- First day with any sale or cost, for "since you started" figures.
  select least(
    (select min(entry_date) from public.finance_entries where status = 'active'),
    (select min((billed_at at time zone 'Asia/Kolkata')::date) from public.bills where status = 'paid'),
    (select min((delivered_at at time zone 'Asia/Kolkata')::date) from public.orders where status = 'delivered')
  ) into v_start;

  with ledger as (select * from public.finance_ledger(p_from, p_to)),
  buckets as (
    select g::date as b from generate_series(date_trunc(p_bucket, p_from::timestamp), p_to::timestamp, ('1 ' || p_bucket)::interval) g
  ),
  series as (
    select bk.b,
      coalesce(sum(l.amount) filter (where l.kind in ('sale', 'delivery_income')), 0) as sales,
      coalesce(sum(l.amount) filter (where l.kind = 'purchase'), 0) as stock_cost,
      coalesce(sum(l.amount) filter (where l.kind = 'expense'), 0) as expenses
    from buckets bk
    left join ledger l on date_trunc(p_bucket, l.day::timestamp)::date = bk.b
    group by bk.b
  ),
  period_bills as (
    select b.* from public.bills b
    where b.status = 'paid'
      and b.billed_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
      and b.billed_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
  ),
  period_orders as (
    select o.* from public.orders o
    where o.status = 'delivered'
      and o.delivered_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
      and o.delivered_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
  ),
  buyers as (
    select customer_phone as phone from period_bills where customer_phone is not null
    union all
    select phone from period_orders
  ),
  buyer_counts as (select phone, count(*) as n from buyers group by phone),
  products as (
    select coalesce(i.product_id, i.product_name) as k, max(i.product_name) as name, max(i.unit) as unit,
           sum(i.amount_paise)::bigint as shop_paise, 0::bigint as online_paise,
           coalesce(sum(i.weight_grams), 0)::bigint as grams, coalesce(sum(i.quantity), 0)::bigint as quantity
    from public.bill_items i join period_bills b on b.id = i.bill_id
    group by 1
    union all
    select coalesce(v.product_id, i.product_name), max(coalesce(pr.name, i.product_name)), max(pr.unit),
           0, round(sum(i.line_total) * 100)::bigint, 0, 0
    from public.order_items i
    join period_orders o on o.id = i.order_id
    left join public.product_variants v on v.id = i.variant_id
    left join public.products pr on pr.id = v.product_id
    group by 1
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'bucket', p_bucket,
    'totals', public.finance_totals(p_from, p_to),
    'previous', public.finance_totals(coalesce(p_prev_from, p_from - v_days), coalesce(p_prev_to, p_from - 1)),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('start', s.b, 'sales', s.sales, 'stock_cost', s.stock_cost,
                 'expenses', s.expenses) order by s.b), '[]'::jsonb) from series s),
    'categories', (select coalesce(jsonb_agg(x order by x.kind, x.amount desc), '[]'::jsonb) from (
        select l.kind, l.category_id, c.name, sum(l.amount) as amount, count(*) as entries
        from ledger l join public.finance_categories c on c.id = l.category_id
        group by l.kind, l.category_id, c.name) x),
    'payments', jsonb_build_object(
        'shop_cash', (select coalesce(sum(p.amount_paise), 0) from public.payments p join period_bills b on b.id = p.bill_id where p.mode = 'cash'),
        'shop_upi',  (select coalesce(sum(p.amount_paise), 0) from public.payments p join period_bills b on b.id = p.bill_id where p.mode = 'upi'),
        'shop_discount', (select coalesce(sum(discount_paise), 0) from period_bills),
        'online_paid',   (select coalesce(round(sum(total) * 100), 0) from period_orders where payment_status = 'paid'),
        'online_unpaid', (select coalesce(round(sum(total) * 100), 0) from period_orders where payment_status <> 'paid'),
        'manual', (select coalesce(jsonb_object_agg(m, amt), '{}'::jsonb) from (
            select case when not is_paid then 'credit' else coalesce(payment_mode, 'other') end as m, sum(amount_paise) as amt
            from public.finance_entries
            where status = 'active' and kind = 'sale' and entry_date between p_from and p_to
            group by 1) y)),
    'customers', jsonb_build_object(
        'with_phone', (select count(*) from buyer_counts),
        'repeat', (select count(*) from buyer_counts where n >= 2),
        'new', (select count(*) from buyer_counts bc where not exists (
            select 1 from public.bills b where b.status = 'paid' and b.customer_phone = bc.phone
              and b.billed_at < (p_from::timestamp at time zone 'Asia/Kolkata'))
          and not exists (
            select 1 from public.orders o where o.status = 'delivered' and o.phone = bc.phone
              and o.delivered_at < (p_from::timestamp at time zone 'Asia/Kolkata'))),
        'purchases_with_phone', (select count(*) from buyers),
        'shop_bills_without_phone', (select count(*) from period_bills where customer_phone is null)),
    'top_products', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select k as product_id, max(name) as name, max(unit) as unit,
               sum(shop_paise) as shop_paise, sum(online_paise) as online_paise,
               sum(shop_paise) + sum(online_paise) as amount_paise,
               sum(grams) as shop_grams, sum(quantity) as shop_quantity
        from products group by k order by 6 desc limit 10) t),
    'since_start', jsonb_build_object(
        'first_day', v_start,
        'totals', case when v_start is null or v_start > p_to then null
                       else public.finance_totals(v_start, p_to) end,
        'last_90_days', public.finance_totals(greatest(p_to - 89, coalesce(v_start, p_to)), p_to),
        'last_365_days', public.finance_totals(greatest(p_to - 364, coalesce(v_start, p_to)), p_to)),
    'outstanding', jsonb_build_object(
        'customers_owe', (select coalesce(sum(amount_paise), 0) from public.finance_entries where status = 'active' and kind = 'sale' and not is_paid),
        'customers_owe_count', (select count(*) from public.finance_entries where status = 'active' and kind = 'sale' and not is_paid),
        'online_unpaid', (select coalesce(round(sum(total) * 100), 0) from public.orders where status = 'delivered' and payment_status <> 'paid'),
        'online_unpaid_count', (select count(*) from public.orders where status = 'delivered' and payment_status <> 'paid'),
        'we_owe', (select coalesce(sum(amount_paise), 0) from public.finance_entries where status = 'active' and kind in ('purchase', 'expense', 'investment') and not is_paid),
        'we_owe_count', (select count(*) from public.finance_entries where status = 'active' and kind in ('purchase', 'expense', 'investment') and not is_paid)),
    'monthly_fixed', (select coalesce(sum(amount_paise), 0) from public.finance_recurring where is_active)
  ) into v;
  return v;
end;
$$;

revoke all on function public.is_owner(), public.track_delivery(), public.log_finance_change(), public.kolkata_today(),
  public.finance_text(jsonb, text, int), public.save_finance_entry(jsonb), public.cancel_finance_entry(bigint, text),
  public.add_finance_category(text, text, text, boolean), public.set_finance_category_active(text, boolean),
  public.save_recurring_cost(jsonb), public.stop_recurring_cost(bigint), public.post_recurring_costs(),
  public.finance_ledger(date, date), public.finance_totals(date, date), public.finance_report(date, date, text, date, date)
  from public;
grant execute on function public.is_owner(), public.kolkata_today(), public.save_finance_entry(jsonb), public.cancel_finance_entry(bigint, text),
  public.add_finance_category(text, text, text, boolean), public.set_finance_category_active(text, boolean),
  public.save_recurring_cost(jsonb), public.stop_recurring_cost(bigint), public.post_recurring_costs(),
  public.finance_report(date, date, text, date, date)
  to authenticated;
