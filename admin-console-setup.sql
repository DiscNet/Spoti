begin;
alter table public.vimo_api_keys add column if not exists suspended boolean not null default false;
create table if not exists public.vimo_admin_api_blocks(user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.vimo_admin_features(feature text primary key, enabled boolean not null default true);
insert into public.vimo_admin_features(feature) values ('spotify'),('youtube'),('instagram'),('tiktok'),('pinterest'),('shazam'),('media-search'),('ai'),('brat') on conflict do nothing;
create table if not exists public.vimo_admin_audit(id bigint generated always as identity primary key,actor uuid not null, action text not null,target text not null, enabled boolean not null,created_at timestamptz not null default now());
alter table public.vimo_admin_api_blocks enable row level security;
alter table public.vimo_admin_features enable row level security;
alter table public.vimo_admin_audit enable row level security;
revoke all on public.vimo_admin_api_blocks,public.vimo_admin_features,public.vimo_admin_audit from public,anon,authenticated,service_role;
create or replace function public.vimo_api_key_use(p_hash text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return false; end if;
 update public.vimo_api_keys k set requests=requests+1,last_used_at=now() where key_hash=p_hash and not suspended and not exists(select 1 from public.vimo_admin_api_blocks b where b.user_id=k.user_id);
 return found;
end;$$;
create or replace function public.vimo_admin_feature_enabled(p_feature text) returns boolean language sql stable security definer set search_path='' as $$ select coalesce((select enabled from public.vimo_admin_features where feature=p_feature),false) $$;
create or replace function public.vimo_admin_console(p_action text,p_actor uuid,p_target text default null,p_enabled boolean default null,p_query text default '',p_page integer default 0) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; q text:=left(coalesce(p_query,''),48); off integer:=least(greatest(coalesce(p_page,0),0),10000)*25; n bigint; target_id uuid;
begin
 if p_actor is null or not exists(select 1 from auth.users where id=p_actor) then return jsonb_build_object('status','invalid'); end if;
 if p_action='summary' then
 return jsonb_build_object('status','ok','users',(select count(*) from auth.users),'keys',(select count(*) from public.vimo_api_keys),'suspended',(select count(*) from public.vimo_api_keys where suspended),'requests',(select coalesce(sum(requests),0) from public.vimo_api_keys),'blocked',(select count(*) from public.vimo_admin_api_blocks));
 elsif p_action='users' then
 select count(*) into n from auth.users u left join public.vimo_usernames v on v.user_id=u.id where q='' or strpos(lower(coalesce(v.username,'')),lower(q))>0;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from (select u.id,coalesce(v.username,'Sem apelido') username,u.created_at,(select count(*) from public.vimo_api_keys k where k.user_id=u.id) keys,exists(select 1 from public.vimo_admin_api_blocks b where b.user_id=u.id) blocked from auth.users u left join public.vimo_usernames v on v.user_id=u.id where q='' or strpos(lower(coalesce(v.username,'')),lower(q))>0 order by u.created_at desc,u.id limit 25 offset off)t;
 elsif p_action='keys' then
 select count(*) into n from public.vimo_api_keys k left join public.vimo_usernames v on v.user_id=k.user_id where q='' or strpos(lower(k.key_prefix||' '||k.name||' '||coalesce(v.username,'')),lower(q))>0;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from (select k.id,k.name,k.key_prefix prefix,coalesce(v.username,'Sem apelido') username,k.created_at,k.last_used_at,k.requests,k.suspended,exists(select 1 from public.vimo_admin_api_blocks b where b.user_id=k.user_id) owner_blocked from public.vimo_api_keys k left join public.vimo_usernames v on v.user_id=k.user_id where q='' or strpos(lower(k.key_prefix||' '||k.name||' '||coalesce(v.username,'')),lower(q))>0 order by k.created_at desc,k.id limit 25 offset off)t;
 elsif p_action='features' then
 select jsonb_agg(to_jsonb(t)) into result from (select feature,enabled from public.vimo_admin_features order by feature)t; n:=jsonb_array_length(result);
 elsif p_action='audit' then
 select count(*) into n from public.vimo_admin_audit;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from (select a.action,a.target,a.enabled,a.created_at,coalesce(v.username,'Administrador') actor from public.vimo_admin_audit a left join public.vimo_usernames v on v.user_id=a.actor order by a.id desc limit 25 offset off)t;
 elsif p_action in ('key-set','user-set','feature-set') then
 if p_enabled is null or p_target is null then return jsonb_build_object('status','invalid');end if;
 if p_action='feature-set' then update public.vimo_admin_features set enabled=p_enabled where feature=p_target; if not found then return jsonb_build_object('status','missing');end if;
 else
 if p_target !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('status','invalid');end if; target_id:=p_target::uuid;
 if p_action='key-set' then update public.vimo_api_keys set suspended=not p_enabled where id=target_id; if not found then return jsonb_build_object('status','missing');end if;
 else
 if target_id=p_actor or not exists(select 1 from auth.users where id=target_id) then return jsonb_build_object('status','invalid');end if;
 if p_enabled then delete from public.vimo_admin_api_blocks where user_id=target_id;else insert into public.vimo_admin_api_blocks(user_id) values(target_id) on conflict do nothing;end if;
 end if;end if;
 insert into public.vimo_admin_audit(actor,action,target,enabled) values(p_actor,p_action,p_target,p_enabled);
 return jsonb_build_object('status','ok');
 else return jsonb_build_object('status','invalid');end if;
 return jsonb_build_object('status','ok','rows',coalesce(result,'[]'::jsonb),'total',n);
end;$$;
revoke all on function public.vimo_admin_console(text,uuid,text,boolean,text,integer),public.vimo_admin_feature_enabled(text),public.vimo_api_key_use(text) from public,anon,authenticated;
grant execute on function public.vimo_admin_console(text,uuid,text,boolean,text,integer),public.vimo_admin_feature_enabled(text),public.vimo_api_key_use(text) to service_role;
commit;
notify pgrst,'reload schema';