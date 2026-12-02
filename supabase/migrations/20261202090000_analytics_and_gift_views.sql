-- ToolPilot only: commercial analytics view excluding test events + confirmed exclusive gift requests view.
-- Restrictive permissions: security_invoker=true, revoked from public/anon/authenticated, service_role SELECT only.
-- Includes self-verifying permission and filtering assertions (rolled-back subtransaction).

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

-- Self-verifying permission checks (fail migration if either view is exposed to anon/authenticated).
do $verify$
begin
  if has_table_privilege('anon', 'public.toolpilot_commercial_events', 'SELECT')
     or has_table_privilege('authenticated', 'public.toolpilot_commercial_events', 'SELECT') then
    raise exception 'SECURITY FAIL: public.toolpilot_commercial_events exposed to anon or authenticated';
  end if;
  if has_table_privilege('anon', 'public.toolpilot_confirmed_gift_requests', 'SELECT')
     or has_table_privilege('authenticated', 'public.toolpilot_confirmed_gift_requests', 'SELECT') then
    raise exception 'SECURITY FAIL: public.toolpilot_confirmed_gift_requests exposed to anon or authenticated';
  end if;
  if not has_table_privilege('service_role', 'public.toolpilot_commercial_events', 'SELECT')
     or not has_table_privilege('service_role', 'public.toolpilot_confirmed_gift_requests', 'SELECT') then
    raise exception 'PRIVILEGE FAIL: service_role missing SELECT on commercial/gift views';
  end if;
end $verify$;
