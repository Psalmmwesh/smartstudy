# SmartStudy Phase 6A: AI Examiner (admin side)

Copy these files over your repo (same paths). Migration 006 is already applied; it is not included.

Deploy:
1. `supabase functions deploy ai-examiner --no-verify-jwt`
2. Secrets needed: GEMINI_API_KEY (already set), SMARTSTUDY_ALLOWED_ORIGINS (optional).
3. Push the frontend as usual.

Not tested against live Supabase/Gemini. See section 16 of SMARTSTUDY_CONTEXT.md.
