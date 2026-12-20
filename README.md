# SmartStudy

SmartStudy is a university learning and revision platform built with React, TypeScript, Vite, Tailwind CSS and Supabase.

## Current features

- Student accounts with username or email login, profiles and university/course details.
- University, programme, unit, episode and video-resource catalogue.
- Student enrolment, learning progress, bookmarks, personal notes and study checklists.
- Past papers and revision documents with search, tags, PDF preview and short-lived signed downloads.
- Admin catalogue, unit/episode, document and student management, with admin activity logging.
- Planned (not yet implemented): AI Examiner / question bank. See `SMARTSTUDY_CONTEXT.md`.

## Requirements and local development

- Node.js compatible with the versions required by the Vite 8 toolchain.
- A Supabase project with the SmartStudy schema and Storage buckets.

```bash
npm install
cp .env.example .env
npm run dev
```

Set the browser-safe Supabase project URL and anon/publishable key in `.env`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Never put a Supabase service-role key, AI provider key, database password, or other privileged secret in a `VITE_*` variable. Vite embeds `VITE_*` values in the browser bundle.

## Build and checks

```bash
npm run build
npm run preview
```

The build script runs TypeScript checking before the Vite production build.

## Supabase setup

The app expects these buckets:

| Bucket | Visibility | Maximum object size |
|---|---|---:|
| `revision-docs` | Private | 50 MB |
| `past-papers` | Private | 50 MB |
| `thumbnails` | Public (current avatar/image URL design) | 5 MB |

PDF buckets must remain private. Their read policies should permit only admins and students who are authorized by a published `revision_documents` row. Upload, update and delete should remain admin-only. Thumbnail write policies must remain owner-scoped for student avatars and admin-scoped for catalogue images.

### Apply Migration 004

Migration 003 was previously applied. Do not rerun it or recreate its objects.

1. Review `supabase/migrations/004_increase_upload_limits.sql`.
2. In Supabase Dashboard → SQL Editor, run the complete migration once.
3. Confirm the three bucket limits in Storage settings.
4. Confirm `resolve_login_email(text)` is executable only by `service_role`, and `is_username_available(text)` is not executable by `anon` or `authenticated`.
5. Confirm the new rate-limit table has RLS enabled and no browser-role grants.

The migration changes production Storage limits and database function permissions. It is not applied by the frontend build.

### Deploy the username-login Edge Function

Username-to-email resolution is deliberately server-side. Deploy `supabase/functions/username-login/index.ts` with Supabase CLI after applying Migration 004:

```bash
supabase functions deploy username-login --no-verify-jwt
supabase functions deploy admin-document-upload
supabase functions deploy image-upload
supabase secrets set SMARTSTUDY_ALLOWED_ORIGINS=https://softwarestudy.netlify.app
```

The function uses the platform-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. Do not expose the service-role key to the browser. Add any legitimate preview/development origins explicitly to `SMARTSTUDY_ALLOWED_ORIGINS`; do not use a wildcard.

The endpoint checks the browser Origin, validates username/password input, applies a persistent limit of 10 username-login attempts per edge-observed IP per five-minute window, resolves the username using server-only credentials, and returns only a successful Auth session or a generic failure. Unknown usernames are sent through the same Auth password-verification path using a synthetic address. Supabase Auth's own rate limits remain an additional layer.

The `admin-document-upload` function verifies the already-uploaded private PDF object using the authenticated admin's Storage permissions. The browser uploads directly to Storage so the 50 MB file does not have to pass through an Edge Function request body. Invalid objects are deleted before a document database row is created. The `image-upload` function handles 5 MB thumbnails and avatars, verifies JPEG/PNG/WebP file signatures, and checks that non-admin users only upload within their own avatar folder.

The PDF/image header checks verify file signatures, not full malware safety or PDF structural integrity. Continue to treat uploaded content as untrusted.

Because this endpoint accepts unauthenticated login requests, `verify_jwt = false` is intentional. The function enforces its own Origin and rate-limit checks. Test it from the production site and a disallowed origin before considering the rollout complete.

## Security notes

- Client route guards improve navigation but are not authorization boundaries. RLS and server-side checks protect database and Storage operations.
- Never publish answer keys, rubrics, service credentials or AI provider keys to the browser.
- The PDF and image header checks in the browser are usability checks, not a replacement for server-side content scanning. Storage bucket limits and RLS still apply; consider a trusted server-side scanning pipeline before accepting untrusted public uploads.
- Public thumbnails are intentionally fetchable by URL. Do not place private documents or sensitive personal images in that bucket.
- Enable Supabase leaked-password protection in Authentication settings and test signup/password-change flows after enabling it.
- The AI Examiner is planned only; no AI backend or marking workflow is included in the current app.

## Deployment

The current public site is hosted at [softwarestudy.netlify.app](https://softwarestudy.netlify.app/). Configure the two browser-safe environment variables above in Netlify, then deploy the built Vite site. Deploy the Supabase migration and Edge Function separately as described above; a frontend deployment alone does not enable the new username-login backend.

See `SMARTSTUDY_CONTEXT.md` for the project architecture, schema history, product decisions and development rules.
