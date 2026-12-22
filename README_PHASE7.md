# SmartStudy Phase 7: direct MP4 episode upload

All files are complete replacements or new files. Copy them over the repo at the same paths.
Nothing here has been pushed, deployed or applied.

New: supabase/migrations/008_episode_video_storage.sql, supabase/functions/admin-video-upload/index.ts, src/components/admin/AdminMp4Upload.tsx
Replaced: SMARTSTUDY_CONTEXT.md, supabase/config.toml, EpisodeManager.tsx, EpisodePanel.tsx, VideoPlayer.tsx, lib/storage.ts, lib/video.ts, UnitLearningPage.tsx, types/database.ts

Deploy order (after your approval):
1. Do not apply the old supabase/migrations/006_episode_video_storage.sql (bucket lesson-videos). Rename or delete it. 008 supersedes it.
2. Run 008_episode_video_storage.sql in the SQL Editor. Check Dashboard > Storage > Settings allows 50 MB uploads.
3. supabase functions deploy admin-video-upload --no-verify-jwt
4. Push the frontend.
