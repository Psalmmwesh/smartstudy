-- SmartStudy Migration 008: direct MP4 episode video upload (Phase 7)
-- Additive and safe to re-run. Review, then run once in the Supabase SQL Editor.
--
-- Adds source type MP4_STORAGE to video_resources, a private `episode-videos` bucket,
-- and storage policies:
--   * only admins can insert / update / delete objects in the bucket
--   * signed-in, non-suspended users can read (to create signed playback URLs) only
--     objects that belong to published video resources, in published episodes,
--     in published units
--
-- This supersedes the older, unused 006_episode_video_storage.sql draft
-- (bucket `lesson-videos`, source type `STORAGE`). It works whether or not that file
-- was ever applied. It stops with a clear error if any row already uses `STORAGE`.

begin;

-- 1. Private bucket ---------------------------------------------------------------
-- The project's global Storage upload limit must also allow 50 MB
-- (Dashboard > Storage > Settings).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('episode-videos', 'episode-videos', false, 52428800, array['video/mp4']::text[])
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- 2. video_resources --------------------------------------------------------------
alter table public.video_resources
  add column if not exists storage_path text;

do $$
begin
  if exists (select 1 from public.video_resources where source_type = 'STORAGE') then
    raise exception
      'video_resources has rows with source_type STORAGE (from the old 006 draft). Migrate or remove them before running 008.';
  end if;
end
$$;

alter table public.video_resources
  drop constraint if exists video_resources_source_type_check,
  drop constraint if exists video_source_consistent;

alter table public.video_resources
  add constraint video_resources_source_type_check
    check (source_type = any (array['YOUTUBE'::text, 'EXTERNAL_URL'::text, 'MP4_STORAGE'::text])),
  add constraint video_source_consistent
    check (
      (source_type = 'YOUTUBE'
        and youtube_video_id is not null and external_url is null and storage_path is null)
      or
      (source_type = 'EXTERNAL_URL'
        and external_url is not null and youtube_video_id is null and storage_path is null)
      or
      (source_type = 'MP4_STORAGE'
        and storage_path is not null and length(storage_path) between 1 and 500
        and youtube_video_id is null and external_url is null)
    );

-- Each stored file is used by at most one video resource.
create unique index if not exists idx_video_resources_storage_path
  on public.video_resources (storage_path)
  where storage_path is not null;

-- Note: embed_url is a generated column (YouTube embed, else external_url), so it is
-- NULL for MP4_STORAGE rows. The app never reads it for uploaded files.

-- 3. Storage policies -------------------------------------------------------------
-- Drop the old draft's policies if they exist (the empty `lesson-videos` bucket itself
-- cannot be deleted with SQL; remove it in Dashboard > Storage if it was created).
drop policy if exists "smartstudy lesson video read" on storage.objects;
drop policy if exists "smartstudy lesson video admin insert" on storage.objects;
drop policy if exists "smartstudy lesson video admin update" on storage.objects;
drop policy if exists "smartstudy lesson video admin delete" on storage.objects;

drop policy if exists "smartstudy episode video read" on storage.objects;
drop policy if exists "smartstudy episode video admin insert" on storage.objects;
drop policy if exists "smartstudy episode video admin update" on storage.objects;
drop policy if exists "smartstudy episode video admin delete" on storage.objects;

create policy "smartstudy episode video admin insert"
on storage.objects for insert
to authenticated
with check (bucket_id = 'episode-videos' and (select public.is_admin()));

create policy "smartstudy episode video admin update"
on storage.objects for update
to authenticated
using (bucket_id = 'episode-videos' and (select public.is_admin()))
with check (bucket_id = 'episode-videos' and (select public.is_admin()));

create policy "smartstudy episode video admin delete"
on storage.objects for delete
to authenticated
using (bucket_id = 'episode-videos' and (select public.is_admin()));

create policy "smartstudy episode video read"
on storage.objects for select
to authenticated
using (
  bucket_id = 'episode-videos'
  and (
    (select public.is_admin())
    or (
      exists (
        select 1
        from public.profiles p
        where p.id = (select auth.uid())
          and p.is_suspended = false
      )
      and exists (
        select 1
        from public.video_resources vr
        join public.episodes e on e.id = vr.episode_id
        join public.units u on u.id = e.unit_id
        where vr.source_type = 'MP4_STORAGE'
          and vr.storage_path = objects.name
          and vr.is_published = true
          and e.is_published = true
          and u.is_published = true
      )
    )
  )
);

commit;
