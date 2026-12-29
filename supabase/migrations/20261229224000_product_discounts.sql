-- Add optional per-product discount price (separate from time-limited Flash Sales).
-- Enforces that when set, discount_price_pesewas is positive and strictly lower than regular price_pesewas.

alter table public.products
  add column if not exists discount_price_pesewas integer;

alter table public.products
  drop constraint if exists products_discount_price_check;

alter table public.products
  add constraint products_discount_price_check
  check (
    discount_price_pesewas is null
    or (discount_price_pesewas > 0 and discount_price_pesewas < price_pesewas)
  );
