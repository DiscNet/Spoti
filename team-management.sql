-- Run once in Supabase SQL Editor. Does not modify existing users.
begin;
create table if not exists public.vimo_team_collaborators (
 user_id uuid primary key references auth.users(id) on delete cascade,
 public_id uuid not null unique default gen_random_uuid(),
 created_at timestamptz not null default now(),
 added_by uuid
);
alter table public.vimo_team_collaborators enable row level security;
revoke all on public.vimo_team_collaborators from public, anon, authenticated, service_role;
create or replace function public.vimo_team_directory(p_query text)
returns table(user_id uuid, username text, nickname text)
language sql stable security definer set search_path = '' as $$
 select v.user_id,v.username,
 case when u.raw_user_meta_data->>'vimo_team_public'='yes'
 then left(nullif(trim(u.raw_user_meta_data->>'vimo_display_name'),''),48) end
 from public.vimo_usernames v join auth.users u on u.id=v.user_id
 where char_length(trim(coalesce(p_query,''))) between 2 and 48
 and (strpos(lower(v.username),lower(trim(p_query)))>0
 or (u.raw_user_meta_data->>'vimo_team_public'='yes'
 and strpos(lower(coalesce(u.raw_user_meta_data->>'vimo_display_name','')),lower(trim(p_query)))>0))
 order by (lower(v.username)=lower(trim(p_query))) desc,v.username limit 20
$$;
revoke all on function public.vimo_team_directory(text) from public, anon, authenticated;
grant execute on function public.vimo_team_directory(text) to service_role;
create or replace function public.vimo_team_list()
returns table(user_id uuid, public_id uuid, username text, nickname text)
language sql stable security definer set search_path = '' as $$
 select c.user_id,c.public_id,v.username,
 case when u.raw_user_meta_data->>'vimo_team_public'='yes'
 then left(nullif(trim(u.raw_user_meta_data->>'vimo_display_name'),''),48) end
 from public.vimo_team_collaborators c
 join public.vimo_usernames v on v.user_id=c.user_id
 join auth.users u on u.id=c.user_id
 order by c.created_at,c.public_id limit 16
$$;
revoke all on function public.vimo_team_list() from public, anon, authenticated;
grant execute on function public.vimo_team_list() to service_role;
create or replace function public.vimo_team_change(p_user_id uuid,p_add boolean,p_actor uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
 if p_user_id is null or p_add is null or p_actor is null then return 'invalid'; end if;
 lock table public.vimo_team_collaborators in share row exclusive mode;
 if not p_add then
  delete from public.vimo_team_collaborators where user_id=p_user_id;
  return 'removed';
 end if;
 if not exists(select 1 from public.vimo_usernames where user_id=p_user_id) then return 'missing'; end if;
 if exists(select 1 from public.vimo_team_collaborators where user_id=p_user_id) then return 'already'; end if;
 if (select count(*) from public.vimo_team_collaborators)>=16 then return 'full'; end if;
 insert into public.vimo_team_collaborators(user_id,added_by) values(p_user_id,p_actor);
 return 'added';
end;
$$;
revoke all on function public.vimo_team_change(uuid,boolean,uuid) from public, anon, authenticated;
grant execute on function public.vimo_team_change(uuid,boolean,uuid) to service_role;
commit;
