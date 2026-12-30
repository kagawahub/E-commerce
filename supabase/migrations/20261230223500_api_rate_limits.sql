-- Persistent, atomic API rate-limiting store for Supabase Edge Functions.
-- Strictly inaccessible to anon/authenticated clients; used only via service_role.

create table if not exists public.api_rate_limits (
  bucket text primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 1 check (request_count >= 0)
);

alter table public.api_rate_limits enable row level security;

-- Lock down direct table access completely (service_role bypasses RLS).
revoke all on table public.api_rate_limits from public, anon, authenticated;

create or replace function public.check_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_window interval := make_interval(secs => greatest(p_window_seconds, 1));
  v_row public.api_rate_limits%rowtype;
  v_retry_after integer;
begin
  if p_bucket is null or length(trim(p_bucket)) = 0 or p_limit <= 0 then
    return jsonb_build_object('allowed', true, 'remaining', p_limit, 'retry_after_seconds', 0);
  end if;

  insert into public.api_rate_limits (bucket, window_started_at, request_count)
  values (p_bucket, v_now, 1)
  on conflict (bucket) do update
    set
      window_started_at = case
        when api_rate_limits.window_started_at + v_window <= v_now then v_now
        else api_rate_limits.window_started_at
      end,
      request_count = case
        when api_rate_limits.window_started_at + v_window <= v_now then 1
        else api_rate_limits.request_count + 1
      end
  returning * into v_row;

  if v_row.request_count > p_limit then
    v_retry_after := greatest(
      1,
      ceil(extract(epoch from ((v_row.window_started_at + v_window) - v_now)))::integer
    );
    return jsonb_build_object(
      'allowed', false,
      'remaining', 0,
      'retry_after_seconds', v_retry_after
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'remaining', greatest(0, p_limit - v_row.request_count),
    'retry_after_seconds', 0
  );
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
