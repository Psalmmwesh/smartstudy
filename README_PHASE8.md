# SmartStudy Phase 8: all study document types

Complete replacement files (copy over the repo at the same paths) plus one new migration.
Nothing here has been pushed, deployed or applied.

New: supabase/migrations/009_multi_doc_types.sql
Replaced: SMARTSTUDY_CONTEXT.md, supabase/config.toml, supabase/functions/admin-document-upload/index.ts,
src/lib/storage.ts, src/pages/admin/AdminDocumentsPage.tsx, src/components/student/PdfPreviewModal.tsx,
src/components/student/DocumentHub.tsx, src/components/student/ModuleDocumentHub.tsx,
src/components/admin/ai/ExtractTab.tsx

Deploy order (after your approval):
1. Run 009_multi_doc_types.sql in the SQL Editor (Storage global upload limit must allow 50 MB).
2. supabase functions deploy admin-document-upload --no-verify-jwt
3. Push the frontend.
