-- Rewards: every discount or other reward given to a customer, in one list.
-- Run after 07_exact_totals.sql: SQL Editor > New query > paste this file > Run. Run it once.
--
-- Today the only reward is a discount on a shop bill. When new kinds of reward are added
-- (cashback, free items, loyalty points...), they get their own "union all" branch below,
-- with the same columns, and show up in Admin > Rewards without changing the page.

create index if not exists bills_discount_idx on public.bills (billed_at) where discount_paise > 0;

-- Rewards given between two Asia/Kolkata days (inclusive), newest first. Admins only.
create function public.rewards_list(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 3700 then raise exception 'BAD_RANGE'; end if;

  select coalesce(jsonb_agg(r order by r.given_at desc, r.ref desc), '[]'::jsonb) into v
  from (
    -- Discounts on shop bills.
    select
      'bill_discount'::text as reward_type,
      b.billed_at as given_at,
      coalesce(b.customer_name, c.name) as customer_name,
      b.customer_phone,
      b.discount_type as value_type,          -- 'amount' or 'percent'
      b.discount_value,                        -- paise, or basis points for percent (1000 = 10 %)
      b.discount_paise as value_paise,         -- what it was worth
      b.subtotal_paise as before_paise,
      b.total_paise as after_paise,
      'S-' || b.bill_number as ref,
      b.id as bill_id,
      a.name as given_by,
      b.status,
      b.cancel_reason
    from public.bills b
    left join public.shop_customers c on c.id = b.shop_customer_id
    left join public.admins a on a.user_id = b.created_by
    where b.discount_paise > 0
      and b.billed_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
      and b.billed_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
    order by b.billed_at desc
    limit 5000
  ) r;
  return v;
end;
$$;

revoke all on function public.rewards_list(date, date) from public;
grant execute on function public.rewards_list(date, date) to authenticated;
