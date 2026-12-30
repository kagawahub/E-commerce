-- Enable Supabase Realtime postgres_changes on public.orders so /admin updates instantaneously.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'orders'
    )
  then
    alter publication supabase_realtime add table public.orders;
  end if;
end;
$$;
