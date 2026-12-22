# SmartStudy Phase 6B: student exams, AI marking, admin review

Copy these files over your repo (same paths).

1. Run supabase/migrations/007_ai_examiner_student_helpers.sql in the Supabase SQL Editor (safe to re-run).
2. supabase functions deploy ai-marker --no-verify-jwt
   Secrets: GEMINI_API_KEY (already set), SMARTSTUDY_ALLOWED_ORIGINS (optional).
3. Push the frontend.

Not tested against live Supabase or Gemini. See section 17 of SMARTSTUDY_CONTEXT.md.
