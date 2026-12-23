-- An order may only be released (buyer pickup confirmed, sent out, or delivered) once it is paid.
-- Enforced in the database because admins update order_status directly through the Data API,
-- and so that service_role Edge Functions are held to the same rule.
-- Only the step into a released state is checked: past orders stay editable and refundable.

create or replace function public.enforce_paid_before_release()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  releasing boolean;
begin
  releasing := new.pickup_confirmed or new.order_status in ('out_for_delivery', 'delivered');

  if tg_op = 'UPDATE' then
    releasing :=
      (new.pickup_confirmed and not old.pickup_confirmed)
      or (
        new.order_status in ('out_for_delivery', 'delivered')
        and new.order_status is distinct from old.order_status
      );
  end if;

  if releasing and new.payment_status <> 'paid' then
    raise exception 'This order has not been paid, so it cannot be released yet.'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_orders_paid_before_release on public.orders;
create trigger trg_orders_paid_before_release
  before insert or update on public.orders
  for each row execute function public.enforce_paid_before_release();
