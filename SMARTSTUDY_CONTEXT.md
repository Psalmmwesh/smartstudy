# SmartStudy — Project Context

> Living handover document for future developers and AI assistants. Read before proposing or making changes.
>
> **Last checked against GitHub `main`: 21 December 2026 (see section 15).** This document can become stale. Always verify the live repository and database before relying on it.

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
- Private document buckets: `revision-docs` and `past-papers` (50 MB; PDF, Word, PowerPoint, Excel, TXT, MD, CSV and ZIP since migration 009); public `thumbnails` bucket for images.
- Videos are unlisted YouTube IDs, HTTPS URLs, or MP4 files (up to 50 MB) uploaded to the private `episode-videos` bucket (Phase 7, section 18).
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
- **Documents:** `AdminDocumentsPage.tsx` supports document upload (any type in section 19) to the correct bucket, metadata/tags, editing, publication controls, preview, and deletion of the Storage object and database row.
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


## 12. Planned AI integration — Question Bank / AI Examiner (future feature)

**Status: PLANNED — not implemented.** The owner explicitly wants AI integrated into the questions part of SmartStudy. Treat this as a planned product feature and preserve it in future development sessions; do not mistake it for an existing capability.

### Intended workflow

1. **Admin paper upload:** Admin uploads past-paper PDFs through the existing Past Papers document workflow. The system uses those papers as source material.
2. **AI question extraction and analysis:** A secure server-side AI workflow reads/extracts questions and identifies question structure, sub-questions, marks, topics, syllabus coverage, and difficulty. Extracted content should be reviewed/approved by an admin before becoming an official question-bank item where extraction is uncertain.
3. **Question bank and practice exam generation:** Store structured questions and their marks/topics. Generate original practice questions/exams based on the uploaded papers and extracted topic patterns, without simply reproducing protected papers wholesale. Keep source-paper references for provenance.
4. **Student exam experience:** Students can start a full timed exam, answer questions, navigate between questions, and submit. The server must enforce the exam deadline and submission state; do not rely on a client-side timer as the authority.
5. **AI marking:** Use the selected grading approach: lecturer-style marking with clear feedback and partial credit, based on a stored marking rubric/model answer for each question. Marking should explain awarded marks and deductions.
6. **Results and learning feedback:** After submission, show marks/grade, question-by-question explanations, corrections, model answers, and recommended topics or lessons to revise. Do not reveal model answers or rubrics before submission.
7. **Review path:** Flag ambiguous answers, low-confidence extraction, and uncertain marking for lecturer/admin human review rather than presenting unreliable marks as definitive.

### Decisions already expressed by the owner

- Source papers: **Option A — admins upload PDFs**.
- Exam mode: **Option A — full timed exam**.
- Grading: **Option C — full lecturer-style grading**, including partial credit and explanations.
- Retake policy is still undecided (same paper versus a fresh variant).
- AI provider/model and secure server-side runtime have not yet been selected.

### Security, integrity, and architecture requirements

- AI provider API keys and privileged credentials must remain server-side; never place them in the React client or expose them through Vite `VITE_*` variables.
- Inspect available deployment/server-function options before choosing the backend integration. The current inspected repository did not contain a `netlify/functions/` or `supabase/functions/` directory at the time of inspection.
- Persist generated questions, exam attempts, answers, rubrics, deadlines, and grading results in a schema designed for ownership and auditability.
- Enforce student ownership, admin permissions, attempt status, deadlines, and answer visibility with server authorization and strict RLS. Frontend route guards alone are not security.
- Store question/rubric snapshots for each attempt so later edits to the question bank do not silently change an active or completed exam.
- Do not expose correct answers, rubrics, hidden prompts, or marking criteria to students before submission.
- Treat uploaded PDFs and extracted text as untrusted input; defend the AI workflow against prompt injection, malformed files, and content that attempts to override system instructions.
- Validate uploads and impose file-size/type limits. Keep audit records for paper processing, question approval, exam generation, marking overrides, and human review.
- Make AI marking transparent about confidence and route uncertain cases to human review.
- Do not apply database migrations, create AI-provider accounts, incur API costs, or deploy backend functions without the owner's explicit approval.

### Suggested implementation phases

1. Agree on the question-bank schema, attempt lifecycle, retake rules, and human-review workflow.
2. Choose and configure a server-side AI provider/runtime; add secrets securely.
3. Build PDF extraction and admin review/approval.
4. Build structured question bank and original practice-exam generation.
5. Build the timed student exam interface and server-enforced submission.
6. Build rubric-based AI marking, partial-credit feedback, and human review.
7. Build results, model-answer release, revision recommendations, and admin analytics.
8. Test authorization, RLS, deadline enforcement, prompt-injection handling, marking quality, and cost controls before production release.


## 13. Phase 5 — approved security hardening (20 December 2026)

**Owner decision:** retain username login. The owner approved the Phase 5 security fixes and upload-size changes. Work is prepared on the GitHub branch `phase-5-security-hardening`; it has not been merged into `main`, deployed to Netlify, or applied to the live Supabase project.

### Changes prepared on the branch

- Username login now uses the server-side `username-login` Edge Function. Email login continues to use Supabase Auth directly. The function resolves usernames with a server-only Supabase service credential and returns only a successful Auth session; failures are generic. It applies a database-backed limit of 10 attempts per observed edge IP per five-minute window.
- The old `resolve_login_email(text)` and `is_username_available(text)` RPCs are revoked from browser roles in Migration 004. The frontend no longer calls the public username availability RPC; uniqueness is checked by the database when a profile is created/updated.
- `admin-document-upload` verifies the stored PDF object server-side after direct private Storage upload, including the `%PDF-` header and 50 MB limit. Invalid files are removed before the document row is created.
- `image-upload` validates thumbnail/avatar signatures and the 5 MB limit server-side, checks the authenticated user's role/suspension status, and restricts student uploads to their own avatar folder.
- Browser-side checks also validate PDF and image signatures and enforce the new size limits.
- PDF signed preview URLs are capped at 10 minutes. Downloads continue to use 60-second links.
- Migration 004 increases the two private PDF buckets to 50 MB and thumbnails to 5 MB, revokes legacy lookup RPCs, and creates the private username-login rate-limit table/function.
- README now documents the actual SmartStudy stack, features, environment variables, Migration 004, Edge Function deployment and security boundaries.

### Deployment order and remaining work

1. Review and apply `supabase/migrations/004_increase_upload_limits.sql` in the Supabase SQL Editor. Do not rerun Migration 003.
2. Deploy `username-login` with JWT verification disabled (it performs its own Origin and rate-limit checks), plus `admin-document-upload` and `image-upload` with normal JWT verification enabled.
3. Set `SMARTSTUDY_ALLOWED_ORIGINS` to the exact production site origin (and any explicitly approved preview/dev origins).
4. Configure Supabase Storage's global upload limit to at least 50 MB (subject to the project's plan limit) and verify all three bucket limits.
5. Enable leaked-password protection in Supabase Auth settings and test signup, password reset, and password change.
6. Run production build, browser flows, and anonymous/student/admin API tests after deploying the branch. These tests have not yet been run from this environment.

### Explicit limitations

- Client route guards are not treated as security controls; RLS and server-side authorization remain authoritative.
- PDF/image signature checks are not full malware scanning or structural validation. The PDF validation function runs after direct upload into a private bucket and before creating the published document row.
- Public thumbnail visibility is unchanged; do not store sensitive images in that bucket.
- No production database, Storage setting, Edge Function deployment, or Netlify deployment was changed as part of preparing this branch.

## 14. Modular catalogue hierarchy — implementation handoff (20 December 2026)

**Status: database audit completed; first implementation bundle generated for local review; not build-verified and not production-applied.** The owner requested strict separation by:

**University → Course → Year of Study (1–4) → Semester (1–2).**

The owner explicitly instructed that no application-code updates may be pushed to Git. Only this context file may be updated in Git. Do not push application source, migration files, branches, or ZIP contents; do not merge, deploy, or apply SQL.

### Live schema findings (read-only, 20 December 2026)

- Live Supabase project: `wbyfeycflapbsaamtqga`.
- `public.units.year_of_study` and `public.units.semester` are nullable.
- Existing constraints allowed years 1–10 and semesters 1–4.
- Read-only data check found no NULL or out-of-range values in `units` or `profiles`.
- `public.units` has `course_id` but no direct `university_id`. University is currently derived through `units.course_id → courses.university_id`.
- `public.profiles` already has university, course, year and semester fields.
- Migration history listing returned no rows; do not infer 003/004 are unapplied. Owner confirmed Migration 003 was applied, and Migration 004 exists in the prepared Phase 5 source. Never recreate or rerun migrations 003/004.

### Intended schema change in Migration 005

The generated initial `supabase/migrations/005_modular_hierarchy.sql`:
- Adds `units.university_id`, backfilled from the owning course.
- Adds a unique key on `courses(id, university_id)` and a composite FK from `units(course_id, university_id)` to enforce the university/course match.
- Normalizes invalid/NULL legacy years to 1 and semesters to 1, then sets defaults and NOT NULL.
- Restricts unit years to 1–4 and semesters to 1–2.
- Adds the requested index `(course_id, year_of_study, semester, position)` plus a university/module lookup index.
- Is additive and does not recreate or modify migrations 003/004.

**Do not apply this SQL until reviewed against the current live schema and existing foreign-key/delete behaviour.** In particular, the composite FK uses `ON DELETE CASCADE`, matching the existing unit-to-course FK behaviour; verify that this is acceptable for the live course relationship before execution.

### Initial local bundle generated

A first ZIP was generated in the working session at:

`/mnt/data/SmartStudy_Modular_Hierarchy_Upgrade.zip`

It contains an initial set of 16 files, including:
- Migration 005.
- `ModuleContext` and `ModuleSwitcher`.
- Initial replacements for Browse Units, My Units, Student Home, All Episodes, Past Papers and Revision Materials.
- An admin module builder, a locked module-aware UnitForm, and an Admin Catalog launcher component.
- A README with manual integration notes and a TypeScript patch.

**Important: this ZIP is a draft handoff, not a complete or verified replacement package.** A final correction pass was interrupted by a temporary data-analysis availability limit. The following are known remaining tasks:
1. Rebuild the ZIP with the final correction to `AdminUnitsPage` so module values passed from the Admin Catalog launcher are restored from URL parameters and the delete action uses a supported button variant.
2. Include the complete updated `src/lib/studentData.ts` replacement and ensure `EnrolledUnit` exposes `course_id`.
3. Apply the `src/types/database.ts` type changes for `units.university_id` and the composite FK relationship.
4. Integrate `ModuleProvider` into `StudentLayout` and the `AdminModuleLauncher` into `AdminCatalogPage` as described in the bundle README.
5. Review TypeScript compatibility and run `npm run build` in a full local project checkout. No build or browser/E2E tests have been run for this draft.

### Functional design

- Student module selection should default to profile university/course/year/semester and persist across student routes in the browser session.
- The student switcher cascades University → Course → Year → Semester. Changing a parent selection clears dependent selections.
- Browse Units, My Units, dashboard summaries, All Episodes, Past Papers and Revision Materials must filter by the active module. Documents and episodes inherit their module from the owning unit.
- Admin unit creation must require all four module dimensions and set `university_id`, `course_id`, `year_of_study`, and `semester` from the selected module, not user-editable form values.
- Admin unit lists must remain scoped to the selected module. The Admin Catalog university/course CRUD should remain intact while providing a module-builder entry point.

### Deployment and verification status

- No Migration 005 SQL has been applied.
- No production data, RLS policy, Storage setting, Edge Function or Netlify deployment has been changed for this task.
- No application source has been pushed to Git.
- Only this `SMARTSTUDY_CONTEXT.md` update is permitted in Git under the owner's standing instruction.
- Do not describe the feature as complete or production-ready until the final bundle is corrected, integrated, built, and tested against cross-university/course/year/semester cases.


## 15. Module isolation gaps closed (21 December 2026)

**Status: implemented in a local working copy of `main` (commit `a9e77e0`); type-checked and production-built; not browser-tested, not run against the live database, not pushed.** Per the owner's standing rule, no application code is pushed to Git; only this file is. This section supersedes the status lines in section 14. The owner confirmed in chat that Migrations 003, 004 and 005 are applied and that the hierarchy, Student Module Switcher and Admin Unit Builder are verified. **No SQL migration was created or changed for this work.**

### What changed

1. **Admin Catalogue launcher.** `AdminModuleLauncher` was not imported or rendered anywhere. It is now rendered directly below `<PageHeader />` in `AdminCatalogPage.tsx`. Its link now carries `?university=&course=&year=&semester=`, and `AdminUnitsPage.tsx` seeds its four selectors from those parameters (years limited to 1-4, semesters to 1-2). A university/course pair that does not match leaves the builder in its "select a module" state. The launcher also shows an error instead of failing silently when the lists cannot be loaded.
2. **Past papers and revision materials.** Both pages use `ModuleDocumentHub`. Documents are now filtered in the database query (`units!inner` plus `units.course_id`, `units.year_of_study`, `units.semester`), so other modules' documents no longer reach the browser, and every row is re-checked client-side. A unit dropdown lists only the published units of the active module and resets when the module changes. The hub had lost PDF preview, bookmarks and tag badges (they existed only in the older `DocumentHub`); they are restored. It also honours `?q=` for links from global search.
3. **Global search.** `GlobalSearch.tsx` searches units, episodes and documents through the active module's course, year and semester only, and always shows a "Searching" badge with university, course, year and semester. With no usable module it searches nothing and says why. There is deliberately no "search everything" switch. Results clear when the module changes. Document results open the matching Past Papers or Revision page with the title pre-filled.
4. **Provider placement bug.** `ModuleProvider` wrapped only the page outlet, but `GlobalSearch` sits in the top bar outside it, so search could not read the active module. `StudentLayout.tsx` now wraps the whole layout.
5. **Browse Units** now narrows by `?q=` (from search), still only within the active module.

PostgREST relationship hints were left alone: all six `courses!units_course_id_fkey` occurrences (`UnitsPreview`, `studentData`, `BrowseUnitsPage`, `UnitDetailPage`, `UnitLearningPage`, `database.ts`) are unchanged. The new queries embed only `units`, which has one relationship from `episodes` and from `revision_documents`, so they cannot raise `PGRST201`.

Files changed: `AdminModuleLauncher.tsx`, `AdminCatalogPage.tsx`, `AdminUnitsPage.tsx`, `GlobalSearch.tsx`, `ModuleDocumentHub.tsx`, `StudentLayout.tsx`, `BrowseUnitsPage.tsx`.

### Verification actually run

- `npx tsc --noEmit` clean before and after the change.
- `npm run build` succeeded with temporary dummy environment values (deleted afterwards); only the existing chunk-size warning appeared.
- Embedded-filter syntax (`!inner` with `.eq('units.column', value)`) was checked against the current supabase-js documentation.
- **Not run:** browser tests, live Supabase queries, anonymous/student/admin API tests, cross-module leak tests with real data.

### Remaining risks and cautions

- **Module isolation is query-level, not a database boundary.** The original schema's RLS policies (the live policies were not re-queried) let any signed-in student read every published unit, episode and document, so a student calling the API directly can probably see other modules' published content. If the owner wants this enforced, it needs a new, separately reviewed migration (for example RLS tied to the student's enrolment or profile module). None was written.
- `src/components/student/DocumentHub.tsx` is no longer routed but still loads documents without module scoping. Delete it so it cannot be reused by mistake.
- The module selection lives in `sessionStorage`, which is per tab and untrusted. It affects what is shown, never what is permitted.
- The AI Examiner plan in section 12 is unchanged. `supabase/functions` now exists in the repository, so its note about no server functions is out of date.


---

## 16. AI Examiner, Phase 6A: database and admin tools (22 December 2026)

**Status: Migration 006 is applied (owner confirmed in chat). The Phase 6A code below is written in a local working copy of `main` (`5da4d23`); type-checked and production-built; not browser-tested, not deployed, not pushed.** Per the owner's standing rule, no application code is pushed to Git. Students cannot yet take exams: that is Phase 6B.

### Database (`supabase/migrations/006_ai_examiner.sql`, already applied)

Tables: `ai_question_banks`, `ai_questions` (stems and sub-questions), `ai_question_answer_keys` (**protected**), `ai_jobs`, `ai_examinations`, `ai_examination_questions`, `ai_exam_attempts`, `ai_attempt_answers`, `ai_marking_results`, `ai_marking_audit` (**protected**), `ai_review_overrides`, `ai_revision_recommendations`, `ai_rate_limits`.

- **Hierarchy.** Every table carries university, course, year, semester and unit. A composite foreign key to `units (id, university_id, course_id, year_of_study, semester)` binds each row, and a trigger fills those columns from `unit_id`, so a client cannot supply a mismatch. `unit_id` cannot be edited. Parent/child links use `(id, unit_id)`, so a question cannot sit in another unit's bank or exam.
- **Answer protection.** Model answers and marking rubrics exist only in `ai_question_answer_keys` and the per-answer snapshots in `ai_marking_audit`. Both are readable by `is_admin()` and `service_role` only.
- **Students.** They see exam rows (published exams on published units), but question text only after starting their own attempt. Results and recommendations appear only after `results_released_at` is set. They have no direct writes to attempts or answers: they use `start_exam_attempt`, `save_attempt_answer` and `submit_exam_attempt`, which use the server clock. Saving is refused after `deadline_at` plus 15 seconds; a late submit is flagged `submitted_overdue`.
- **Rules in triggers.** A question needs an answer key before approval. Only approved leaf questions can join an exam. Publishing needs at least one question, a key for each, and a future `closes_at`; it computes `total_marks`. After publishing, duration, attempts, bank, total marks and the question list are locked, and the questions cannot be edited. Overrides are capped at the question maximum, recompute the attempt score, and are logged. Approvals, publishing and overrides are written to `admin_logs`.
- **Tested** on a scratch Postgres 16 with stubbed Supabase roles (62 checks as anon, student and admin; migration applied twice). **Not run against the live project.**

### Edge Function `ai-examiner` (`supabase/functions/ai-examiner/index.ts`)

Actions: `start-extract` (past paper plus optional marking scheme) and `start-generate` (count 1 to 20, difficulty, topics, optional background document).

- Imports `jsr:@supabase/supabase-js@2`; `verify_jwt = false` in `supabase/config.toml`. It checks `Origin` against `SMARTSTUDY_ALLOWED_ORIGINS`, verifies the caller with `adminClient.auth.getUser(token)`, then requires an `ADMIN` profile that is not suspended.
- Needs secrets `GEMINI_API_KEY` (configured), `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_URL` (provided by Supabase), and optionally `SMARTSTUDY_ALLOWED_ORIGINS`.
- Limits 10 jobs per admin per hour (`ai_consume_rate_limit`) and one running job per bank. It returns 202 with a job id and works in the background with `EdgeRuntime.waitUntil`; the admin page polls `ai_jobs`. Jobs left running for more than 10 minutes are marked failed.
- Model `gemini-2.5-flash` with native PDF input and a JSON response schema. PDFs of 8 MB or less go inline; larger ones (up to 50 MB) use the Gemini Files API and are deleted afterwards.
- **Prompt-injection defence.** The system prompt treats documents and admin text as untrusted data. Output is schema-only and is re-validated server-side (lengths, marks clamped, marking-point totals checked, control characters stripped). Instruction-like text produces a warning on the job. Nothing is auto-approved: every question is saved as `DRAFT`.
- A marking scheme that is published is refused, because students could download it. Keep schemes as past papers tagged "Model answer" with publishing off.
- Every job start and finish is logged to `admin_logs`.

### Admin UI (`/admin/ai-examiner`, "AI Examiner" in the admin nav)

University, Course, Year, Semester, then Unit pickers; a question bank per unit; tabs for Questions (review, edit with marking guide, approve, reject, delete), Extract and generate (jobs list with warnings) and Exams (draft, edit, publish, close). Editing an approved question sends it back to review. Files: `AdminAiExaminerPage.tsx`, `components/admin/ai/*`, `lib/aiExaminer.ts`, plus `database.ts`, `App.tsx`, `AdminLayout.tsx`.

### Verification actually run

`npx tsc --noEmit` clean; `npm run build` succeeded with temporary dummy environment values (deleted afterwards). The Edge Function passed `deno check` **only with the `jsr:` imports swapped for npm/stub equivalents**, because jsr.io was unreachable from the build sandbox. **Not run:** the function against real Gemini or Supabase, any browser test, any run with real PDFs.

### Cautions and open decisions

- **Gemini free tier** may use submitted content to improve Google's products (the paid tier does not). The admin page warns about this. Confirm which tier the key uses before uploading real exams.
- **Edge Function limits** (Free: 150 s wall clock, 256 MB memory). A very long paper may time out; the job then shows as failed. Split the PDF and retry.
- **Retakes** default to one attempt per exam (configurable 1 to 10 per exam).
- `admin-document-upload` and `image-upload` still import from `esm.sh`; migrating them is a separate change.
- Deploy with `supabase functions deploy ai-examiner --no-verify-jwt` (config.toml also sets it).
- **Phase 6B (not built):** student exam page, `exam-mark` Edge Function with rubric snapshots, human review queue, revision recommendations, results release.

---

## 17. AI Examiner, Phase 6B: student exams, AI marking and human review (22 December 2026)

**Status: written in a local working copy of `main` (`79a673a`); type-checked and production-built; not browser-tested, not deployed, not pushed.** Migration `007_ai_examiner_student_helpers.sql` is NOT applied yet. Per the owner's standing rule, no application code is pushed to Git; only this file is.

### Repository note
`main` has `006_episode_video_storage.sql` but no file for `006_ai_examiner.sql`, which the owner applied from the Phase 6A draft. Two different migrations share the number 006. Commit the AI Examiner one under a distinct name (the live database is already correct), and keep the numbers in order from 007.

### Migration 007 (`supabase/migrations/007_ai_examiner_student_helpers.sql`, additive, re-runnable)
- `ai_server_time()`: server clock for the exam countdown.
- `get_attempt_review(attempt_id)`: returns model answers (never rubrics) only for the caller's own attempt, only when it is MARKED/REVIEWED and `results_released_at` is set. Students still cannot select `ai_question_answer_keys` or `ai_marking_audit`.
- `release_exam_results(exam_id)`: admin only; releases marked attempts, refuses `AFTER_CLOSE` exams before they close, logs to `admin_logs`.
- `start_exam_attempt` replaced with the same rules plus: **the student must be enrolled in the exam's unit** (the hub filter alone was not enforcement).
- Tested on a scratch Postgres 16 after 002-006 (14 checks; applied twice). Not run on the live project.

### Edge Function `ai-marker` (`supabase/functions/ai-marker/index.ts`)
`POST { action: "mark-attempt", attemptId }`. Caller is the owning student or an admin. `jsr:@supabase/supabase-js@2`, Origin allowlist, `adminClient.auth.getUser(token)`, `verify_jwt = false` in `config.toml`. Rate limit: 20/hour per student, 200/hour per admin.
- **Flow.** An overdue IN_PROGRESS attempt is closed first. The attempt is claimed atomically (SUBMITTED or MARKING_FAILED to MARKING; a MARKING claim older than 5 minutes can be reclaimed). Only then are answer keys read with the service role. The function answers 202 and marks in the background with `EdgeRuntime.waitUntil`.
- **Marking.** Every exam question gets an answer row (blank answers score 0 without a model call). Answers are marked in chunks of 5 with a lecturer-style prompt: partial marks per marking point, valid alternative explanations accepted, feedback explaining awarded and deducted marks, missing concepts listed. Scores are clamped to 0..max and re-validated server-side. A retry resumes and skips answers that already have a result. It stops after 120 s so the 150 s limit cannot kill it silently; the attempt becomes MARKING_FAILED and the student or admin can retry.
- **Models.** `gemini-3-flash-preview` first, then `gemini-4-hydrogen`, then `gemini-2.5-flash` when a model errors, is unavailable, is busy or returns bad JSON. Thinking is set per model: `thinkingLevel: "minimal"` (Gemini 3 Flash), `"low"` (Gemini 4 Hydrogen), `thinkingBudget: 0` (2.5 only). `thinkingBudget` is the 2.5-series setting; for Gemini 3 and 4 the docs say to use `thinkingLevel`, and sending both is a 400 error. The `gemini-4-hydrogen` thinking level is an assumption (the documented table covers Gemini 4 Argon, where `minimal` is rejected).
- **Review flags.** An answer is saved as `NEEDS_REVIEW` when confidence is below 0.6, the model suspects prompt injection, a server-side pattern check matches injection phrases in the student's answer, the model skipped the item, or there is no answer key. `ai_marking_audit` stores the rubric and model answer snapshot, the model that answered, the prompt version and the injection flag.
- **Recommendations.** Topics scoring under 60% are matched, by the model, to real **published** episodes and revision documents of that exact unit. IDs are checked against the lists the function read, and a title-word fallback is used if the model fails. `ai_revision_recommendations` rows link to those episodes and documents.
- **Release.** The attempt becomes MARKED with its total. `results_released_at` is set now only when the exam's `results_release` is `IMMEDIATE`, or `AFTER_CLOSE` and already closed. `MANUAL` exams (and `AFTER_CLOSE` before closing) stay unreleased until an admin uses **Release results**. This follows the setting built in Phase 6A rather than releasing every attempt immediately.
- Admin actions (marking completed or failed) are logged to `admin_logs`; student-triggered marking is not.

### Student pages (`/app/ai-examiner`, "AI Examiner" in the sidebar)
- **Hub.** Exams are queried by the active module's university, course, year and semester (`ModuleContext`) and shown only for enrolled units (others are counted with a link to enrol). Shows duration, total marks, attempts left, the open/close window, resume, and the attempt history with score, percentage and grade.
- **Player** (`/attempt/:attemptId`). The server-synced countdown comes from `ai_server_time()` and the attempt's `deadline_at`. It has question pills, autosave through `save_attempt_answer`, a warning before leaving with unsaved text, submit through `submit_exam_attempt`, automatic submit at zero, and then a call to `ai-marker`. Questions and the student's own answers are read; marking guides are never requested. Shuffled order is stable per attempt.
- **Results** (`/results/:attemptId`). Polls while marking, offers a retry on failure, and starts marking if the student arrives before it began. Once released it shows the score, percentage, letter grade, strengths and weaknesses by topic, revision links (episode pages, and revision PDFs opened through short-lived signed URLs), an SVG chart of the unit's attempt history, and per-question answer, feedback, missing concepts, a lecturer-review badge and the model answer.
- **Letter grades** use the common Kenyan university scale (A 70+, B 60+, C 50+, D 40+, E below 40). This is an assumption, defined in `src/lib/aiExam.ts`; change it to match your institution.

### Admin
New "Attempts and reviews" tab on `/admin/ai-examiner`: choose an exam, review `NEEDS_REVIEW` answers (student answer, AI feedback and confidence, injection flag, marking guide used), save an override with a reason or accept the AI score (both insert `ai_review_overrides`; the database trigger updates the result and attempt total and logs it), see attempts with status and score, run "Mark now" or "Retry marking", and release results.

### Verification actually run
`npx tsc --noEmit` clean; `npm run build` passed with dummy env values (deleted afterwards); `deno check` on `ai-marker` passed **only with the `jsr:` imports swapped for npm** (jsr.io unreachable here); the DB writes the marker performs (results, audit, recommendations, attempt update, override) were exercised on the scratch database. **Not run:** the function against real Gemini or Supabase, any browser test, any run with real exams, the exam timer in a real browser.

### Risks and open items
- Marking quality with minimal thinking is unmeasured. Review a sample of marked answers before relying on scores; the review queue exists for this.
- A student who closes the tab mid-exam keeps an IN_PROGRESS attempt until the player, results page or an admin "Mark now" closes it.
- Free Gemini tier may use submitted content to improve Google's products. Student answers go to Gemini too.
- Edge Function limits (Free: 150 s, 256 MB) may stop very long exams; the attempt then shows MARKING_FAILED and a retry resumes.
- Module isolation in the hub is a query filter; enrolment is enforced in the database, the active module is not.

## 18. Direct MP4 episode video upload, Phase 7 (23 December 2026)

Admins can attach an MP4 to an episode alongside the existing YouTube and External URL sources. This section is the design as delivered. It is **not applied or deployed** until the owner approves.

### Database: `supabase/migrations/008_episode_video_storage.sql` (additive, re-runnable)
- Private bucket `episode-videos`, `file_size_limit = 52428800`, `allowed_mime_types = {video/mp4}`. The project's global Storage upload limit must also allow 50 MB.
- `video_resources.source_type` now allows `YOUTUBE`, `EXTERNAL_URL`, `MP4_STORAGE`. New nullable `storage_path`; `MP4_STORAGE` requires it (and no YouTube ID or URL), the other types require it to be null. A unique partial index stops two rows sharing one file.
- `embed_url` is a generated column, so it is NULL for MP4 rows. The app does not read it for uploads.
- Storage RLS (policy names `smartstudy episode video ...`): only `is_admin()` can insert, update or delete in the bucket. Select is allowed for admins, or for signed-in users whose profile has `is_suspended = false` and only for objects named by a **published** video resource in a **published** episode in a **published** unit. Enrolment is deliberately not required (per the Phase 7 brief).
- **Conflict with the old `006_episode_video_storage.sql`** (bucket `lesson-videos`, source type `STORAGE`, enrolment-gated read). The app never used it. 008 drops its constraints and policies, and stops with an error if any row has `source_type = 'STORAGE'`. Do not apply the old file; rename or delete it. An existing empty `lesson-videos` bucket can only be removed in the dashboard. The applied AI Examiner migration also carries number 006 and is not in the repo.

### Edge Function: `admin-video-upload` (`verify_jwt = false` in `supabase/config.toml`)
Imports `jsr:@supabase/supabase-js@2`. Checks the `Origin` against `SMARTSTUDY_ALLOWED_ORIGINS`, verifies the bearer token with `adminClient.auth.getUser`, then requires `role = 'ADMIN'` and `is_suspended = false`. Accepts only paths shaped `<episode uuid>/<timestamp>-<slug>.mp4`.
- `validate`: reads the size from Storage metadata (max 50 MB) and the first 64 bytes by range request, and requires an ISO Base Media `ftyp` box. An invalid object is deleted from storage, an `admin_logs` entry "Rejected video upload" is written, and the request fails (413 or 415).
- `remove`: deletes an unused file; refuses with 409 when a `video_resources` row still uses it.

### Frontend
- `AdminMp4Upload.tsx` (new): picks `.mp4` / `video/mp4` up to 50 MB, uploads to Storage with a progress bar (XHR, since supabase-js `upload()` has no progress events; Storage RLS still enforces admin-only), calls `validate`, returns the path.
- `EpisodeManager.tsx`: add and edit a video with YouTube, External URL or Upload MP4. A failed insert or update removes the new file; replacing or deleting a video removes the old file. `admin_logs` actions: `Uploaded video`, `Replaced video file`, `Deleted uploaded video`.
- `lib/storage.ts`: `signedVideoUrl` (10 minutes), `uploadEpisodeVideo`, `callVideoFunction`, client validation. `lib/video.ts` resolves `MP4_STORAGE` to `{ kind: 'storage' }`.
- `VideoPlayer.tsx`: fetches a signed URL and plays it in `<video controls playsInline preload="metadata" controlsList="nodownload">`. If the URL expires while paused, it fetches one fresh URL and resumes in place. Progress (`last_position_seconds`, `progress_percent`) uses the same callbacks as the other sources. `nodownload` and the disabled context menu only discourage saving; a signed URL can still be copied while valid.

### Deploy order (owner approval needed for each step)
1. Run 008 in the SQL Editor. 2. `supabase functions deploy admin-video-upload --no-verify-jwt`. 3. Push the frontend.

### Verification actually run
`npx tsc --noEmit` clean; `npm run build` passed with dummy env values (deleted afterwards); `deno check` on the function passed **only with `jsr:` swapped for npm**. Migration 008 ran twice on scratch Postgres 16 (fresh, and after the old 006 video file) with 18 policy and constraint checks passing, and its STORAGE-row guard was triggered. **Not run:** real Supabase Storage upload, signed-URL playback, the Edge Function against a live project, any browser test, ESLint (not installed here). The scratch Storage tables are stubs, so storage RLS was tested against stub tables, not Supabase's real storage schema.

## 19. Multiple study document types, Phase 8 (24 December 2026)

Admins can upload `.pdf .doc .docx .ppt .pptx .xls .xlsx .txt .md .csv .zip` (max 50 MB) as past papers and revision documents. This is the design as delivered; it is **not applied or deployed** until the owner approves. `revision_documents` has no schema change: `storage_path` now keeps the real extension, and old rows (all `.pdf`) behave as before.

### Database: `supabase/migrations/009_multi_doc_types.sql` (additive, re-runnable)
Sets `allowed_mime_types` on `past-papers` and `revision-docs` to the 11 MIME types in `DOCUMENT_MIME` (`src/lib/storage.ts`) and keeps `file_size_limit = 52428800`. It stops with an error if either bucket is missing. Visibility and all storage policies are unchanged, so students still read only objects named by a published `revision_documents` row.

### Edge Function `admin-document-upload` (full replacement; `[functions.admin-document-upload] verify_jwt = false` added to `supabase/config.toml`, where no entry existed before)
- Auth is unchanged in kind: `Origin` against `SMARTSTUDY_ALLOWED_ORIGINS`, bearer token through `adminClient.auth.getUser`, then `role = 'ADMIN'` and `is_suspended = false`. It imports `jsr:@supabase/supabase-js@2` (the old `esm.sh` import is gone).
- JSON `{ bucket, path }` verifies an object the browser already uploaded; `FormData` (`file`, `bucket`, `path`) validates and uploads. Success returns `{ ok: true, valid: true, bucket, path, size, extension }`; failures return `{ ok: false, valid: false, error }`.
- Names: only the 11 extensions pass. `.exe .html .htm .js .bat .sh .svg` (and `.xhtml .mjs .cjs .cmd .php .jar .msi .com .scr .ps1 .vbs .dll`) are rejected even as a middle part, such as `report.exe.pdf`.
- Content: `%PDF-` for PDF (a UTF-8 BOM is tolerated); `PK\x03\x04` for docx, pptx, xlsx and zip; OLE2 `D0 CF 11 E0` for doc, ppt and xls; for txt, md and csv the first 2 MB must be UTF-8 with no NUL or control bytes, and must not contain HTML or script tags (`<script>`, `<html>`, `<iframe>`, `<svg>`, `<img>`, `<style>` and similar, or `javascript:`). A file that fails any check is **deleted from storage** before the error is returned.
- Limits of this check: it reads the file signature, not the file's structure. A ZIP or Office file is not scanned for malware, macros or a zip bomb, and a text file is only scanned in its first 2 MB. Files are served from a private bucket by short-lived signed URL, only to signed-in students, and only when published. Admins should still upload only files they trust.

### Frontend
- `src/lib/storage.ts`: `assertValidDocumentFile` replaces `assertValidPdfFile` (extension allowlist, blocked names, 50 MB, and the same signature rules in the browser). `MAX_PDF_BYTES` became `MAX_DOCUMENT_BYTES`. `documentTypeInfo(path)` gives the extension, label and `isPdf`. `downloadFileName(title, year, extension)` and `downloadDocument` keep the real extension. `withDocumentMime` re-tags the upload, because supabase-js sends a Blob's own type (and ignores `contentType`), and browsers report `''` for `.md`.
- `AdminDocumentsPage.tsx`: accepts all types, keeps the extension in `storage_path`, shows a type badge per row, and now shows the function's rejection reason.
- `PdfPreviewModal.tsx`: PDFs render in the viewer as before. Other types get a file-type badge, a short explanation and a "Download Word / PowerPoint / Excel / ZIP ..." button, with no signed-URL fetch and no iframe.
- `DocumentHub.tsx` and `ModuleDocumentHub.tsx`: a type badge on every card; the Preview button appears for PDFs only, Download for all.
- AI Examiner: the past-paper picker (`ExtractTab.tsx`) lists PDFs only, because Gemini extraction reads PDFs. `ai-examiner` already rejects any file without a `%PDF-` header.
- `courses!units_course_id_fkey` hints are unchanged.

### Deploy order (owner approval needed for each step)
1. Run 009 in the SQL Editor. 2. `supabase functions deploy admin-document-upload --no-verify-jwt`. 3. Push the frontend. Deploy the function before the frontend; an old function would delete any non-PDF upload as "not a valid PDF". Deploy 009 before the frontend as well, or Storage rejects the new MIME types.

### Verification actually run
`npx tsc --noEmit` clean; `npm run build` passed with dummy env values (deleted afterwards); `deno check` on the function passed only with `jsr:` swapped for npm. The signature and filename rules (client copy and server copy, 59 checks including HTML-in-text, binary-as-text, wrong-signature and double-extension cases) passed in Deno. Migration 009 ran twice on scratch Postgres 16 (both buckets updated to 11 MIME types, missing-bucket guard fired, `.docx` read policy checked against stub storage tables). **Not run:** a real upload of each file type to Supabase Storage (including whether Storage accepts `text/markdown`), the Edge Function on a live project, any browser test, ESLint.
