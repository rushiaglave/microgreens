-- FSSAI registration number on shop bills.
-- Run after 05_finance.sql (or after 04_receipt_links.sql): SQL Editor > New query > paste this file > Run. Run it once.
-- Change it later in the admin page: Settings > Shop details.

alter table public.shop_settings
  add column fssai_no text check (fssai_no ~ '^[0-9]{14}$');

update public.shop_settings set fssai_no = '21526084013509' where id = 1;

grant update (fssai_no) on public.shop_settings to authenticated;
