-- ToolPilot only: genuinely private gift storage bucket + automated double opt-in gift requests table.
-- Separates gift_consent (required for 1-time private delivery) from marketing_consent (strictly optional).
-- Zero public/anon/authenticated access; service_role only via Edge Functions.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'toolpilot-private-gifts',
  'toolpilot-private-gifts',
  false,
  5242880,
  array['text/html', 'application/pdf', 'text/plain', 'text/markdown']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.toolpilot_gift_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  gift_track text not null check (gift_track in ('newsletter-kit', 'saas-audit-kit')),
  source text not null,
  locale text not null default 'en',
  referrer text not null default '',
  gift_consent boolean not null check (gift_consent is true),
  marketing_consent boolean not null default false,
  token_hash text not null unique,
  token_expires_at timestamptz not null,
  confirmed_at timestamptz,
  delivered_at timestamptz,
  is_test boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_toolpilot_gift_requests_email_created
  on public.toolpilot_gift_requests (email, created_at desc);

alter table public.toolpilot_gift_requests enable row level security;
revoke all on public.toolpilot_gift_requests from public, anon, authenticated;
grant select, insert, update on public.toolpilot_gift_requests to service_role;

-- Update confirmed gift requests view to combine automated double opt-in table (excluding tests/suppressions).
create or replace view public.toolpilot_confirmed_gift_requests with (security_invoker=true) as
select distinct on (g.email, g.gift_track)
  g.email,
  g.id as request_id,
  g.gift_track,
  g.source as gift_source,
  g.locale,
  g.referrer,
  g.marketing_consent,
  g.confirmed_at,
  g.delivered_at
from public.toolpilot_gift_requests g
where g.gift_consent is true
  and g.confirmed_at is not null
  and g.is_test is false
  and g.source not like 'test\_%' escape '\'
  and not exists (
    select 1 from public.toolpilot_email_suppressions s
    where s.email = g.email
  )
order by g.email, g.gift_track, g.confirmed_at desc, g.created_at desc;

revoke all on public.toolpilot_confirmed_gift_requests from public, anon, authenticated;
grant select on public.toolpilot_confirmed_gift_requests to service_role;

do $verify_private$
begin
  if exists (select 1 from storage.buckets where id = 'toolpilot-private-gifts' and public is true) then
    raise exception 'SECURITY FAIL: toolpilot-private-gifts bucket must be private';
  end if;
  if has_table_privilege('anon', 'public.toolpilot_gift_requests', 'SELECT')
     or has_table_privilege('authenticated', 'public.toolpilot_gift_requests', 'SELECT')
     or has_table_privilege('anon', 'public.toolpilot_confirmed_gift_requests', 'SELECT')
     or has_table_privilege('authenticated', 'public.toolpilot_confirmed_gift_requests', 'SELECT') then
    raise exception 'SECURITY FAIL: private gift tables/views exposed to anon or authenticated';
  end if;
end $verify_private$;
