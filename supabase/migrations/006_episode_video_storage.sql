-- SmartStudy Migration 006: private MP4 storage for published learning episodes
-- Review and run once in the Supabase SQL Editor. Safe to re-run.

begin;

-- Keep lesson videos private. 50 MB matches the current document bucket upload cap;
-- the project's global Storage limit must also permit this size.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-videos', 'lesson-videos', false, 52428800, array['video/mp4']::text[])
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table public.video_resources
  add column if not exists storage_path text;

alter table public.video_resources
  drop constraint if exists video_resources_source_type_check,
  drop constraint if exists video_source_consistent;

alter table public.video_resources
  add constraint video_resources_source_type_check
    check (source_type = any (array['YOUTUBE'::text, 'EXTERNAL_URL'::text, 'STORAGE'::text])),
  add constraint video_source_consistent
    check (
      (source_type = 'YOUTUBE' and youtube_video_id is not null and external_url is null and storage_path is null)
      or
      (source_type = 'EXTERNAL_URL' and youtube_video_id is null and external_url is not null and storage_path is null)
      or
      (source_type = 'STORAGE' and youtube_video_id is null and external_url is null and storage_path is not null)
    );

-- Remove/recreate only this feature's policies so the migration is re-runnable.
drop policy if exists "smartstudy lesson video read" on storage.objects;
drop policy if exists "smartstudy lesson video admin insert" on storage.objects;
drop policy if exists "smartstudy lesson video admin update" on storage.objects;
drop policy if exists "smartstudy lesson video admin delete" on storage.objects;

-- Admins can manage objects. Students can read only videos attached to published
-- episodes in published units for which they have an active unit_enrolments row.
create policy "smartstudy lesson video read"
on storage.objects for select
to authenticated
using (
  bucket_id = 'lesson-videos'
  and (
    (select public.is_admin())
    or exists (
      select 1
      from public.video_resources vr
      join public.episodes e on e.id = vr.episode_id
      join public.units u on u.id = e.unit_id
      join public.unit_enrolments ue on ue.unit_id = u.id
      where vr.source_type = 'STORAGE'
        and vr.storage_path = objects.name
        and vr.is_published = true
        and e.is_published = true
        and u.is_published = true
        and ue.user_id = (select auth.uid())
    )
  )
);

create policy "smartstudy lesson video admin insert"
on storage.objects for insert
to authenticated
with check (bucket_id = 'lesson-videos' and (select public.is_admin()));

create policy "smartstudy lesson video admin update"
on storage.objects for update
to authenticated
using (bucket_id = 'lesson-videos' and (select public.is_admin()))
with check (bucket_id = 'lesson-videos' and (select public.is_admin()));

create policy "smartstudy lesson video admin delete"
on storage.objects for delete
to authenticated
using (bucket_id = 'lesson-videos' and (select public.is_admin()));

commit;
