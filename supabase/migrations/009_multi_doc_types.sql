-- SmartStudy Migration 009: allow all standard study document types (Phase 8)
-- Additive and safe to re-run. Migrations 001 to 008 are already applied; do not recreate them.
-- Review, then run once in the Supabase SQL Editor.
--
-- `past-papers` and `revision-docs` stay private and keep the 50 MB limit. Only the MIME allowlist grows:
-- PDF, Word, PowerPoint, Excel, plain text, Markdown, CSV and ZIP. The admin-document-upload Edge Function
-- checks the real file signature and deletes anything that does not match its extension. Policies are
-- unchanged: only admins write, students read only objects named by a published revision_documents row.
--
-- Note: the project's global Storage upload limit must also allow 50 MB (Dashboard > Storage > Settings).

begin;

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'revision-docs')
     or not exists (select 1 from storage.buckets where id = 'past-papers') then
    raise exception 'Expected SmartStudy Storage buckets are missing; nothing was changed.';
  end if;
end
$$;

update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'text/markdown',
      'text/csv',
      'application/zip'
    ]::text[]
where id in ('revision-docs', 'past-papers');

commit;
