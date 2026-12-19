-- Explicit least-privilege table grants for Supabase Data API exposure.
-- Row Level Security (RLS) remains enforced on every table.

grant usage on schema public to anon, authenticated;

-- Public storefront read access (RLS enforces is_active = true for non-admins)
grant select on public.categories, public.products to anon, authenticated;

-- Admin writes (RLS restricts insert/update/delete strictly to public.admin_users)
grant insert, update, delete on public.categories, public.products to authenticated;
grant select on public.admin_users to authenticated;

-- Customer profile, saved addresses, and synced cart (RLS enforces auth.uid() ownership)
grant select, insert, update on public.customers to authenticated;
grant select, insert, update, delete on public.addresses, public.cart_items to authenticated;

-- Orders & payments: read-only for owners/admins; status updates admin-only via RLS.
-- Order creation & payment settlement happen strictly inside service_role Edge Functions.
grant select on public.orders, public.order_items, public.payments to authenticated;
grant update (order_status) on public.orders to authenticated;
