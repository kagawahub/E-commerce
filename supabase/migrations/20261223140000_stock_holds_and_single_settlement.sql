-- Stock holds and exactly-once payment settlement.
--
-- products.stock is what can still be sold. Checkout subtracts from it straight away, in the
-- same transaction that creates the order, and the order remembers what happened to its stock:
--   none       never taken (unpaid orders created before this migration)
--   held       taken for an unpaid checkout, until hold_expires_at
--   committed  taken for good
--   released   returned, because the hold expired or the order was cancelled
--   short      paid after the hold expired, when the stock had already gone
--
-- Lock order everywhere is orders, then products by id, so these functions cannot deadlock.
-- Everything runs with the caller's own rights (no SECURITY DEFINER).

alter table public.orders
  add column stock_status text not null default 'none'
    check (stock_status in ('none', 'held', 'committed', 'released', 'short')),
  add column hold_expires_at timestamptz;

create index idx_orders_active_holds on public.orders(hold_expires_at) where stock_status = 'held';

-- The previous code subtracted stock when an order was paid, or at once when Paystack was not
-- configured (provider 'momo_ghana'). Cancelled orders are included: their stock was never returned.
update public.orders o
set stock_status = 'committed'
where o.payment_status = 'paid'
   or exists (
     select 1 from public.payments p
     where p.order_id = o.id and (p.provider = 'momo_ghana' or p.status = 'succeeded')
   );

-- ---------------------------------------------------------------------------
-- Order status changes: return stock on cancellation, take it again if an order
-- whose stock is not held goes ahead.
-- ---------------------------------------------------------------------------
create function public.sync_order_stock()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  short_name text;
begin
  if new.order_status = 'cancelled' then
    -- A delivered order's goods have left the shop. They are restocked by hand if they come back.
    if old.stock_status in ('held', 'committed') and old.order_status <> 'delivered' then
      perform 1 from public.products p
      where p.id in (select i.product_id from public.order_items i where i.order_id = new.id)
      order by p.id
      for no key update;

      update public.products p
      set stock = p.stock + i.quantity
      from (
        select product_id, sum(quantity)::integer as quantity
        from public.order_items where order_id = new.id group by product_id
      ) i
      where p.id = i.product_id;

      new.stock_status = 'released';
    end if;
    new.hold_expires_at = null;

  elsif new.order_status in ('confirmed', 'packed', 'out_for_delivery', 'delivered') then
    if old.stock_status in ('none', 'released', 'short') then
      perform 1 from public.products p
      where p.id in (select i.product_id from public.order_items i where i.order_id = new.id)
      order by p.id
      for no key update;

      select p.name into short_name
      from public.products p
      join (
        select product_id, sum(quantity) as quantity
        from public.order_items where order_id = new.id group by product_id
      ) i on i.product_id = p.id
      where p.stock < i.quantity
      order by p.id
      limit 1;

      if short_name is not null then
        raise exception 'Not enough stock for %', short_name using errcode = 'DS001';
      end if;

      update public.products p
      set stock = p.stock - i.quantity
      from (
        select product_id, sum(quantity)::integer as quantity
        from public.order_items where order_id = new.id group by product_id
      ) i
      where p.id = i.product_id;
    end if;
    new.stock_status = 'committed';
    new.hold_expires_at = null;
  end if;

  return new;
end;
$$;

create trigger trg_orders_sync_stock
  before update of order_status on public.orders
  for each row
  when (old.order_status is distinct from new.order_status)
  execute function public.sync_order_stock();

-- ---------------------------------------------------------------------------
-- Checkout: create the order, its items and its payment, and hold the stock, all or nothing.
-- ---------------------------------------------------------------------------
create function public.create_held_order(
  p_order jsonb,
  p_items jsonb,
  p_payment jsonb,
  p_hold_minutes integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_order public.orders;
  wanted record;
  product record;
  saved_items jsonb;
begin
  for wanted in
    select (i ->> 'product_id')::uuid as product_id, sum((i ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) i
    group by 1
    order by 1
  loop
    select p.name, p.stock, p.is_active into product
    from public.products p
    where p.id = wanted.product_id
    for no key update;

    if not found or not product.is_active or product.stock < wanted.quantity then
      raise exception 'Not enough stock for %', coalesce(product.name, 'one of your items')
        using errcode = 'DS001';
    end if;

    update public.products p set stock = p.stock - wanted.quantity where p.id = wanted.product_id;
  end loop;

  insert into public.orders (
    order_number, customer_id, guest_email, guest_name, guest_phone, shipping_zone_id,
    shipping_address, payment_method, payment_status, order_status, contains_alcohol,
    age_verified_18_plus, pickup_confirmed, pickup_code, subtotal_pesewas, shipping_pesewas,
    total_pesewas, currency, notes, stock_status, hold_expires_at
  )
  select
    r.order_number, r.customer_id, r.guest_email, r.guest_name, r.guest_phone, r.shipping_zone_id,
    r.shipping_address, r.payment_method, r.payment_status, r.order_status, r.contains_alcohol,
    r.age_verified_18_plus, r.pickup_confirmed, r.pickup_code, r.subtotal_pesewas, r.shipping_pesewas,
    r.total_pesewas, r.currency, r.notes, 'held', now() + make_interval(mins => p_hold_minutes)
  from jsonb_populate_record(null::public.orders, p_order) r
  returning * into new_order;

  with inserted as (
    insert into public.order_items (
      order_id, product_id, product_name, product_slug, unit_label, quantity,
      unit_price_pesewas, line_total_pesewas
    )
    select
      new_order.id, r.product_id, r.product_name, r.product_slug, r.unit_label, r.quantity,
      r.unit_price_pesewas, r.line_total_pesewas
    from jsonb_populate_recordset(null::public.order_items, p_items) r
    returning *
  )
  select jsonb_agg(to_jsonb(inserted)) into saved_items from inserted;

  insert into public.payments (
    order_id, provider, provider_reference, method, momo_phone_masked, amount_pesewas, currency, status
  )
  select
    new_order.id, r.provider, r.provider_reference, r.method, r.momo_phone_masked,
    new_order.total_pesewas, new_order.currency, 'pending'
  from jsonb_populate_record(null::public.payments, p_payment) r;

  return to_jsonb(new_order) || jsonb_build_object('items', saved_items);
end;
$$;

-- ---------------------------------------------------------------------------
-- Return stock from holds that ran out. With an email and phone, also returns that buyer's own
-- earlier unpaid holds, so going back from the payment page does not lock them out of the last item.
-- ---------------------------------------------------------------------------
create function public.release_stock_holds(p_email text default null, p_phone text default null)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  released uuid[];
begin
  select array_agg(o.id) into released
  from (
    select id from public.orders
    where stock_status = 'held'
      and (
        hold_expires_at <= now()
        or (lower(guest_email) = lower(p_email) and guest_phone = p_phone)
      )
    order by id
    for update skip locked
  ) o;

  if released is null then
    return 0;
  end if;

  perform 1 from public.products p
  where p.id in (select i.product_id from public.order_items i where i.order_id = any(released))
  order by p.id
  for no key update;

  update public.products p
  set stock = p.stock + i.quantity
  from (
    select product_id, sum(quantity)::integer as quantity
    from public.order_items where order_id = any(released) group by product_id
  ) i
  where p.id = i.product_id;

  update public.orders
  set stock_status = 'released', hold_expires_at = null, payment_status = 'failed'
  where id = any(released);

  return cardinality(released);
end;
$$;

-- ---------------------------------------------------------------------------
-- Settle a verified payment. The order row lock makes simultaneous confirmations queue up,
-- and only the first one gets an outcome other than 'already_settled'. Outcomes:
--   settled          paid and confirmed, stock taken
--   short            paid, but the hold had expired and the stock had gone
--   cancelled        paid, but the order had been cancelled
--   already_settled  an earlier confirmation did the work
-- ---------------------------------------------------------------------------
create function public.settle_order_payment(p_reference text, p_metadata jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  payment public.payments;
  settled public.orders;
  outcome text;
begin
  select o.* into settled
  from public.orders o
  where o.id = (select p.order_id from public.payments p where p.provider_reference = p_reference)
  for update;

  if not found then
    raise exception 'Payment record not found for reference';
  end if;

  select p.* into payment
  from public.payments p where p.provider_reference = p_reference
  for update;

  if payment.status in ('succeeded', 'refunded') then
    outcome = 'already_settled';
  else
    update public.payments
    set status = 'succeeded', metadata = coalesce(p_metadata, '{}'::jsonb)
    where id = payment.id;

    if settled.order_status = 'cancelled' then
      outcome = 'cancelled';
      update public.orders set payment_status = 'paid' where id = settled.id returning * into settled;
    else
      begin
        -- The order_status trigger commits the hold, or takes the stock again if it had expired.
        update public.orders
        set payment_status = 'paid',
            order_status = case when order_status = 'pending' then 'confirmed' else order_status end
        where id = settled.id
        returning * into settled;
        outcome = 'settled';
      exception when sqlstate 'DS001' then
        update public.orders
        set payment_status = 'paid', stock_status = 'short'
        where id = settled.id
        returning * into settled;
        outcome = 'short';
      end;
    end if;
  end if;

  return jsonb_build_object(
    'outcome', outcome,
    'order', to_jsonb(settled) || jsonb_build_object(
      'momo_phone_masked', payment.momo_phone_masked,
      'items', coalesce(
        (select jsonb_agg(to_jsonb(i)) from public.order_items i where i.order_id = settled.id),
        '[]'::jsonb
      )
    )
  );
end;
$$;

-- These are for Edge Functions (service_role) only. Supabase grants new functions to anon and
-- authenticated by default.
revoke execute on function
  public.sync_order_stock(),
  public.create_held_order(jsonb, jsonb, jsonb, integer),
  public.release_stock_holds(text, text),
  public.settle_order_payment(text, jsonb)
from public, anon, authenticated;

grant execute on function
  public.create_held_order(jsonb, jsonb, jsonb, integer),
  public.release_stock_holds(text, text),
  public.settle_order_payment(text, jsonb)
to service_role;

-- Return expired holds every minute, so the storefront shows the item again even when nobody
-- checks out. create-order also does this itself, so checkout never depends on the schedule.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule(
      'release-expired-stock-holds', '* * * * *', 'select public.release_stock_holds()'
    );
  else
    raise notice 'pg_cron is not available: expired holds are only released at the next checkout';
  end if;
end;
$$;
