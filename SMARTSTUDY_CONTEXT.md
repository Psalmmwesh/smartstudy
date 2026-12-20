# SmartStudy — Project Context

> Living handover document for future developers and AI assistants. Read before proposing or making changes.
>
> **Last checked against GitHub `main`: 20 December 2026.** This document can become stale. Always verify the live repository and database before relying on it.

## 1. Project overview

SmartStudy is a university study and revision web application. Students sign in, browse university courses and units, enrol in units, watch lesson episodes, and track learning progress. Longer-term plans include past papers, revision resources, personal study tools, and an AI Examiner.

- Live site: https://softwarestudy.netlify.app/
- Repository: https://github.com/Psalmmwesh/smartstudy
- Branch inspected: `main`
- Frontend: React 19, TypeScript, Vite, Tailwind CSS 4, React Router 8
- Backend/data: Supabase (PostgreSQL, Auth, Storage, RLS)
- Client library: `@supabase/supabase-js` v2
- Hosting: Netlify (as supplied by the owner)

**This is an existing application, not a request to rebuild it.** Preserve the current design, routes, navigation, authentication, integrations, and working behaviour. Prefer small, isolated, backward-compatible improvements.

## 2. Mandatory instructions for AI coding assistants

1. Inspect the latest source and relevant database definitions before proposing or editing anything. This document is a guide, not a substitute for current source.
2. Do not rebuild, replace the stack, redesign wholesale, or refactor unrelated code.
3. Identify the smallest set of files and database objects needed. Explain the proposed changes before consequential work.
4. Distinguish implemented features from placeholders and plans. Never claim a feature exists merely because a route, type, or table exists.
5. Never invent tables, columns, RPCs, environment variables, functions, deployment configuration, or test results.
6. Keep service-role keys, database passwords, AI-provider keys, and other privileged credentials out of frontend code, committed files, logs, and client-visible variables.
7. Never weaken RLS or authorization to make a feature work. Apply least privilege to new tables, RPCs, Storage objects, and server endpoints.
8. Do not run destructive SQL, change production data/auth/storage settings, deploy, push, merge, or commit application changes without the owner's explicit authorization.
9. Do not claim tests/builds passed unless they were actually run. Report changed files, SQL changes, tests and results accurately.
10. If a requirement creates a significant architectural or product decision, explain the trade-offs and ask before proceeding.

## 3. Repository architecture (verified)

Important files/directories on the inspected branch:

- `src/main.tsx`: entry point; mounts router, theme provider, auth provider, and app.
- `src/App.tsx`: application route definitions.
- `src/context/AuthContext.tsx`: Supabase auth state and account actions.
- `src/context/ThemeContext.tsx`: theme state.
- `src/lib/supabase.ts`: typed Supabase client.
- `src/types/database.ts`: TypeScript database row/client types.
- `src/components/routes/`: guest, student, and admin route guards.
- `src/components/student/`: student layout, navigation, episode/unit UI, video player, and search.
- `src/hooks/`: async data, progress sync, and unit enrolment hooks.
- `src/pages/auth/`: login, registration, verification, and password flows.
- `src/pages/app/`: student and admin pages.
- `src/lib/`: database helpers, formatting, progress, student data, video, and YouTube helpers.
- `public/_redirects`: SPA route fallback.

The inspected repository tree did not contain `netlify/functions/`, `supabase/`, or a migrations directory. Do not assume serverless functions or migration files already exist. The SQL described below was supplied separately by the owner in chat, not found as checked-in migration files.

### Package scripts and environment

- `npm run dev`: Vite development server.
- `npm run build`: `tsc --noEmit && vite build`.
- `npm run preview`: Vite preview server.

The checked-in `.env.example` contains:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Only the public/anon (publishable) key belongs in the browser. Privileged keys must remain server-side. The checked-in README is still the generic React/Vite starter README, not authoritative SmartStudy documentation.

## 4. Routes and access control (verified)

Routes in `src/App.tsx`:

- Public: `/`
- Guest-only: `/login`, `/register`, `/forgot-password`
- Auth-related: `/reset-password`, `/verified`, `/suspended`
- Signed-in app under `/app`: dashboard, unit browsing/details/learning, enrolled units, all episodes, past papers, revision materials, bookmarks, notes, progress, profile, settings.
- Admin: `/admin`

Guard behaviour:
- `GuestRoute` handles guest-only pages.
- `StudentRoute` requires a session and readable profile, blocks suspended accounts, and also allows admins into the student area.
- `AdminRoute` requires a session, readable profile, non-suspended account, and ADMIN role.
- These are frontend route guards, not the security boundary. Database RLS and server-side authorization must enforce access.

## 5. Current feature status (verified)

### Implemented in frontend

- Public landing page.
- Registration and login.
- Username-or-email login using the `resolve_login_email` Supabase RPC.
- Email verification and resend.
- Password reset and password update.
- Auth/profile loading and role/suspension-aware routing.
- Student dashboard and unit browsing.
- Unit details, published episodes, and enrolment action.
- Unit learning pages with video resources and learning-progress syncing.
- All episodes page.
- Student sidebar/navigation, responsive layout, theme toggle, and global search.
- Basic admin dashboard with counts for students, courses/programmes, units, and suspended accounts.

### Routes that are still placeholders

`src/pages/app/Phase4Pages.tsx` currently displays a “This page opens in the next release” message for:
- Past Papers
- Revision Materials
- Bookmarks
- Notes
- Study Progress
- Profile
- Settings

Some related database tables already exist, but the full user-facing workflows are not implemented in those pages. Do not describe these as finished features.

### Planned, not implemented

- Full admin content management.
- Student-facing past-paper and revision-document workflows.
- AI Examiner (section 8).
- Other proposed features remain plans until verified in source and database.

## 6. Database context supplied separately by the owner

The owner previously supplied an original Supabase schema and Migration 002. These scripts were shared in conversation and are **not checked into this repository**. This is a summary of the supplied SQL, not proof of the current live database state. Before writing SQL, obtain/inspect the authoritative current schema and migrations and compare with the live database where possible.

### Original schema tables (13)

1. `universities`
2. `courses`
3. `units`
4. `episodes`
5. `video_resources`
6. `profiles`
7. `enrolments`
8. `learning_progress`
9. `bookmarks`
10. `personal_notes`
11. `revision_documents`
12. `admin_logs`
13. `study_checklists`

Catalogue hierarchy: universities → courses → units → episodes → video resources. User-owned rows reference profiles/auth users.

### Important details from supplied SQL

- `profiles.id` references `auth.users`; roles are `STUDENT` or `ADMIN`.
- Profiles include email, full name, avatar, university, course, year of study, and timestamps.
- `revision_documents` stores unit/uploader, title/description, document type, Storage bucket/path, file size, exam year, publication status, and timestamps.
- Document types: `REVISION_NOTES` and `PAST_PAPER`.
- Private PDF buckets: `revision-docs` and `past-papers` (10 MB limit in supplied schema); public `thumbnails` bucket for images.
- Videos are external YouTube IDs or HTTPS URLs; video files are not stored in Supabase.
- Supplied SQL enables RLS and defines published-catalogue, admin, and owner policies.
- Helpers/triggers include `public.is_admin()`, updated-at triggers, a new-user profile trigger, and a role-escalation guard.
- `admin_logs` is described as append-only for API users.

### Migration 002 (supplied separately)

- Adds `profiles.username`: unique, lowercase letters/digits/underscore, 3–20 characters.
- Adds `profiles.semester` (1–4) and `profiles.is_suspended` (default false).
- Updates signup profile creation to validate metadata and always assign STUDENT.
- Strengthens non-admin protection for role and suspension changes.
- Adds `resolve_login_email(identifier)` and `is_username_available(p_username)` RPCs.
- Adds `unit_enrolments`, unique per user/unit, with owner/admin RLS.
- Grants anonymous read-only access to selected active/published university/course/unit catalogue data.

### Security concern to review

The supplied `resolve_login_email(identifier)` RPC is callable by anonymous users and returns the email associated with a username. This may enable username-to-email enumeration. Review whether this disclosure is intended and whether a safer login-resolution design is appropriate. Do not silently break the login flow: `src/context/AuthContext.tsx` currently calls this RPC.

### Other SQL supplied

- Seed SQL creates Kirinyaga University (KyU), South Eastern Kenya University (SEKU), and JKUAT, with BSC-SE, BSC-CS, and BIT course combinations.
- An admin-promotion statement was supplied as a manual SQL Editor operation. It is not a migration and must never be run automatically.
- An SQA content seed inserts SPE 2301 (Software Quality Assurance), an introductory episode, and a YouTube resource. It selects BSC-SE with an unscoped `LIMIT 1`, which is ambiguous because BSC-SE exists under multiple universities. Its YouTube ID `dQw4w9WgXcQ` is Rick Astley's music video, not a lesson. **Do not run this seed as-is.** Scope the course to the intended university, replace the video ID, and make episode/video inserts safely re-runnable.

### TypeScript/database alignment

`src/types/database.ts` includes row types for catalogue tables, profiles, enrolments, progress, bookmarks, notes, revision documents, admin logs, checklists, and unit enrolments. Keep these types aligned with the real database after every schema change. TypeScript definitions do not prove that the live database matches.

## 7. Content and learning model

Intended hierarchy:

**University → Course/Programme → Unit → Episode → Video resource(s).**

Students browse the catalogue, open a unit, enrol, and access learning episodes. Respect publication state and existing RLS rules.

For document workflows, reuse `revision_documents` and the existing `revision-docs` / `past-papers` buckets. Do not create duplicate document tables or buckets without first demonstrating that the existing system cannot meet the requirement.

## 8. AI Examiner — agreed direction (planned)

The owner selected:
- Past-paper source: admins upload PDF past papers.
- Exam mode: full timed examination.
- Grading: lecturer-style grading with partial credit and explanations.

### Intended workflow

1. Admin selects a unit and uploads one or more past-paper PDFs with metadata such as academic year/semester, duration, and total marks.
2. A secure processing service extracts and analyses questions, topics, marks, difficulty, and recurring patterns.
3. The system generates original practice exams inspired by past-paper patterns, rather than simply reproducing entire papers.
4. Every generated question has a model answer and explicit marking rubric stored before the exam becomes available.
5. Student sits a full timed exam. Deadline and timer are server-controlled and survive refreshes.
6. Answers autosave; students can navigate questions and see answered/unanswered status. Submission and deadline auto-submission are supported.
7. After submission, the marking service grades against the stored rubric, awards partial marks, explains correct/missing/incorrect points, and provides model answers and feedback.
8. Results show marks, percentage, configured grade, per-question feedback, strengths/weaknesses, and study recommendations. Ambiguous answers may be flagged for human review.

### Integrity and security requirements

- Never expose model answers or rubrics before submission.
- Never trust client-calculated marks, client-only timers, or client-submitted deadlines.
- Enforce permissions and deadlines server-side.
- Protect papers, attempts, answers, rubrics, and results with strict RLS and server authorization.
- Persist generated questions/rubrics before students can start.
- Keep AI provider keys and privileged Supabase credentials server-side.
- Validate uploaded files and treat PDFs/extracted text as untrusted input; account for prompt injection and malicious files.
- Provide a human-review path for uncertain marking.
- AI provider/model, server-side runtime, and final backend design have not been selected. Inspect deployment capabilities and discuss before implementing.
- Retake policy (same paper versus fresh variant) is undecided.

## 9. Development and verification workflow

Before a task:
1. Read this document and fetch the latest relevant source from the target branch.
2. Inspect relevant SQL, RLS, Storage policies, and server functions as well as frontend code.
3. Identify the smallest change set and explain risks.
4. Obtain explicit approval for production-impacting operations.

After a task:
1. Summarize changed files and database objects.
2. Report commands/tests actually run and their results.
3. Run TypeScript/build checks when the environment permits.
4. Verify security-sensitive changes for anonymous, student, and admin access.
5. Update this document when architecture, schema, feature status, or important decisions change.

## 10. Open verification items

- Confirm live Supabase schema and migration history match the SQL supplied in chat.
- Confirm Netlify build/deployment configuration and whether any server functions exist outside the inspected repository tree.
- Review username-to-email enumeration risk.
- Implement placeholder workflows incrementally, reusing existing tables and buckets.
- Decide AI Examiner retake policy.
- Select a secure server-side AI integration only after reviewing deployment options and owner preferences.

---

**Owner's standing instruction:** Preserve what already works. Make incremental changes, explain them clearly, and get permission before committing application code, deploying, or changing production database state.


## 11. Latest Claude update — repository snapshot (20 December 2026)

**Latest inspected `main` tree SHA:** `cbbe2e74deca97c5a28024246f895421fd3b7596`.

This section supersedes earlier feature-status statements in sections 5 and 10 where they conflict. It is based on a fresh inspection of the latest GitHub source. The owner separately confirmed in chat that Supabase Migration 003 has been applied.

### Student features now implemented in source

- **Past papers and revision materials:** `PastPapersPage.tsx` and `RevisionMaterialsPage.tsx` now render the shared `DocumentHub` in the appropriate document mode. The hub loads published documents, supports search and filtering by unit, tag, and year, enrolment/saved filters, document bookmarks, PDF preview, and downloads using short-lived signed Storage URLs.
- **Bookmarks:** `BookmarksPage.tsx` lists episode and document bookmarks, filters by type, opens episodes/documents, and removes saved items. `useBookmarks.ts` supports episode/document toggle operations.
- **Personal notes:** `NotesPage.tsx` supports creating, editing, searching/filtering, and deleting notes, with optional unit/episode association and video timestamp links. Dedicated `NoteEditor.tsx` and `NoteContent.tsx` components are present.
- **Study progress:** `StudyProgressPage.tsx` combines learning progress, per-unit completion summaries, study checklist management, and recent history.
- **Profile:** `ProfilePage.tsx` supports profile details, username availability checks, university/course/year/semester fields, and avatar upload/removal. Avatar upload uses a unique timestamped filename under `avatars/<user id>/`, rather than Storage upsert.
- **Settings:** `SettingsPage.tsx` supports theme switching and password changes.

### Admin features now implemented in source

- Dedicated admin layout and routes under `/admin`.
- **Overview:** `AdminHomePage.tsx` loads student/unit/episode/document counts, recent students, popular units through `admin_popular_units`, and recent admin logs.
- **Catalogue:** `AdminCatalogPage.tsx` supports university/course creation, editing, and activation/publication controls.
- **Units and episodes:** `AdminUnitsPage.tsx` and `AdminUnitPage.tsx` manage units and unit content. Unit thumbnails are supported; inspect the full detail page before assuming every episode-management requirement is complete.
- **Documents:** `AdminDocumentsPage.tsx` supports PDF upload to the correct bucket, metadata/tags, editing, publication controls, preview, and deletion of the Storage object and database row.
- **Students:** `AdminStudentsPage.tsx` supports searching/filtering students, viewing enrolment/progress details, and suspending/reactivating accounts.
- `useAdminActions.ts` wraps admin changes and records audit entries through `admin_logs`.

### Routes and architecture

- `src/App.tsx` retains its existing student route structure and imports the student pages through `Phase4Pages.tsx`, which is now a barrel re-export (not a placeholder implementation).
- Admin routes include catalogue, units, individual unit management, documents, and students.
- Shared new components include `DocumentHub`, `PdfPreviewModal`, `NoteEditor`, `NoteContent`, and `StudyChecklist`.
- `src/lib/storage.ts` centralizes document tags/types, private-bucket signed URLs, PDF download links, and public thumbnail URLs.
- `src/types/database.ts` now includes document tags, nullable episode/document bookmark targets, and unit/episode thumbnail paths.
- `package.json` retains the React 19, TypeScript, Vite, Tailwind CSS 4, React Router 8, and Supabase JS v2 stack. Build script remains `tsc --noEmit && vite build`.

### Supabase Migration 003 — owner-confirmed applied

The owner supplied Migration 003 and confirmed it was applied to the live Supabase project on 20 December 2026. It:
1. Adds `bookmarks.document_id`, permits nullable `episode_id`, and enforces exactly one bookmark target with a check constraint; adds document uniqueness/indexing.
2. Adds `revision_documents.tags text[]` with allowed values `SUPPLEMENTARY`, `SPECIAL`, and `MODEL_ANSWER`, plus a GIN index.
3. Adds `units.thumbnail_path` and `episodes.thumbnail_path`.
4. Adds authenticated owner-scoped insert/delete policies for files under `thumbnails/avatars/<auth.uid()>/`.
5. Adds authenticated-executable, admin-filtered `admin_popular_units(p_limit)`.

The migration does not add an avatar Storage UPDATE policy. Current profile upload code uses unique filenames (no upsert), and avatar replacement/removal deletes the prior file, so verify the actual Storage delete policy and behaviour rather than adding an UPDATE policy by assumption.

### Remaining verification and cautions

- The repository source was inspected, but **no local install, TypeScript check, production build, browser test, or end-to-end test was run as part of this context refresh**. Do not claim the new features are build-verified or production-tested.
- The live database was not queried again during this source refresh. Migration 003 application is recorded from the owner's confirmation; inspect live schema/RLS before any future SQL change.
- Inspect `AdminUnitPage.tsx` and admin thumbnail/storage helpers before claiming complete episode CRUD, episode thumbnail support, or reorder support.
- Review admin audit behaviour: `useAdminActions` reports when the underlying change succeeded but audit logging failed; decide whether that partial-success state is acceptable for each operation.
- Continue to preserve the owner's standing rule: do not push application changes, deploy, or mutate production database state without explicit authorization. Updating this context file is separately authorized by the owner's standing instruction.
