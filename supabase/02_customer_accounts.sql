-- Customer accounts: saved details and order history for reordering.
-- Run after schema.sql and seed.sql: SQL Editor > New query > paste this file > Run.
--
-- Customers don't make a password. Their first order creates a silent
-- (anonymous) account on that phone. They can link Google to keep it on any phone.

create table public.customers (
  id         uuid primary key references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 80),
  phone      text not null check (phone ~ '^[6-9][0-9]{9}$'),
  address    text not null check (char_length(address) between 10 and 500),
  pincode    text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.customers enable row level security;

create policy "Customers see their own details" on public.customers
  for select to authenticated using (id = auth.uid());
create policy "Customers add their own details" on public.customers
  for insert to authenticated with check (id = auth.uid());
create policy "Customers change their own details" on public.customers
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "Admins view customers" on public.customers
  for select to authenticated using (public.is_admin());

revoke all on public.customers from anon, authenticated;
grant select, insert, update on public.customers to authenticated;

-- Link each order to the customer who placed it.
alter table public.orders add column customer_id uuid references auth.users (id) on delete set null;
create index orders_customer_id_idx on public.orders (customer_id, created_at desc);

create policy "Customers view their own orders" on public.orders
  for select to authenticated using (customer_id = auth.uid());
create policy "Customers view their own order items" on public.order_items
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())
  );

-- Same as in schema.sql, plus: remember the customer and save their details for next time.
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
  select count(*), count(v.id), coalesce(sum(v.price * r.quantity), 0), bool_and(r.quantity between 1 and 50)
    into v_requested, v_found, v_subtotal, v_quantities_ok
  from requested_items r
  left join (public.product_variants v join public.products p on p.id = v.product_id and p.is_available)
    on v.id = r.variant_id and v.is_available;

  if v_quantities_ok is not true then raise exception 'INVALID_QUANTITY'; end if;
  if v_found < v_requested then raise exception 'ITEM_UNAVAILABLE'; end if;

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
  select v_order_id, v.id, p.name, v.label, v.price, r.quantity, v.price * r.quantity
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
