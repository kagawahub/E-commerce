-- In-app customer notifications for order lifecycle updates (ordered -> confirmed -> packed -> out for delivery -> delivered).

create table if not exists public.customer_notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  order_number text not null,
  order_status text not null,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_customer_notifications_user_created
  on public.customer_notifications (customer_id, created_at desc);

alter table public.customer_notifications enable row level security;

drop policy if exists "Customers can read own notifications" on public.customer_notifications;
create policy "Customers can read own notifications"
  on public.customer_notifications for select
  using (customer_id = auth.uid());

drop policy if exists "Customers can mark own notifications read" on public.customer_notifications;
create policy "Customers can mark own notifications read"
  on public.customer_notifications for update
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid());

-- Automatically notify the customer whenever their order is placed or its status changes
create or replace function public.notify_customer_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  notif_title text;
  notif_message text;
  is_pickup boolean := new.shipping_zone_id = 'accra-pickup';
begin
  if new.customer_id is null then
    return null;
  end if;

  if tg_op = 'INSERT' then
    notif_title := format('Order %s received', new.order_number);
    notif_message := case
      when new.payment_status = 'paid' then 'We received your paid order and are preparing your items.'
      when new.payment_status = 'cod_due' then 'Your pickup order is reserved. Pay cash when you collect at Agblezaa, Spintex.'
      else 'Your order has been created and is awaiting payment confirmation.'
    end;
  elsif tg_op = 'UPDATE' and old.order_status is distinct from new.order_status then
    case new.order_status
      when 'confirmed' then
        notif_title := format('Order %s confirmed', new.order_number);
        notif_message := 'Your order has been confirmed and is now being prepared.';
      when 'packed' then
        notif_title := format('Order %s packed', new.order_number);
        notif_message := case
          when is_pickup then 'Your items are packed and ready for pickup at Agblezaa, Spintex.'
          else 'Your items are packed and ready for rider dispatch.'
        end;
      when 'out_for_delivery' then
        notif_title := format(
          case when is_pickup then 'Order %s ready for handover' else 'Order %s is out for delivery' end,
          new.order_number
        );
        notif_message := case
          when is_pickup then 'Your parcel is ready for handover at Agblezaa, Spintex.'
          else 'Your order is on the way to you in Greater Accra.'
        end;
      when 'delivered' then
        notif_title := format(
          case when is_pickup then 'Order %s collected' else 'Order %s delivered' end,
          new.order_number
        );
        notif_message := 'Thank you for shopping with De Sista''s!';
      when 'cancelled' then
        notif_title := format('Order %s cancelled', new.order_number);
        notif_message := 'This order has been cancelled. Contact us on WhatsApp if you have any questions.';
      else
        notif_title := format('Order %s updated', new.order_number);
        notif_message := format('Order status is now %s.', replace(new.order_status, '_', ' '));
    end case;
  else
    return null;
  end if;

  insert into public.customer_notifications (
    customer_id, order_id, order_number, order_status, title, message
  )
  values (
    new.customer_id, new.id, new.order_number, new.order_status, notif_title, notif_message
  );

  return null;
end;
$$;

drop trigger if exists trg_orders_customer_notifications on public.orders;
create trigger trg_orders_customer_notifications
  after insert or update of order_status on public.orders
  for each row execute function public.notify_customer_order_status();

revoke execute on function public.notify_customer_order_status() from public, anon, authenticated;
