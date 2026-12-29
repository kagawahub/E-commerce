-- Add profile image and place of residence columns to public.customers for staff and customer profiles.

alter table public.customers
  add column if not exists avatar_url text not null default '',
  add column if not exists residence text not null default '';
