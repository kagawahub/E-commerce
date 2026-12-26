-- Flash Sales configuration and discounted items for the storefront landing page.
-- Public can read active flash sales; only signed-in staff (Owner / Manager) can manage them.

create table if not exists public.flash_sale_config (
  id text primary key default 'default' check (id = 'default'),
  is_visible boolean not null default false,
  title text not null default 'Flash Sales',
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default (now() + interval '24 hours'),
  updated_at timestamptz not null default now()
);

insert into public.flash_sale_config (id, is_visible, title, starts_at, ends_at)
values ('default', false, 'Flash Sales', now(), now() + interval '24 hours')
on conflict (id) do nothing;

create table if not exists public.flash_sale_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products(id) on delete cascade,
  sale_price_pesewas integer not null check (sale_price_pesewas > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_flash_sale_items_order
  on public.flash_sale_items (sort_order, created_at);

alter table public.flash_sale_config enable row level security;
alter table public.flash_sale_items enable row level security;

drop policy if exists "Public can read flash sale config" on public.flash_sale_config;
create policy "Public can read flash sale config"
  on public.flash_sale_config for select
  using (true);

drop policy if exists "Staff can manage flash sale config" on public.flash_sale_config;
create policy "Staff can manage flash sale config"
  on public.flash_sale_config for all
  using (exists (select 1 from public.admin_users where user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users where user_id = auth.uid()));

drop policy if exists "Public can read flash sale items" on public.flash_sale_items;
create policy "Public can read flash sale items"
  on public.flash_sale_items for select
  using (true);

drop policy if exists "Staff can manage flash sale items" on public.flash_sale_items;
create policy "Staff can manage flash sale items"
  on public.flash_sale_items for all
  using (exists (select 1 from public.admin_users where user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users where user_id = auth.uid()));

-- Keep updated_at current on edits
create or replace function public.touch_flash_sales_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_flash_sale_config_updated_at on public.flash_sale_config;
create trigger trg_flash_sale_config_updated_at
  before update on public.flash_sale_config
  for each row execute function public.touch_flash_sales_updated_at();

drop trigger if exists trg_flash_sale_items_updated_at on public.flash_sale_items;
create trigger trg_flash_sale_items_updated_at
  before update on public.flash_sale_items
  for each row execute function public.touch_flash_sales_updated_at();

-- Audit log triggers for Flash Sales accountability
create or replace function public.log_flash_sale_config_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes jsonb;
begin
  if auth.uid() is null then
    return null;
  end if;
  changes := public.changed_fields(
    case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end,
    to_jsonb(new)
  );
  if changes <> '{}'::jsonb then
    perform public.log_staff_action(
      auth.uid(),
      'settings_updated',
      'settings',
      'flash-sales',
      'Flash Sales',
      'Updated Flash Sales settings',
      changes
    );
  end if;
  return null;
end;
$$;

drop trigger if exists trg_flash_sale_config_audit on public.flash_sale_config;
create trigger trg_flash_sale_config_audit
  after insert or update on public.flash_sale_config
  for each row execute function public.log_flash_sale_config_change();

create or replace function public.log_flash_sale_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  prod_name text;
begin
  if auth.uid() is null then
    return null;
  end if;

  select p.name into prod_name
  from public.products p
  where p.id = coalesce(new.product_id, old.product_id);

  if tg_op = 'INSERT' then
    perform public.log_staff_action(
      auth.uid(),
      'settings_updated',
      'settings',
      new.product_id::text,
      coalesce(prod_name, 'Flash Sale Item'),
      format('Added to Flash Sales at %s', public.format_ghs(new.sale_price_pesewas)),
      jsonb_build_object('sale_price_pesewas', jsonb_build_object('from', null, 'to', new.sale_price_pesewas))
    );
  elsif tg_op = 'UPDATE' and old.sale_price_pesewas is distinct from new.sale_price_pesewas then
    perform public.log_staff_action(
      auth.uid(),
      'settings_updated',
      'settings',
      new.product_id::text,
      coalesce(prod_name, 'Flash Sale Item'),
      format('Updated Flash Sale price %s → %s', public.format_ghs(old.sale_price_pesewas), public.format_ghs(new.sale_price_pesewas)),
      jsonb_build_object('sale_price_pesewas', jsonb_build_object('from', old.sale_price_pesewas, 'to', new.sale_price_pesewas))
    );
  elsif tg_op = 'DELETE' then
    perform public.log_staff_action(
      auth.uid(),
      'settings_updated',
      'settings',
      old.product_id::text,
      coalesce(prod_name, 'Flash Sale Item'),
      'Removed from Flash Sales',
      jsonb_build_object('sale_price_pesewas', jsonb_build_object('from', old.sale_price_pesewas, 'to', null))
    );
  end if;
  return null;
end;
$$;

drop trigger if exists trg_flash_sale_items_audit on public.flash_sale_items;
create trigger trg_flash_sale_items_audit
  after insert or update or delete on public.flash_sale_items
  for each row execute function public.log_flash_sale_item_change();

revoke execute on function
  public.touch_flash_sales_updated_at(),
  public.log_flash_sale_config_change(),
  public.log_flash_sale_item_change()
from public, anon, authenticated;
