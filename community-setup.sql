-- Community ranking: opt-in, public nickname only, one point per UTC day.
-- Run after username-setup.sql. No existing profile or storage data is made public.
begin;
create table if not exists public.vimo_community_profiles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 alias text not null check(char_length(alias) between 3 and 32),
 enabled boolean not null default false
);
create unique index if not exists vimo_community_alias_unique on public.vimo_community_profiles(lower(alias)) where enabled;
create table if not exists public.vimo_community_days(
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 primary key(user_id,day)
);
create table if not exists public.vimo_community_owner(
 singleton boolean primary key default true check(singleton),
 user_id uuid not null references auth.users(id) on delete cascade
);
alter table public.vimo_community_profiles enable row level security;
alter table public.vimo_community_days enable row level security;
alter table public.vimo_community_owner enable row level security;
revoke all on public.vimo_community_profiles,public.vimo_community_days,public.vimo_community_owner from public,anon,authenticated;

create or replace function public.vimo_community_settings()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('enabled',p.enabled,'alias',p.alias) from public.vimo_community_profiles p where p.user_id=auth.uid()),jsonb_build_object('enabled',false,'alias',''))
$$;
create or replace function public.vimo_community_set(p_enabled boolean,p_alias text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); n text:=trim(coalesce(p_alias,''));
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.vimo_usernames where user_id=uid) then raise exception 'Account required'; end if;
 if p_enabled is true then
  if char_length(n)<3 or char_length(n)>32 or n !~ '^[[:alnum:] _.-]+$' then raise exception 'Invalid public nickname'; end if;
  insert into public.vimo_community_profiles(user_id,alias,enabled) values(uid,n,true)
  on conflict(user_id) do update set alias=excluded.alias,enabled=true;
 else
  delete from public.vimo_community_profiles where user_id=uid;
  delete from public.vimo_community_days where user_id=uid;
 end if;
 return public.vimo_community_settings();
end
$$;
create or replace function public.vimo_community_touch()
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); today date:=(now() at time zone 'UTC')::date;
begin
 if uid is null then return false; end if;
 -- Serialize with settings changes to avoid keeping activity after withdrawal.
 perform 1 from public.vimo_community_profiles where user_id=uid and enabled for update;
 if not found then return false; end if;
 delete from public.vimo_community_days where user_id=uid and day<today-29;
 insert into public.vimo_community_days(user_id,day) values(uid,today) on conflict do nothing;
 return true;
end
$$;
create or replace function public.vimo_community_board()
returns jsonb language sql stable security definer set search_path='' as $$
 with recent as (
  select p.alias,count(*)::integer as points
  from public.vimo_community_profiles p join public.vimo_community_days d on d.user_id=p.user_id
  where p.enabled and d.day between (now() at time zone 'UTC')::date-29 and (now() at time zone 'UTC')::date
  and not exists(select 1 from public.vimo_community_owner o where o.user_id=p.user_id)
  group by p.user_id,p.alias order by points desc,lower(p.alias),p.alias limit 20
 )
 select jsonb_build_object(
 'owner',(select jsonb_build_object('alias',p.alias) from public.vimo_community_owner o join public.vimo_community_profiles p on p.user_id=o.user_id and p.enabled limit 1),
 'ranking',coalesce((select jsonb_agg(jsonb_build_object('alias',alias,'points',points) order by points desc,lower(alias),alias) from recent),'[]'::jsonb))
$$;
revoke all on function public.vimo_community_settings(),public.vimo_community_set(boolean,text),public.vimo_community_touch(),public.vimo_community_board() from public,anon,authenticated;
grant execute on function public.vimo_community_settings(),public.vimo_community_set(boolean,text),public.vimo_community_touch() to authenticated;
grant execute on function public.vimo_community_board() to anon,authenticated;
commit;
-- Assign the owner ONLY after confirming their actual account username in SQL editor.
-- insert into public.vimo_community_owner(singleton,user_id)
-- select true,user_id from public.vimo_usernames where username='CONFIRMED_USERNAME'
-- on conflict(singleton) do update set user_id=excluded.user_id;
-- The owner must opt in and choose a public nickname in /perfil.
