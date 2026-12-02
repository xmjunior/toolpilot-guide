-- ToolPilot only: commercial analytics view excluding test events + confirmed exclusive gift requests view.
-- Safe, read-only views with security_invoker=true and service_role-only grants.

create or replace view public.toolpilot_commercial_events with (security_invoker=true) as
select *
from public.toolpilot_events
where coalesce(source, '') not like 'test\_%' escape '\'
  and coalesce(target, '') not like 'test:%';

revoke all on public.toolpilot_commercial_events from public, anon, authenticated;
grant select on public.toolpilot_commercial_events to service_role;

create or replace view public.toolpilot_confirmed_gift_requests with (security_invoker=true) as
select distinct on (lower(btrim(l.email)), l.source)
  lower(btrim(l.email)) as email,
  l.id as lead_id,
  l.source as gift_source,
  l.locale,
  l.referrer,
  l.confirmed_at
from public.toolpilot_leads l
where l.consent is true
  and l.confirmed_at is not null
  and l.unsubscribed is not true
  and l.source like 'exclusive-gift:%'
  and l.source not like 'test\_%' escape '\'
  and not exists (
    select 1 from public.toolpilot_leads x
    where lower(btrim(x.email)) = lower(btrim(l.email))
      and x.unsubscribed is true
  )
  and not exists (
    select 1 from public.toolpilot_email_suppressions s
    where s.email = lower(btrim(l.email))
  )
order by lower(btrim(l.email)), l.source, l.confirmed_at desc, l.id desc;

revoke all on public.toolpilot_confirmed_gift_requests from public, anon, authenticated;
grant select on public.toolpilot_confirmed_gift_requests to service_role;
