#!/usr/bin/env bash
# Checks stock holds and payment settlement with truly simultaneous connections, which the
# in-memory database used by `npm test` cannot do. Starts its own throwaway Postgres and deletes
# it afterwards, so it can never touch a real database. Needs the Postgres server programs.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
bin=${PG_BIN:-$(pg_config --bindir)}
work=$(mktemp -d)
mkdir "$work/sql" "$work/out"
cp "$here/supabase-stub.sql" "$work/sql/00000000000000_stub.sql"
cp "$here"/../migrations/*.sql "$work/sql/"

# Postgres refuses to run as root
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
if [ "$(id -u)" = 0 ]; then chown -R postgres "$work"; fi
trap 'as_pg "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

cd "$work"
as_pg "$bin/initdb" -D "$work/data" -U postgres -A trust >/dev/null
as_pg "$bin/pg_ctl" -D "$work/data" -w -l "$work/log" \
  -o "-c listen_addresses='' -c unix_socket_directories='$work' -c deadlock_timeout=200ms" start >/dev/null

sql() { env -u PGSERVICE PGOPTIONS= psql -X -h "$work" -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
for file in "$work"/sql/*.sql; do sql -f "$file" >/dev/null 2>&1 || { echo "Migration failed: $file"; exit 1; }; done

check() { # description, expected, actual
  if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1: expected $2, got $3"; exit 1; fi
}

sql >/dev/null <<'SQL'
insert into public.products (id, slug, name, description, category_id, brand, price_pesewas, unit_label, stock)
select ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'item-' || n, 'Item ' || n, '', c.id, 'Test', 100, '1', s
from (values (1, 1), (2, 1000), (3, 1000), (4, 100)) v(n, s), (select id from public.categories limit 1) c;

insert into auth.users values ('00000000-0000-4000-8000-0000000000aa', 'staff@example.com');
insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-0000000000aa');

-- Buys the given items the way create-order does
create function public.test_buy(ref text, items uuid[]) returns void language sql as $$
  select public.create_held_order(
    jsonb_build_object('order_number', ref, 'guest_email', ref, 'guest_name', 'T', 'guest_phone', '0',
      'shipping_zone_id', 'z', 'shipping_address', '{}'::jsonb, 'payment_method', 'momo_mtn',
      'payment_status', 'awaiting_momo', 'order_status', 'pending', 'contains_alcohol', false,
      'age_verified_18_plus', true, 'pickup_confirmed', false, 'subtotal_pesewas', 100,
      'shipping_pesewas', 0, 'total_pesewas', 100, 'currency', 'GHS', 'notes', ''),
    (select jsonb_agg(jsonb_build_object('product_id', i, 'product_name', 'x', 'product_slug', 'x',
      'unit_label', '1', 'quantity', 1, 'unit_price_pesewas', 100, 'line_total_pesewas', 100))
     from unnest(items) i),
    jsonb_build_object('provider', 'paystack', 'provider_reference', ref, 'method', 'momo_mtn'), 30);
$$;
SQL

one=00000000-0000-4000-8000-000000000001
two=00000000-0000-4000-8000-000000000002
three=00000000-0000-4000-8000-000000000003
four=00000000-0000-4000-8000-000000000004
staff=00000000-0000-4000-8000-0000000000aa

for n in $(seq 20); do
  sql -c "select public.test_buy('last-$n', array['$one']::uuid[])" >/dev/null 2>"$work/out/last-$n" &
done
wait
check "20 buyers, 1 item: one order" 1 "$(sql -c "select count(*) from public.orders")"
check "20 buyers, 1 item: nothing left" 0 "$(sql -c "select stock from public.products where id = '$one'")"
check "20 buyers, 1 item: the other 19 were told" 19 "$(cat "$work"/out/last-* | grep -c 'Not enough stock')"

ref=$(sql -c "select order_number from public.orders")
for n in $(seq 20); do
  sql -c "select public.settle_order_payment('$ref') ->> 'outcome'" >"$work/out/settle-$n" &
done
wait
check "20 confirmations: one settles" 1 "$(cat "$work"/out/settle-* | grep -cx settled)"
check "20 confirmations: 19 do nothing" 19 "$(cat "$work"/out/settle-* | grep -cx already_settled)"

# Checkouts, payments, cancellations and expiry over the same two products in opposite order
for n in $(seq 40); do
  if [ $((n % 2)) = 0 ]; then items="'$two','$three'"; else items="'$three','$two'"; fi
  (
    sql -c "select public.test_buy('mix-$n', array[$items]::uuid[])"
    case $((n % 4)) in
      0) sql -c "select public.settle_order_payment('mix-$n')" ;;
      1) sql -c "update public.orders set order_status = 'cancelled' where order_number = 'mix-$n'" ;;
      2) sql -c "update public.orders set hold_expires_at = now() where order_number = 'mix-$n'" \
             -c "select public.release_stock_holds()" ;;
      3) sql -c "select public.settle_order_payment('mix-$n')" &
         sql -c "update public.orders set order_status = 'cancelled' where order_number = 'mix-$n'"
         wait ;;
    esac
  ) >/dev/null 2>>"$work/out/mix" &
done
wait
sql -c "select public.release_stock_holds()" >/dev/null
check "40 mixed orders: no errors or deadlocks" "" "$(cat "$work/out/mix")"
check "40 mixed orders: stock adds up" "10,990,990" "$(sql -c "
  select (select count(*) from public.orders where order_number like 'mix-%' and stock_status = 'committed')
    || ',' || (select string_agg(stock::text, ',' order by id) from public.products where id in ('$two', '$three'))")"

# Staff record cash while the MoMo payment for the same order arrives
for n in $(seq 20); do
  sql -c "select public.test_buy('cash-$n', array['$two']::uuid[])" >/dev/null
  sql -c "update public.orders set shipping_zone_id = 'accra-pickup' where order_number = 'cash-$n'"
done
before=$(sql -c "select stock from public.products where id = '$two'")
for n in $(seq 20); do
  sql -c "select public.record_cash_payment(id, '$staff') from public.orders where order_number = 'cash-$n'" \
    >/dev/null 2>"$work/out/cash-$n" &
  sql -c "select public.settle_order_payment('cash-$n') ->> 'outcome'" >"$work/out/momo-$n" &
done
wait
refused=$(cat "$work"/out/cash-* | grep -c 'already paid' || true)
check "cash and MoMo together: MoMo first, cash is refused" "$refused" "$(cat "$work"/out/momo-* | grep -cx settled || true)"
check "cash and MoMo together: cash first, MoMo is flagged" "$((20 - refused))" "$(cat "$work"/out/momo-* | grep -cx duplicate || true)"
check "cash and MoMo together: no other errors" 0 "$(cat "$work"/out/cash-* | grep ERROR | grep -vc 'already paid' || true)"
check "cash and MoMo together: stock taken once" "$before,20" "$(sql -c "
  select (select stock from public.products where id = '$two') || ',' || (select count(*) from public.orders
    where order_number like 'cash-%' and payment_status = 'paid' and stock_status = 'committed')")"

# Walk-in sales and restocks by signed-in staff while online orders come in for the same product
as_staff="set role authenticated; set request.jwt.claim.sub = '$staff';"
for n in $(seq 20); do
  sql -c "select public.test_buy('walkin-$n', array['$four']::uuid[])" >/dev/null 2>>"$work/out/walkin" &
  sql -c "$as_staff" -c "select public.record_inventory_movement('$four', 'walk_in_sale', 2)" >/dev/null 2>>"$work/out/walkin" &
  sql -c "$as_staff" -c "select public.record_inventory_movement('$four', 'restock', 1)" >/dev/null 2>>"$work/out/walkin" &
done
wait
check "orders with walk-in sales and restocks: no errors" "" "$(cat "$work/out/walkin")"
check "orders with walk-in sales and restocks: 100 - 20 - 40 + 20" 60 "$(sql -c "select stock from public.products where id = '$four'")"
check "orders with walk-in sales and restocks: 40 log entries" 40 "$(sql -c "select count(*) from public.admin_audit_logs where target_id = '$four'")"

entry=$(sql -c "select id from public.inventory_movements where movement_type = 'walk_in_sale' limit 1")
for n in $(seq 10); do
  sql -c "$as_staff" -c "select public.undo_inventory_movement('$entry')" >/dev/null 2>"$work/out/undo-$n" &
done
wait
check "10 people undo one sale: reversed once" 62 "$(sql -c "select stock from public.products where id = '$four'")"
