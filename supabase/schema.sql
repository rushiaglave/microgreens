-- Prakriti Greens database
-- Run once in Supabase: SQL Editor > New query > paste this file > Run.
-- Then run seed.sql to add the products.

-- ── Tables ──────────────────────────────────────────────────────

create table public.products (
  id           text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name         text not null check (char_length(name) between 2 and 120),
  description  text not null default '',
  image        text not null default '',
  category     text not null check (category in ('vegetables', 'fruits', 'dryfruits', 'microgreens')),
  badge        text,
  benefits     text[] not null default '{}',
  is_available boolean not null default true,   -- false = "Out of stock today"
  sort_order   int not null default 0
);

-- One row per pack size, each with its own price.
create table public.product_variants (
  id           uuid primary key default gen_random_uuid(),
  product_id   text not null references public.products (id) on delete cascade,
  label        text not null check (char_length(label) between 1 and 40),
  price        numeric(10, 2) check (price > 0 and price < 100000),
  is_available boolean not null default false,  -- shown to customers only when true
  sort_order   int not null default 0,
  unique (product_id, label),
  check (not is_available or price is not null)
);
create index product_variants_product_id_idx on public.product_variants (product_id);

-- People allowed to use the admin page. Add rows here by hand (see docs/ADMIN_SETUP.md).
create table public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  name       text not null,
  created_at timestamptz not null default now()
);

create table public.orders (
  id             bigint generated always as identity (start with 1001) primary key,
  customer_name  text not null,
  phone          text not null,
  address        text not null,
  pincode        text not null,
  note           text,
  subtotal       numeric(10, 2) not null,
  delivery_fee   numeric(10, 2) not null,
  total          numeric(10, 2) not null,
  status         text not null default 'new'
                 check (status in ('new', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  created_at     timestamptz not null default now()
);
create index orders_created_at_idx on public.orders (created_at desc);

-- Name, size and price are copied at order time, so later price changes don't alter old orders.
create table public.order_items (
  id            bigint generated always as identity primary key,
  order_id      bigint not null references public.orders (id) on delete cascade,
  variant_id    uuid references public.product_variants (id) on delete set null,
  product_name  text not null,
  variant_label text not null,
  unit_price    numeric(10, 2) not null,
  quantity      int not null check (quantity between 1 and 50),
  line_total    numeric(10, 2) not null
);
create index order_items_order_id_idx on public.order_items (order_id);

-- ── Who is an admin ─────────────────────────────────────────────

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ── Access rules (Row Level Security) ───────────────────────────
-- Customers can only read products and on-sale sizes.
-- Customers cannot read or write orders directly; they use place_order() below.

alter table public.products         enable row level security;
alter table public.product_variants enable row level security;
alter table public.admins           enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;

create policy "Anyone can view products" on public.products
  for select using (true);
create policy "Admins manage products" on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Anyone can view sizes on sale" on public.product_variants
  for select using (is_available);
create policy "Admins manage sizes" on public.product_variants
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Admins can see their own admin row" on public.admins
  for select to authenticated using (user_id = auth.uid());

create policy "Admins view orders" on public.orders
  for select to authenticated using (public.is_admin());
create policy "Admins update orders" on public.orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Admins view order items" on public.order_items
  for select to authenticated using (public.is_admin());

revoke all on public.products, public.product_variants, public.admins, public.orders, public.order_items
  from anon, authenticated;
grant select on public.products, public.product_variants to anon, authenticated;
grant insert, update, delete on public.products, public.product_variants to authenticated;
grant select on public.admins to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;

-- ── Placing an order ────────────────────────────────────────────
-- The browser sends only sizes and quantities. Prices and totals are
-- calculated here from the database, so they cannot be changed by the customer.
-- Delivery: free from ₹499, otherwise ₹50 (keep in step with constants.ts).

create function public.place_order(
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
  v_subtotal numeric(10, 2);
  v_fee numeric(10, 2);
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
  select count(*), count(v.id), coalesce(sum(v.price * r.quantity), 0), bool_and(r.quantity between 1 and 50)
    into v_requested, v_found, v_subtotal, v_quantities_ok
  from requested_items r
  left join (public.product_variants v join public.products p on p.id = v.product_id and p.is_available)
    on v.id = r.variant_id and v.is_available;

  if v_quantities_ok is not true then raise exception 'INVALID_QUANTITY'; end if;
  if v_found < v_requested then raise exception 'ITEM_UNAVAILABLE'; end if;

  v_fee := case when v_subtotal >= 499 then 0 else 50 end;

  insert into public.orders (customer_name, phone, address, pincode, note, subtotal, delivery_fee, total)
  values (p_name, p_phone, p_address, p_pincode, p_note, v_subtotal, v_fee, v_subtotal + v_fee)
  returning id into v_order_id;

  insert into public.order_items (order_id, variant_id, product_name, variant_label, unit_price, quantity, line_total)
  with requested_items as (
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as quantity
    from jsonb_array_elements(p_items) as e
    group by 1
  )
  select v_order_id, v.id, p.name, v.label, v.price, r.quantity, v.price * r.quantity
  from requested_items r
  join public.product_variants v on v.id = r.variant_id
  join public.products p on p.id = v.product_id
  order by p.sort_order, v.sort_order;

  return jsonb_build_object(
    'order_id', v_order_id,
    'subtotal', v_subtotal,
    'delivery_fee', v_fee,
    'total', v_subtotal + v_fee
  );
end;
$$;

revoke all on function public.place_order(text, text, text, text, jsonb, text) from public;
grant execute on function public.place_order(text, text, text, text, jsonb, text) to anon, authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
