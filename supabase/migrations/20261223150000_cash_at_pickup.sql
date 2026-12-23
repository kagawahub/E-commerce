-- Cash at pickup.
--
-- A cash order is created unpaid ('cod_due') with a longer stock hold, and staff record the cash
-- when the buyer collects. Staff can also take cash for a pickup order whose MoMo payment never
-- went through.

-- ---------------------------------------------------------------------------
-- Staff received the full amount in cash. Called only by the record-cash-payment Edge Function,
-- which checks that the caller is staff.
-- ---------------------------------------------------------------------------
create function public.record_cash_payment(p_order_id uuid, p_staff_id uuid)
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
end;
$$;

revoke execute on function public.record_cash_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_cash_payment(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- As before, except that a buyer's new checkout leaves their own cash orders alone, and a cash
-- order whose hold ends still shows cash due rather than a failed payment.
-- ---------------------------------------------------------------------------
create or replace function public.release_stock_holds(p_email text default null, p_phone text default null)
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
        or (
          payment_status <> 'cod_due'
          and lower(guest_email) = lower(p_email)
          and guest_phone = p_phone
        )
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
  set stock_status = 'released',
      hold_expires_at = null,
      payment_status = case when payment_status = 'cod_due' then 'cod_due' else 'failed' end
  where id = any(released);

  return cardinality(released);
end;
$$;

-- ---------------------------------------------------------------------------
-- As before, with one more outcome:
--   duplicate  the order was already paid another way, such as cash, so this payment is extra
-- ---------------------------------------------------------------------------
create or replace function public.settle_order_payment(p_reference text, p_metadata jsonb default '{}'::jsonb)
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

    if settled.payment_status = 'paid' then
      outcome = 'duplicate';
    elsif settled.order_status = 'cancelled' then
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
