-- Apply after username-setup.sql. The account UUID and files never change.
begin;
create or replace function public.vimo_rename_username(p_username text)
returns text language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); n text:=lower(trim(p_username)); old_name text;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if n is null or n !~ '^[a-z0-9_]{3,24}$' then return 'invalid'; end if;
 select username into old_name from public.vimo_usernames where user_id=uid for update;
 if not found then return 'missing'; end if;
 if n=old_name then return 'unchanged'; end if;
 begin
  update public.vimo_usernames set username=n where user_id=uid;
 exception when unique_violation then return 'taken';
 end;
 return 'updated';
end;
$$;
revoke all on function public.vimo_rename_username(text) from public,anon,authenticated;
grant execute on function public.vimo_rename_username(text) to authenticated;
commit;
