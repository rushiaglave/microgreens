-- Shop bills: exact totals, no rounding to whole rupees.
-- Run after 06_fssai.sql: SQL Editor > New query > paste this file > Run. Run it once.
--
-- Bills were rounded to the nearest rupee (₹219.80 → ₹220 with "Round off ₹0.20").
-- Now the total is exactly items total − discount, to the paisa. Old bills keep their round off.
-- Rounding can be switched back on in the admin page: Settings > Shop details > Round off.
--
-- Deploy the new website first, then run this file: the billing page reads this setting,
-- so the page and the database always agree on the total.

alter table public.shop_settings add column round_off boolean not null default false;
grant update (round_off) on public.shop_settings to authenticated;

-- create_bill as in 03_shop_billing.sql, except for the total.
create or replace function public.create_bill(p_bill jsonb) returns jsonb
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
  -- Exact total, unless rounding to whole rupees is switched on in Settings.
  if coalesce((select round_off from public.shop_settings where id = 1), false) then
    v_total := public.round_to_rupee(v_before_round);
  else
    v_total := v_before_round;
  end if;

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
