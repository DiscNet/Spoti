-- Execute once in the Supabase SQL Editor. No existing account/storage changes.
begin;
create table if not exists public.vimo_api_keys (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(name) between 1 and 48),
 key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
 key_prefix text not null check (key_prefix ~ '^vimo_[0-9a-f]{8}$'),
 created_at timestamptz not null default now(),
 rotated_at timestamptz,
 last_used_at timestamptz,
 requests bigint not null default 0 check (requests >= 0)
);
create index if not exists vimo_api_keys_owner_idx on public.vimo_api_keys(user_id);
alter table public.vimo_api_keys enable row level security;
revoke all on public.vimo_api_keys from public, anon, authenticated, service_role;
create or replace function public.vimo_api_key_manage(p_action text,p_user uuid,p_id uuid default null,p_name text default null,p_hash text default null,p_prefix text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 k public.vimo_api_keys%rowtype;
 result jsonb;
begin
 if p_user is null or p_action not in ('list','create','rotate','rename','revoke') then
  return jsonb_build_object('status','invalid');
 end if;
 if p_action='list' then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'prefix',key_prefix,'createdAt',created_at,'rotatedAt',rotated_at,'lastUsedAt',last_used_at,'requests',requests) order by created_at desc),'[]'::jsonb)
  into result from public.vimo_api_keys where user_id=p_user;
  return jsonb_build_object('status','ok','keys',result);
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if p_action in ('create','rotate') and (p_hash is null or p_prefix is null or p_hash !~ '^[0-9a-f]{64}$' or p_prefix !~ '^vimo_[0-9a-f]{8}$') then
  return jsonb_build_object('status','invalid');
 end if;
 if p_action in ('create','rename') and (p_name is null or char_length(trim(p_name)) not between 1 and 48) then
  return jsonb_build_object('status','invalid');
 end if;
 if p_action='create' then
  if (select count(*) from public.vimo_api_keys where user_id=p_user)>=5 then
   return jsonb_build_object('status','full');
  end if;
  insert into public.vimo_api_keys(user_id,name,key_hash,key_prefix) values(p_user,trim(p_name),p_hash,p_prefix) returning * into k;
 elsif p_action='rotate' then
  update public.vimo_api_keys set key_hash=p_hash,key_prefix=p_prefix,rotated_at=now() where id=p_id and user_id=p_user returning * into k;
 elsif p_action='rename' then
  update public.vimo_api_keys set name=trim(p_name) where id=p_id and user_id=p_user returning * into k;
 elsif p_action='revoke' then
  delete from public.vimo_api_keys where id=p_id and user_id=p_user returning * into k;
 end if;
 if k.id is null then return jsonb_build_object('status','missing'); end if;
 return jsonb_build_object('status','ok','key',jsonb_build_object('id',k.id,'name',k.name,'prefix',k.key_prefix,'createdAt',k.created_at,'rotatedAt',k.rotated_at,'lastUsedAt',k.last_used_at,'requests',k.requests));
end;
$$;
revoke all on function public.vimo_api_key_manage(text,uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.vimo_api_key_manage(text,uuid,uuid,text,text,text) to service_role;
-- Atomic authentication and counting. No raw keys are stored or transmitted to the database.
create or replace function public.vimo_api_key_use(p_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return false; end if;
 update public.vimo_api_keys set requests=requests+1,last_used_at=now() where key_hash=p_hash;
 return found;
end;
$$;
revoke all on function public.vimo_api_key_use(text) from public, anon, authenticated;
grant execute on function public.vimo_api_key_use(text) to service_role;
commit;
notify pgrst, 'reload schema';
