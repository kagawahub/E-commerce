-- Buyer post-order pickup confirmation (confirmed before staff hands item to buyer or rider)

alter table public.orders
  add column if not exists pickup_confirmed boolean not null default false,
  add column if not exists pickup_confirmed_at timestamptz,
  add column if not exists pickup_code text;
