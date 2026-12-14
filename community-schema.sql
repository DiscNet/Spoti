begin;
create table public.vimo_social_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 nickname text not null check (nickname ~ '^[A-Za-z0-9_][A-Za-z0-9_. -]{1,31}$'),
 bio text not null default '' check (char_length(bio)<=160),
 published boolean not null default false,
 created_at timestamptz not null default now()
);
create unique index vimo_social_nickname on public.vimo_social_profiles(lower(nickname));
create table public.vimo_social_blocks (
 owner_id uuid not null references public.vimo_social_profiles(id) on delete cascade,
 blocked_id uuid not null references public.vimo_social_profiles(id) on delete cascade,
 primary key(owner_id,blocked_id), check(owner_id<>blocked_id)
);
create table public.vimo_social_contacts (
 sender uuid not null references public.vimo_social_profiles(id) on delete cascade,
 recipient uuid not null references public.vimo_social_profiles(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted')),
 created_at timestamptz not null default now(),
 primary key(sender,recipient), check(sender<>recipient)
);
create unique index vimo_social_contact_pair on public.vimo_social_contacts(least(sender,recipient),greatest(sender,recipient));
create table public.vimo_social_groups (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.vimo_social_profiles(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 60),
 created_at timestamptz not null default now()
);
create table public.vimo_social_members (
 group_id uuid not null references public.vimo_social_groups(id) on delete cascade,
 member_id uuid not null references public.vimo_social_profiles(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted')),
 primary key(group_id,member_id)
);
create index vimo_social_members_user on public.vimo_social_members(member_id,group_id);
create table public.vimo_social_messages (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.vimo_social_groups(id) on delete cascade,
 sender_id uuid not null references public.vimo_social_profiles(id) on delete cascade,
 body text not null default '' check(char_length(body)<=2000),
 attachment_path text,
 attachment_name text check(char_length(attachment_name)<=120),
 created_at timestamptz not null default now(),
 check(btrim(body)<>'' or attachment_path is not null),
 check((attachment_path is null and attachment_name is null) or (attachment_path is not null and attachment_name is not null and attachment_path ~ ('^'||group_id::text||'/'||sender_id::text||'/[0-9a-f-]{36}$')))
);
create index vimo_social_messages_group on public.vimo_social_messages(group_id,created_at desc);
create table public.vimo_social_reports (
 id uuid primary key default gen_random_uuid(),
 reporter uuid not null references auth.users(id) on delete cascade,
 message_id uuid references public.vimo_social_messages(id) on delete set null,
 reported_user uuid references public.vimo_social_profiles(id) on delete set null,
 reason text not null check(char_length(btrim(reason)) between 1 and 300),
 created_at timestamptz not null default now(),
 check(message_id is not null or reported_user is not null)
);
create schema if not exists vimo_social_private;
revoke all on schema vimo_social_private from public;
grant usage on schema vimo_social_private to authenticated;
create function vimo_social_private.blocked(other uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is null or exists(select 1 from public.vimo_social_blocks b where (b.owner_id=auth.uid() and b.blocked_id=other) or (b.blocked_id=auth.uid() and b.owner_id=other))
$$;
create function vimo_social_private.member(gid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.vimo_social_members m where m.group_id=gid and m.member_id=auth.uid() and m.status='accepted')
$$;
create function vimo_social_private.owner(gid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.vimo_social_groups g where g.id=gid and g.owner_id=auth.uid())
$$;
create function vimo_social_private.contact(other uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not vimo_social_private.blocked(other) and exists(select 1 from public.vimo_social_contacts c where c.status='accepted' and ((c.sender=auth.uid() and c.recipient=other) or (c.recipient=auth.uid() and c.sender=other)))
$$;
revoke all on all functions in schema vimo_social_private from public,anon;
grant execute on all functions in schema vimo_social_private to authenticated;
alter table public.vimo_social_profiles enable row level security;
alter table public.vimo_social_blocks enable row level security;
alter table public.vimo_social_contacts enable row level security;
alter table public.vimo_social_groups enable row level security;
alter table public.vimo_social_members enable row level security;
alter table public.vimo_social_messages enable row level security;
alter table public.vimo_social_reports enable row level security;
revoke all on public.vimo_social_profiles,public.vimo_social_blocks,public.vimo_social_contacts,public.vimo_social_groups,public.vimo_social_members,public.vimo_social_messages,public.vimo_social_reports from anon,authenticated;
grant select on public.vimo_social_profiles,public.vimo_social_blocks,public.vimo_social_contacts,public.vimo_social_groups,public.vimo_social_members,public.vimo_social_messages to authenticated;
grant insert(id,nickname,bio,published),update(nickname,bio,published) on public.vimo_social_profiles to authenticated;
grant insert(owner_id,blocked_id),delete on public.vimo_social_blocks to authenticated;
grant insert(sender,recipient),update(status),delete on public.vimo_social_contacts to authenticated;
grant insert(id,owner_id,title) on public.vimo_social_groups to authenticated;
grant insert(group_id,member_id,status),update(status),delete on public.vimo_social_members to authenticated;
grant insert(id,group_id,sender_id,body,attachment_path,attachment_name),delete on public.vimo_social_messages to authenticated;
grant insert(reporter,message_id,reported_user,reason) on public.vimo_social_reports to authenticated;
create policy social_profile_read on public.vimo_social_profiles for select to authenticated using(id=auth.uid() or (published and not vimo_social_private.blocked(id)));
create policy social_profile_insert on public.vimo_social_profiles for insert to authenticated with check(id=auth.uid());
create policy social_profile_update on public.vimo_social_profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy social_block_read on public.vimo_social_blocks for select to authenticated using(owner_id=auth.uid());
create policy social_block_insert on public.vimo_social_blocks for insert to authenticated with check(owner_id=auth.uid());
create policy social_block_delete on public.vimo_social_blocks for delete to authenticated using(owner_id=auth.uid());
create policy social_contact_read on public.vimo_social_contacts for select to authenticated using((sender=auth.uid() or recipient=auth.uid()) and not vimo_social_private.blocked(case when sender=auth.uid() then recipient else sender end));
create policy social_contact_insert on public.vimo_social_contacts for insert to authenticated with check(sender=auth.uid() and status='pending' and not vimo_social_private.blocked(recipient) and exists(select 1 from public.vimo_social_profiles p where p.id=recipient and p.published) and exists(select 1 from public.vimo_social_profiles p where p.id=auth.uid() and p.published));
create policy social_contact_accept on public.vimo_social_contacts for update to authenticated using(recipient=auth.uid() and status='pending' and not vimo_social_private.blocked(sender)) with check(recipient=auth.uid() and status='accepted' and not vimo_social_private.blocked(sender));
create policy social_contact_delete on public.vimo_social_contacts for delete to authenticated using(sender=auth.uid() or recipient=auth.uid());
create policy social_group_read on public.vimo_social_groups for select to authenticated using(owner_id=auth.uid() or exists(select 1 from public.vimo_social_members m where m.group_id=id and m.member_id=auth.uid()));
create policy social_group_insert on public.vimo_social_groups for insert to authenticated with check(owner_id=auth.uid() and exists(select 1 from public.vimo_social_profiles p where p.id=auth.uid() and p.published));
create policy social_member_read on public.vimo_social_members for select to authenticated using(member_id=auth.uid() or vimo_social_private.owner(group_id) or (status='accepted' and vimo_social_private.member(group_id)));
create policy social_member_invite on public.vimo_social_members for insert to authenticated with check(vimo_social_private.owner(group_id) and ((member_id=auth.uid() and status='accepted') or (status='pending' and vimo_social_private.contact(member_id))));
create policy social_member_accept on public.vimo_social_members for update to authenticated using(member_id=auth.uid() and status='pending') with check(member_id=auth.uid() and status='accepted');
create policy social_member_delete on public.vimo_social_members for delete to authenticated using(member_id=auth.uid() or vimo_social_private.owner(group_id));
create policy social_message_read on public.vimo_social_messages for select to authenticated using(vimo_social_private.member(group_id) and not vimo_social_private.blocked(sender_id));
create policy social_message_insert on public.vimo_social_messages for insert to authenticated with check(sender_id=auth.uid() and vimo_social_private.member(group_id));
create policy social_message_delete on public.vimo_social_messages for delete to authenticated using(sender_id=auth.uid());
create policy social_report_insert on public.vimo_social_reports for insert to authenticated with check(reporter=auth.uid() and (message_id is null or exists(select 1 from public.vimo_social_messages m where m.id=message_id)) and (reported_user is null or reported_user<>auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('vimo-chat','vimo-chat',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf','text/plain','audio/mpeg','video/mp4']);
create policy social_attachment_upload on storage.objects for insert to authenticated with check(bucket_id='vimo-chat' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}$' and (storage.foldername(name))[2]=auth.uid()::text and vimo_social_private.member(case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (storage.foldername(name))[1]::uuid else null end));
create policy social_attachment_read on storage.objects for select to authenticated using(bucket_id='vimo-chat' and ((storage.foldername(name))[2]=auth.uid()::text or exists(select 1 from public.vimo_social_messages m where m.attachment_path=name)));
create policy social_attachment_delete on storage.objects for delete to authenticated using(bucket_id='vimo-chat' and (storage.foldername(name))[2]=auth.uid()::text);
commit;