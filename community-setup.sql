-- The usage-based community podium was retired in favor of public curated team credits.
-- Do not run the original setup migration. If it was applied, run the following to
-- revoke public/account access to its functions. Existing rows are left intact;
-- no user data is deleted by this migration.
begin;
do $$
begin
 if to_regprocedure('public.vimo_community_settings()') is not null then execute 'revoke all on function public.vimo_community_settings() from public, anon, authenticated'; end if;
 if to_regprocedure('public.vimo_community_set(boolean,text)') is not null then execute 'revoke all on function public.vimo_community_set(boolean,text) from public, anon, authenticated'; end if;
 if to_regprocedure('public.vimo_community_touch()') is not null then execute 'revoke all on function public.vimo_community_touch() from public, anon, authenticated'; end if;
 if to_regprocedure('public.vimo_community_board()') is not null then execute 'revoke all on function public.vimo_community_board() from public, anon, authenticated'; end if;
end $$;
commit;
