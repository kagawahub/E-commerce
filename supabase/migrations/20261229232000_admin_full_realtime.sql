-- Enable Supabase Realtime postgres_changes on every table used by the Admin Portal
-- and customer order-status notifications so all sections update instantaneously.

do $$
declare
  tbl text;
  tables text[] := array[
    'orders',
    'products',
    'flash_sale_config',
    'flash_sale_items',
    'inventory_movements',
    'newsletter_subscribers',
    'admin_audit_logs',
    'admin_users',
    'site_settings',
    'customer_notifications'
  ];
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;

  foreach tbl in array tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$$;
