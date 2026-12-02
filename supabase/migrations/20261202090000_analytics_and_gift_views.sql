-- ToolPilot: commercial analytics excluding QA events.
-- Gift request view is created with its final schema in 20261202120000_private_gift_delivery.sql.
create or replace view public.toolpilot_commercial_events with (security_invoker=true) as
select *
from public.toolpilot_events
where coalesce(source, '') not like 'test\_%' escape '\'
  and coalesce(target, '') not like 'test:%';

revoke all on public.toolpilot_commercial_events from public, anon, authenticated;
grant select on public.toolpilot_commercial_events to service_role;

do $verify$
begin
  if has_table_privilege('anon', 'public.toolpilot_commercial_events', 'SELECT')
     or has_table_privilege('authenticated', 'public.toolpilot_commercial_events', 'SELECT') then
    raise exception 'SECURITY FAIL: public.toolpilot_commercial_events exposed to anon or authenticated';
  end if;
  if not has_table_privilege('service_role', 'public.toolpilot_commercial_events', 'SELECT') then
    raise exception 'PRIVILEGE FAIL: service_role missing SELECT on commercial view';
  end if;
end $verify$;
