-- Run after library-setup.sql. Existing auth user IDs and storage paths are preserved.
begin;
create table if not exists public.vimo_usernames (
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,24}$')
);
alter table public.vimo_usernames enable row level security;
revoke all on public.vimo_usernames from public, anon, authenticated;
grant select on public.vimo_usernames to authenticated;
drop policy if exists vimo_read_username on public.vimo_usernames;
create policy vimo_read_username on public.vimo_usernames for select to authenticated using (user_id = (select auth.uid()));
create or replace function public.vimo_register_username() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n text;
begin
 n := lower(trim(new.raw_user_meta_data ->> 'vimo_username'));
 if n is not null then
  if n !~ '^[a-z0-9_]{3,24}$' then raise exception 'Invalid username'; end if;
  insert into public.vimo_usernames (user_id,username) values (new.id,n);
 end if;
 return new;
end;
$$;
revoke all on function public.vimo_register_username() from public, anon, authenticated;
drop trigger if exists vimo_register_username on auth.users;
create trigger vimo_register_username after insert on auth.users
for each row execute function public.vimo_register_username();
create or replace function public.vimo_claim_username(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n text := lower(trim(p_username)); existing text;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if n is null or n !~ '^[a-z0-9_]{3,24}$' then raise exception 'Invalid username'; end if;
 select username into existing from public.vimo_usernames where user_id=uid;
 if existing is not null then return existing; end if;
 insert into public.vimo_usernames(user_id,username) values (uid,n) on conflict (user_id) do nothing;
 select username into existing from public.vimo_usernames where user_id=uid;
 return existing;
end;
$$;
revoke all on function public.vimo_claim_username(text) from public, anon, authenticated;
grant execute on function public.vimo_claim_username(text) to authenticated;
create or replace function public.vimo_login_email(p_username text) returns text
language sql stable security definer set search_path = '' as $$
 select u.email from public.vimo_usernames v join auth.users u on u.id=v.user_id
 where v.username=lower(trim(p_username)) and u.email_confirmed_at is not null
 limit 1
$$;
revoke all on function public.vimo_login_email(text) from public, anon, authenticated;
grant execute on function public.vimo_login_email(text) to service_role;
commit;
