-- Activity log written by the database, and stock changes that cannot overwrite each other.
--
-- Until now the browser wrote its own log entries, so staff could fake or skip them. Triggers now
-- write each entry in the same transaction as the change: neither can be saved without the other.
--
-- The logging functions are SECURITY DEFINER, unlike the rest of this schema, because staff must
-- cause log entries without being allowed to write to the log. None of them can be called through
-- the Data API.

alter table public.admin_audit_logs
  drop constraint admin_audit_logs_action_check,
  drop constraint admin_audit_logs_target_type_check,
  add constraint admin_audit_logs_action_check check (
    action in (
      'product_created', 'product_updated', 'product_deleted', 'product_visibility_toggled',
      'product_photo_updated', 'stock_added', 'stock_subtracted', 'walk_in_sale_logged',
      'inventory_movement_undone', 'order_status_changed', 'cash_payment_recorded',
      'settings_updated', 'staff_added', 'staff_role_changed', 'staff_removed',
      'staff_password_reset'
    )
  ),
  add constraint admin_audit_logs_target_type_check check (
    target_type in ('product', 'inventory', 'order', 'settings', 'staff')
  );

-- Staff can read the log, and nothing else
drop policy if exists "Admins can insert own audit logs" on public.admin_audit_logs;
revoke all on public.admin_audit_logs from public, anon, authenticated;
grant select on public.admin_audit_logs to authenticated;

-- Supabase's default grants also let staff write every order and payment column, for example to
-- mark an order paid without a trace. As the first migrations intended, only the status is theirs.
revoke insert, update, delete on public.orders, public.order_items, public.payments
  from public, anon, authenticated;
grant update (order_status) on public.orders to authenticated;

-- ---------------------------------------------------------------------------
-- Writing an entry. The name, email and role come from the database, never from the caller.
-- Staff can edit their own display name, so the email is what identifies them.
-- ---------------------------------------------------------------------------
create function public.log_staff_action(
  p_actor_id uuid,
  p_action text,
  p_target_type text,
  p_target_id text,
  p_target_name text,
  p_summary text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.admin_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action, target_type, target_id, target_name,
    summary, metadata
  )
  select
    a.user_id, coalesce(nullif(trim(c.full_name), ''), u.email, 'Staff'), coalesce(u.email, ''),
    a.role, p_action, p_target_type, p_target_id, p_target_name, p_summary, p_metadata
  from public.admin_users a
  join auth.users u on u.id = a.user_id
  left join public.customers c on c.id = a.user_id
  where a.user_id = p_actor_id;

  if not found then
    raise exception 'Only staff can make this change.' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- {"price_pesewas": {"from": 100, "to": 200}} for every field that differs
create function public.changed_fields(p_old jsonb, p_new jsonb)
returns jsonb
language sql
immutable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', p_old -> n.key, 'to', n.value)), '{}'::jsonb)
  from jsonb_each(p_new) n
  where n.key <> 'updated_at' and n.value is distinct from p_old -> n.key;
$$;

create function public.format_ghs(p_pesewas integer)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$ select '₵' || to_char(p_pesewas / 100.0, 'FM999,999,990.00'); $$;

-- ---------------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------------
create function public.log_product_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes jsonb;
  fields text[];
  parts text[] := '{}';
  other_fields text;
begin
  -- No signed-in user: checkout, payment and expired holds, which are not staff actions
  if auth.uid() is null then
    return null;
  end if;

  if tg_op = 'INSERT' then
    perform public.log_staff_action(
      auth.uid(), 'product_created', 'product', new.id::text, new.name,
      format('Created product at %s (%s in stock)', public.format_ghs(new.price_pesewas), new.stock),
      jsonb_build_object('price_pesewas', new.price_pesewas, 'stock', new.stock)
    );
    return null;
  elsif tg_op = 'DELETE' then
    perform public.log_staff_action(
      auth.uid(), 'product_deleted', 'product', old.id::text, old.name,
      format('Permanently deleted product (%s, %s in stock)', public.format_ghs(old.price_pesewas), old.stock),
      jsonb_build_object('price_pesewas', old.price_pesewas, 'stock', old.stock)
    );
    return null;
  end if;

  -- Stock moved by an order status change or an inventory entry, which log themselves
  if pg_trigger_depth() > 1 or current_setting('shop.logged_as_movement', true) = 'yes' then
    return null;
  end if;

  changes := public.changed_fields(to_jsonb(old), to_jsonb(new));
  select array_agg(key order by key) into fields from jsonb_object_keys(changes) key;
  if fields is null then
    return null;
  end if;

  if fields = array['is_active'] then
    perform public.log_staff_action(
      auth.uid(), 'product_visibility_toggled', 'product', new.id::text, new.name,
      case when new.is_active then 'Published product to live catalog' else 'Hidden product from storefront' end,
      changes
    );
    return null;
  end if;

  if fields = array['images'] then
    perform public.log_staff_action(
      auth.uid(), 'product_photo_updated', 'product', new.id::text, new.name,
      'Changed the product photos', changes
    );
    return null;
  end if;

  if changes ? 'name' then
    parts := parts || format('name "%s" → "%s"', old.name, new.name);
  end if;
  if changes ? 'price_pesewas' then
    parts := parts || format('price %s → %s', public.format_ghs(old.price_pesewas), public.format_ghs(new.price_pesewas));
  end if;
  if changes ? 'stock' then
    parts := parts || format('stock %s → %s', old.stock, new.stock);
  end if;
  select string_agg(replace(field, '_', ' '), ', ') into other_fields
  from unnest(fields) field
  where field not in ('name', 'price_pesewas', 'stock');
  if other_fields is not null then
    parts := parts || other_fields;
  end if;

  perform public.log_staff_action(
    auth.uid(),
    case
      when fields <> array['stock'] then 'product_updated'
      when new.stock > old.stock then 'stock_added'
      else 'stock_subtracted'
    end,
    'product', new.id::text, new.name, 'Updated ' || array_to_string(parts, ', '), changes
  );
  return null;
end;
$$;

create trigger trg_products_activity_log
  after insert or update or delete on public.products
  for each row execute function public.log_product_change();

-- ---------------------------------------------------------------------------
-- Walk-in sales, restocks and deductions
-- ---------------------------------------------------------------------------
create function public.stamp_inventory_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.recorded_by := auth.uid();
    new.created_at := now();
    select coalesce(nullif(trim(c.full_name), ''), u.email, 'Staff') into new.recorded_by_name
    from auth.users u left join public.customers c on c.id = u.id
    where u.id = auth.uid();
  end if;
  return new;
end;
$$;

create trigger trg_inventory_movements_stamp
  before insert on public.inventory_movements
  for each row execute function public.stamp_inventory_movement();

create function public.log_inventory_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  stock_now integer;
  details text;
begin
  if auth.uid() is null then
    return null;
  end if;

  if tg_op = 'DELETE' then
    perform public.log_staff_action(
      auth.uid(), 'inventory_movement_undone', 'inventory', old.product_id::text, old.product_name,
      format('Reversed %s (%s units, originally logged by %s)',
        replace(old.movement_type, '_', ' '), to_char(old.quantity_delta, 'FMSG999999990'),
        coalesce(nullif(old.recorded_by_name, ''), 'Staff')),
      to_jsonb(old)
    );
    return null;
  end if;

  select p.stock into stock_now from public.products p where p.id = new.product_id;
  details := case new.movement_type
    when 'walk_in_sale' then format('Walk-in sale: %s units for %s (%s).', abs(new.quantity_delta),
      public.format_ghs(new.total_pesewas), replace(new.payment_method, '_', ' '))
    when 'restock' then format('Added %s units.', new.quantity_delta)
    else format('Subtracted %s units.', abs(new.quantity_delta))
  end;
  if stock_now is not null then
    details := details || format(' Stock %s → %s.', stock_now - new.quantity_delta, stock_now);
  end if;
  if new.notes <> '' then
    details := details || ' ' || new.notes;
  end if;

  perform public.log_staff_action(
    auth.uid(),
    case new.movement_type
      when 'walk_in_sale' then 'walk_in_sale_logged'
      when 'restock' then 'stock_added'
      else 'stock_subtracted'
    end,
    'inventory', new.product_id::text, new.product_name, details, to_jsonb(new)
  );
  return null;
end;
$$;

create trigger trg_inventory_movements_activity_log
  after insert or delete on public.inventory_movements
  for each row execute function public.log_inventory_movement();

-- ---------------------------------------------------------------------------
-- Order status and site settings
-- ---------------------------------------------------------------------------
create function public.log_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    perform public.log_staff_action(
      auth.uid(), 'order_status_changed', 'order', new.id::text, new.order_number,
      format('Order status %s → %s', replace(old.order_status, '_', ' '), replace(new.order_status, '_', ' '))
        || case when new.stock_status = 'released' and old.stock_status <> 'released'
             then '. Items returned to stock.' else '' end,
      jsonb_build_object('from', old.order_status, 'to', new.order_status, 'payment_status', new.payment_status)
    );
  end if;
  return null;
end;
$$;

create trigger trg_orders_activity_log
  after update of order_status on public.orders
  for each row
  when (old.order_status is distinct from new.order_status)
  execute function public.log_order_status_change();

create function public.log_settings_change()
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
  changes := public.changed_fields(case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end, to_jsonb(new));
  if changes <> '{}'::jsonb then
    perform public.log_staff_action(
      auth.uid(), 'settings_updated', 'settings', new.id, 'Site settings',
      'Changed ' || (select string_agg(replace(key, '_', ' '), ', ' order by key) from jsonb_object_keys(changes) key),
      changes
    );
  end if;
  return null;
end;
$$;

create trigger trg_site_settings_activity_log
  after insert or update on public.site_settings
  for each row execute function public.log_settings_change();

-- ---------------------------------------------------------------------------
-- Cash at pickup: as before, plus a log entry. The Edge Function uses the service role, so the
-- staff member is the one it passes in.
-- ---------------------------------------------------------------------------
create or replace function public.record_cash_payment(p_order_id uuid, p_staff_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target public.orders;
begin
  select o.* into target from public.orders o where o.id = p_order_id for update;

  if not found then
    raise exception 'Order not found.' using errcode = 'DS002';
  elsif target.shipping_zone_id <> 'accra-pickup' then
    raise exception 'Cash can only be recorded for pickup orders.' using errcode = 'DS002';
  elsif target.order_status = 'cancelled' then
    raise exception 'This order was cancelled. Reopen it before taking cash.' using errcode = 'DS002';
  elsif target.payment_status in ('paid', 'refunded') then
    raise exception 'This order is already %.', target.payment_status using errcode = 'DS002';
  end if;

  -- The order_status trigger keeps the held stock, or takes it again if the hold had ended.
  -- It raises DS001 when the stock has gone, so no cash is recorded for goods the shop lacks.
  update public.orders
  set payment_status = 'paid',
      payment_method = 'cash_on_delivery',
      order_status = case when order_status = 'pending' then 'confirmed' else order_status end
  where id = target.id;

  -- Separate from any Paystack payment on the order, which could still arrive later
  insert into public.payments (
    order_id, provider, provider_reference, method, amount_pesewas, currency, status, metadata
  )
  values (
    target.id, 'cash', 'CASH-' || target.order_number, 'cash_on_delivery', target.total_pesewas,
    target.currency, 'succeeded', jsonb_build_object('recorded_by', p_staff_id)
  )
  on conflict (provider_reference) do update
  set status = excluded.status, metadata = excluded.metadata;

  perform public.log_staff_action(
    p_staff_id, 'cash_payment_recorded', 'order', target.id::text, target.order_number,
    format('Received %s in cash', public.format_ghs(target.total_pesewas)),
    jsonb_build_object('total_pesewas', target.total_pesewas)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Stock changes made by staff. The database adds to or subtracts from the current stock, so an
-- online order at the same moment is never overwritten. Row Level Security limits both to staff.
-- ---------------------------------------------------------------------------
create function public.record_inventory_movement(
  p_product_id uuid,
  p_movement_type text,
  p_quantity integer,
  p_unit_price_pesewas integer default null,
  p_payment_method text default 'cash',
  p_buyer_name text default '',
  p_notes text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  product record;
  movement public.inventory_movements;
  is_sale boolean := p_movement_type = 'walk_in_sale';
  delta integer := case when p_movement_type = 'restock' then p_quantity else -p_quantity end;
  unit_price integer;
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least 1.' using errcode = 'DS002';
  end if;

  select p.name, p.stock, p.price_pesewas into product
  from public.products p where p.id = p_product_id
  for no key update;

  if not found then
    raise exception 'Selected product could not be found.' using errcode = 'DS002';
  elsif product.stock + delta < 0 then
    raise exception 'Cannot subtract % units. Only % of % left in stock.', p_quantity, product.stock, product.name
      using errcode = 'DS001';
  end if;

  perform set_config('shop.logged_as_movement', 'yes', true);
  update public.products set stock = stock + delta where id = p_product_id;
  perform set_config('shop.logged_as_movement', '', true);

  unit_price := case when is_sale then coalesce(p_unit_price_pesewas, product.price_pesewas) else 0 end;
  insert into public.inventory_movements (
    product_id, product_name, movement_type, quantity_delta, unit_price_pesewas, total_pesewas,
    payment_method, buyer_name, notes
  )
  values (
    p_product_id, product.name, p_movement_type, delta, unit_price, unit_price * p_quantity,
    case when is_sale then p_payment_method else 'none' end,
    case when is_sale then coalesce(nullif(trim(p_buyer_name), ''), 'Walk-in Buyer') else '' end,
    trim(p_notes)
  )
  returning * into movement;

  return jsonb_build_object('movement', to_jsonb(movement), 'next_stock', product.stock + delta);
end;
$$;

create function public.undo_inventory_movement(p_movement_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  movement public.inventory_movements;
begin
  -- Deleting first means that two people undoing the same entry only reverse it once
  delete from public.inventory_movements where id = p_movement_id returning * into movement;
  if not found then
    raise exception 'This entry has already been undone.' using errcode = 'DS002';
  end if;

  perform set_config('shop.logged_as_movement', 'yes', true);
  update public.products
  set stock = stock - movement.quantity_delta
  where id = movement.product_id and stock - movement.quantity_delta >= 0;
  if not found and movement.product_id is not null then
    raise exception 'Cannot undo this restock, because some of those units have already been sold.'
      using errcode = 'DS001';
  end if;
  perform set_config('shop.logged_as_movement', '', true);
end;
$$;

-- Supabase grants new functions to anon and authenticated by default
revoke execute on function
  public.log_staff_action(uuid, text, text, text, text, text, jsonb),
  public.changed_fields(jsonb, jsonb),
  public.format_ghs(integer),
  public.log_product_change(),
  public.stamp_inventory_movement(),
  public.log_inventory_movement(),
  public.log_order_status_change(),
  public.log_settings_change(),
  public.record_inventory_movement(uuid, text, integer, integer, text, text, text),
  public.undo_inventory_movement(uuid)
from public, anon, authenticated;

grant execute on function
  public.log_staff_action(uuid, text, text, text, text, text, jsonb),
  public.format_ghs(integer)
to service_role;

grant execute on function
  public.record_inventory_movement(uuid, text, integer, integer, text, text, text),
  public.undo_inventory_movement(uuid)
to authenticated;
