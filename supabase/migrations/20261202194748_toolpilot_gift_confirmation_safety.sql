-- ToolPilot isolated transactional-email safeguards.
alter table public.toolpilot_gift_requests add column if not exists email_sent_at timestamptz;
alter table public.toolpilot_gift_requests add column if not exists provider_message_id text;
alter table public.toolpilot_gift_requests add column if not exists download_issued_at timestamptz;
create index if not exists idx_toolpilot_gift_requests_created on public.toolpilot_gift_requests(created_at);

create or replace function public.toolpilot_reserve_gift_request(
 p_email text,p_track text,p_source text,p_locale text,p_referrer text,p_marketing boolean,p_hash text,p_test boolean
) returns uuid language plpgsql security invoker set search_path = '' as $fn$
declare v_id uuid; v_now timestamptz := now();
begin
 if p_email is null or p_email <> lower(btrim(p_email)) or length(p_email)>200
    or p_track not in ('newsletter-kit','saas-audit-kit') or p_hash !~ '^[a-f0-9]{64}$'
    or p_marketing is null or p_test is null then return null; end if;
 perform pg_catalog.pg_advisory_xact_lock(821402,1202);
 if exists(select 1 from public.toolpilot_email_suppressions where email=p_email) then return null; end if;
 -- Count all attempts, including failed and test sends. Shared Brevo daily budget: at most 100 gift attempts.
 if (select count(*) from public.toolpilot_gift_requests where created_at >= v_now - interval '24 hours') >= 100
 or (select count(*) from public.toolpilot_gift_requests where created_at >= v_now - interval '1 minute') >= 10
 or (select count(*) from public.toolpilot_gift_requests where email=p_email and created_at >= v_now - interval '1 hour') >= 3
 then return null; end if;
 insert into public.toolpilot_gift_requests(email,gift_track,source,locale,referrer,gift_consent,marketing_consent,token_hash,token_expires_at,is_test)
 values(p_email,p_track,left(coalesce(p_source,'exclusive-gift'),80),case when p_locale='es' then 'es' else 'en' end,left(coalesce(p_referrer,''),80),true,p_marketing,p_hash,v_now+interval '24 hours',p_test)
 returning id into v_id;
 return v_id;
end $fn$;
revoke all on function public.toolpilot_reserve_gift_request(text,text,text,text,text,boolean,text,boolean) from public,anon,authenticated;
grant execute on function public.toolpilot_reserve_gift_request(text,text,text,text,text,boolean,text,boolean) to service_role;

create or replace function public.toolpilot_finalize_gift_request(p_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $fn$
declare r public.toolpilot_gift_requests%rowtype; v_now timestamptz := now();
begin
 select * into r from public.toolpilot_gift_requests
 where token_hash=p_hash and token_expires_at>v_now and email_sent_at is not null and gift_consent is true for update;
 if not found or exists(select 1 from public.toolpilot_email_suppressions where email=r.email) then return false; end if;
 -- Explicit POST after a human clicks the first-party confirmation button. No marketing on GET or test.
 if r.marketing_consent and not r.is_test and not exists(select 1 from public.toolpilot_leads where email=r.email and unsubscribed is true) then
 insert into public.toolpilot_leads(email,consent,source,locale,referrer,confirmed_at)
 values(r.email,true,'gift-confirmed:'||r.gift_track,r.locale,r.referrer,v_now)
 on conflict(email,source) do update set confirmed_at=coalesce(public.toolpilot_leads.confirmed_at,excluded.confirmed_at)
 where public.toolpilot_leads.consent is true and public.toolpilot_leads.unsubscribed is not true;
 end if;
 update public.toolpilot_gift_requests set confirmed_at=coalesce(confirmed_at,v_now),download_issued_at=v_now where id=r.id;
 -- delivered_at intentionally remains untouched: issuance is not proof of completed download.
 return true;
end $fn$;
revoke all on function public.toolpilot_finalize_gift_request(text) from public,anon,authenticated;
grant execute on function public.toolpilot_finalize_gift_request(text) to service_role;

create or replace view public.toolpilot_confirmed_gift_requests with (security_invoker=true) as
select distinct on (g.email,g.gift_track) g.email,g.id as request_id,g.gift_track,g.source as gift_source,
g.locale,g.referrer,g.marketing_consent,g.confirmed_at,g.delivered_at,g.email_sent_at,g.download_issued_at
from public.toolpilot_gift_requests g where g.gift_consent is true and g.confirmed_at is not null
and g.is_test is false and g.source not like 'test\_%' escape '\'
and not exists(select 1 from public.toolpilot_email_suppressions s where s.email=g.email)
order by g.email,g.gift_track,g.confirmed_at desc,g.created_at desc;
revoke all on public.toolpilot_confirmed_gift_requests from public,anon,authenticated;
grant select on public.toolpilot_confirmed_gift_requests to service_role;
do $verify$ begin
if has_function_privilege('anon','public.toolpilot_reserve_gift_request(text,text,text,text,text,boolean,text,boolean)','EXECUTE')
or has_function_privilege('authenticated','public.toolpilot_reserve_gift_request(text,text,text,text,text,boolean,text,boolean)','EXECUTE')
or has_function_privilege('anon','public.toolpilot_finalize_gift_request(text)','EXECUTE')
or has_function_privilege('authenticated','public.toolpilot_finalize_gift_request(text)','EXECUTE')
or has_table_privilege('anon','public.toolpilot_gift_requests','SELECT')
or has_table_privilege('authenticated','public.toolpilot_confirmed_gift_requests','SELECT')
then raise exception 'ToolPilot gift security check failed'; end if;
end $verify$;