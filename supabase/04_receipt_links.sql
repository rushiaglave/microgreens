-- QR codes on shop bills: a Google review link and an Instagram link.
-- Run after 03_shop_billing.sql: SQL Editor > New query > paste this file > Run. Run it once.
-- Change the links later in the admin page: Settings > Shop details.

alter table public.shop_settings
  add column review_url text check (review_url ~ '^https://\S{4,}$' and char_length(review_url) <= 300),
  add column instagram_url text check (instagram_url ~ '^https://\S{4,}$' and char_length(instagram_url) <= 300);

update public.shop_settings
  set instagram_url = 'https://www.instagram.com/prakriti__greens/',
      review_url = 'https://g.page/r/CeZtH1-u4SjUEBM/review'
  where id = 1;

grant update (review_url, instagram_url) on public.shop_settings to authenticated;
