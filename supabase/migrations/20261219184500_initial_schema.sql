-- De Sista's E-Commerce Initial Schema
-- Currency: GHS (prices stored in integer pesewas: 100 pesewas = ₵1.00)
-- Security: RLS enabled on every public table; no SECURITY DEFINER bypasses.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Admin Roles Table
-- ---------------------------------------------------------------------------
create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin', 'manager')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

-- Authenticated users may only check whether their own user_id is in admin_users.
create policy "Users can check own admin status"
  on public.admin_users
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 2. Categories
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  subtitle text not null default '',
  description text not null default '',
  accent_token text not null default 'food',
  image_url text not null default '',
  parent_id uuid references public.categories(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_categories_parent_id on public.categories(parent_id);
create index idx_categories_sort_order on public.categories(sort_order);

alter table public.categories enable row level security;

create policy "Categories are publicly readable"
  on public.categories
  for select
  to anon, authenticated
  using (true);

create policy "Admins can insert categories"
  on public.categories
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Admins can update categories"
  on public.categories
  for update
  to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Admins can delete categories"
  on public.categories
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Products
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  short_description text not null default '',
  category_id uuid not null references public.categories(id) on delete restrict,
  brand text not null,
  price_pesewas integer not null check (price_pesewas >= 0),
  currency text not null default 'GHS',
  unit_label text not null,
  unit_price_pesewas integer check (unit_price_pesewas >= 0),
  unit_price_basis text,
  stock integer not null default 0 check (stock >= 0),
  images text[] not null default '{}',
  tags text[] not null default '{}',
  attributes jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_products_category_id on public.products(category_id);
create index idx_products_active_featured on public.products(is_active, is_featured) where is_active = true;
create index idx_products_price on public.products(price_pesewas) where is_active = true;
create index idx_products_brand on public.products(brand);
create index idx_products_tags on public.products using gin(tags);
create index idx_products_attributes on public.products using gin(attributes);

alter table public.products enable row level security;

create policy "Active products are publicly readable"
  on public.products
  for select
  to anon, authenticated
  using (
    is_active = true
    or exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Admins can insert products"
  on public.products
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Admins can update products"
  on public.products
  for update
  to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Admins can delete products"
  on public.products
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Customers & Addresses
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.customers enable row level security;

create policy "Users can view own customer profile"
  on public.customers
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Users can insert own customer profile"
  on public.customers
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update own customer profile"
  on public.customers
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  phone text not null,
  street_line text not null,
  landmark text not null default '',
  city text not null,
  region text not null,
  ghana_post_gps text not null default '',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_addresses_customer_id on public.addresses(customer_id);

alter table public.addresses enable row level security;

create policy "Users can view own addresses"
  on public.addresses
  for select
  to authenticated
  using ((select auth.uid()) = customer_id);

create policy "Users can insert own addresses"
  on public.addresses
  for insert
  to authenticated
  with check ((select auth.uid()) = customer_id);

create policy "Users can update own addresses"
  on public.addresses
  for update
  to authenticated
  using ((select auth.uid()) = customer_id)
  with check ((select auth.uid()) = customer_id);

create policy "Users can delete own addresses"
  on public.addresses
  for delete
  to authenticated
  using ((select auth.uid()) = customer_id);

-- ---------------------------------------------------------------------------
-- 5. Persistent Cart Items (synced for signed-in users)
-- ---------------------------------------------------------------------------
create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity > 0 and quantity <= 99),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create index idx_cart_items_user_id on public.cart_items(user_id);

alter table public.cart_items enable row level security;

create policy "Users can manage own cart items - select"
  on public.cart_items
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can manage own cart items - insert"
  on public.cart_items
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can manage own cart items - update"
  on public.cart_items
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can manage own cart items - delete"
  on public.cart_items
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 6. Orders, Order Items & Payments
-- Orders are created & marked paid strictly by server-side Edge Functions.
-- ---------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  guest_email text not null,
  guest_name text not null,
  guest_phone text not null,
  shipping_zone_id text not null,
  shipping_address jsonb not null,
  payment_method text not null check (payment_method in ('momo_mtn', 'momo_telecel', 'momo_airteltigo', 'cash_on_delivery')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'awaiting_momo', 'paid', 'cod_due', 'failed', 'refunded')),
  order_status text not null default 'pending' check (order_status in ('pending', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled')),
  contains_alcohol boolean not null default false,
  age_verified_18_plus boolean not null default false,
  subtotal_pesewas integer not null check (subtotal_pesewas >= 0),
  shipping_pesewas integer not null check (shipping_pesewas >= 0),
  total_pesewas integer not null check (total_pesewas >= 0),
  currency text not null default 'GHS',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_orders_customer_id on public.orders(customer_id);
create index idx_orders_created_at on public.orders(created_at desc);
create index idx_orders_order_status on public.orders(order_status);

alter table public.orders enable row level security;

create policy "Users can view own orders and admins view all"
  on public.orders
  for select
  to authenticated
  using (
    (select auth.uid()) = customer_id
    or exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Admins can update order status"
  on public.orders
  for update
  to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  product_slug text not null,
  unit_label text not null,
  quantity integer not null check (quantity > 0),
  unit_price_pesewas integer not null check (unit_price_pesewas >= 0),
  line_total_pesewas integer not null check (line_total_pesewas >= 0)
);

create index idx_order_items_order_id on public.order_items(order_id);

alter table public.order_items enable row level security;

create policy "Users can view items for own orders"
  on public.order_items
  for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (
          o.customer_id = (select auth.uid())
          or exists (
            select 1 from public.admin_users au
            where au.user_id = (select auth.uid())
          )
        )
    )
  );

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null,
  provider_reference text unique,
  method text not null,
  momo_phone_masked text,
  amount_pesewas integer not null check (amount_pesewas >= 0),
  currency text not null default 'GHS',
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_payments_order_id on public.payments(order_id);

alter table public.payments enable row level security;

create policy "Users can view payments for own orders"
  on public.payments
  for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (
          o.customer_id = (select auth.uid())
          or exists (
            select 1 from public.admin_users au
            where au.user_id = (select auth.uid())
          )
        )
    )
  );

-- ---------------------------------------------------------------------------
-- 7. Updated-at Trigger (SECURITY INVOKER)
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

create trigger trg_products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

create trigger trg_customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

create trigger trg_orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create trigger trg_payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 8. Storage Bucket & Policies (product-images)
-- Upsert requires SELECT + INSERT + UPDATE for admins.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "Public read product images"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'product-images');

create policy "Admins upload product images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Admins update product images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create policy "Admins delete product images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );
