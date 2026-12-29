-- Fresh Arrivals newsletter subscribers list.
-- Private to staff (Owner / Manager) via RLS; public signups go through the `newsletter` Edge Function.

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(trim(email)) and position('@' in email) > 1),
  created_at timestamptz not null default now()
);

create index if not exists idx_newsletter_subscribers_created
  on public.newsletter_subscribers (created_at desc);

alter table public.newsletter_subscribers enable row level security;

drop policy if exists "Staff can view newsletter subscribers" on public.newsletter_subscribers;
create policy "Staff can view newsletter subscribers"
  on public.newsletter_subscribers for select
  using (exists (select 1 from public.admin_users where user_id = auth.uid()));

drop policy if exists "Staff can delete newsletter subscribers" on public.newsletter_subscribers;
create policy "Staff can delete newsletter subscribers"
  on public.newsletter_subscribers for delete
  using (exists (select 1 from public.admin_users where user_id = auth.uid()));
