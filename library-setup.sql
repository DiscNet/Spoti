-- Run in the SQL editor of your Supabase project. Private user-owned media only.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('vimo-library','vimo-library',false,52428800,array['image/jpeg','image/png','image/webp','image/gif','image/avif','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/ogg','audio/webm','audio/flac','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- These policies apply to authenticated users only. Never make the bucket public.
drop policy if exists "vimo_read_own" on storage.objects;
drop policy if exists "vimo_insert_own" on storage.objects;
drop policy if exists "vimo_delete_own" on storage.objects;
create policy "vimo_read_own" on storage.objects for select to authenticated
using (bucket_id='vimo-library' and (storage.foldername(name))[1]=(select auth.uid()::text) and owner_id=(select auth.uid()::text));
create policy "vimo_insert_own" on storage.objects for insert to authenticated
with check (bucket_id='vimo-library' and (storage.foldername(name))[1]=(select auth.uid()::text) and (storage.foldername(name))[2] in ('image','audio','video') and array_length(storage.foldername(name),1)=2);
create policy "vimo_delete_own" on storage.objects for delete to authenticated
using (bucket_id='vimo-library' and (storage.foldername(name))[1]=(select auth.uid()::text) and owner_id=(select auth.uid()::text));
