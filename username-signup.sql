-- Execute after library-setup.sql and username-setup.sql.
-- Registration quotas: hashed client identity only, no raw IP or passwords.
begin;
create table if not exists public.vimo_signup_limits (
 bucket text not null,
 window_start timestamptz not null,
 attempts integer not null default 0 check(attempts >= 0),
 primary key (bucket, window_start)
);
alter table public.vimo_signup_limits enable row level security;
revoke all on public.vimo_signup_limits from public, anon, authenticated;
grant select,insert,update,delete on public.vimo_signup_limits to service_role;
grant select on public.vimo_usernames to service_role;
create or replace function public.vimo_signup_gate(p_client text,p_username text) returns text
language plpgsql security invoker set search_path = '' as $$
declare
 h timestamptz := date_trunc('hour',now());
 d timestamptz := date_trunc('day',now());
 client_count integer;
 hourly_count integer;
 daily_count integer;
begin
 if p_client is null or p_client !~ '^[a-f0-9]{64}$' or p_username is null or p_username !~ '^[a-z0-9_]{3,24}$' then return 'invalid'; end if;
 if not exists (select 1 from pg_catalog.pg_trigger where tgrelid='auth.users'::regclass and tgname='vimo_register_username' and tgenabled in ('O','A')) then return 'configuration'; end if;
 -- Serialize the very short quota check, including concurrent serverless invocations.
 perform pg_catalog.pg_advisory_xact_lock(750139281);
 delete from public.vimo_signup_limits where window_start < now()-interval '2 days';
 select attempts into client_count from public.vimo_signup_limits where bucket='ip:'||p_client and window_start=h;
 select attempts into hourly_count from public.vimo_signup_limits where bucket='global:hour' and window_start=h;
 select attempts into daily_count from public.vimo_signup_limits where bucket='global:day' and window_start=d;
 if coalesce(client_count,0)>=5 or coalesce(hourly_count,0)>=60 or coalesce(daily_count,0)>=250 then return 'limited'; end if;
 insert into public.vimo_signup_limits(bucket,window_start,attempts)
 values ('ip:'||p_client,h,1),('global:hour',h,1),('global:day',d,1)
 on conflict(bucket,window_start) do update set attempts=public.vimo_signup_limits.attempts+1;
 if exists(select 1 from public.vimo_usernames where username=p_username) then return 'taken'; end if;
 return 'allowed';
end;
$$;
revoke all on function public.vimo_signup_gate(text,text) from public,anon,authenticated;
grant execute on function public.vimo_signup_gate(text,text) to service_role;
commit;
