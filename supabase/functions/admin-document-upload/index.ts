import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
const maxBytes = 50 * 1024 * 1024
const allowedOrigins = (Deno.env.get("SMARTSTUDY_ALLOWED_ORIGINS") ??
  "https://softwarestudy.netlify.app,http://localhost:5173").split(",").map((value) => value.trim()).filter(Boolean)

function headers(request: Request) {
  const origin = request.headers.get("Origin")
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  }
}
function json(request: Request, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: headers(request) })
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: headers(request) })
  if (request.method !== "POST") return json(request, 405, { error: "Method not allowed" })
  const origin = request.headers.get("Origin")
  if (!origin || !allowedOrigins.includes(origin)) return json(request, 403, { error: "Forbidden" })
  const authorization = request.headers.get("Authorization")
  if (!authorization?.startsWith("Bearer ")) return json(request, 401, { error: "Unauthorized" })

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: authData, error: authError } = await userClient.auth.getUser()
  if (authError || !authData.user) return json(request, 401, { error: "Unauthorized" })
  const { data: profile, error: profileError } = await userClient.from("profiles")
    .select("role, is_suspended").eq("id", authData.user.id).maybeSingle()
  if (profileError || profile?.role !== "ADMIN" || profile.is_suspended) {
    return json(request, 403, { error: "Forbidden" })
  }

  let form: FormData
  try { form = await request.formData() } catch {
    return json(request, 400, { error: "Expected multipart form data" })
  }
  const file = form.get("file")
  const bucket = form.get("bucket")
  const unitId = form.get("unit_id")
  const path = form.get("path")
  if (!(file instanceof File) || typeof bucket !== "string" ||
      !["revision-docs", "past-papers"].includes(bucket) ||
      typeof unitId !== "string" || typeof path !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(unitId) ||
      !path.startsWith(`${unitId}/`) || !/^[^/]+\/[^/]+\.pdf$/i.test(path)) {
    return json(request, 400, { error: "Invalid upload details" })
  }
  if (file.size <= 0 || file.size > maxBytes) {
    return json(request, 413, { error: "PDF must be between 1 byte and 50 MB" })
  }
  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  if (new TextDecoder().decode(header) !== "%PDF-") {
    return json(request, 415, { error: "File content is not a PDF" })
  }

  const { error: uploadError } = await userClient.storage.from(bucket).upload(path, file, {
    contentType: "application/pdf", upsert: false,
  })
  if (uploadError) {
    console.error("Admin PDF upload failed", uploadError.message)
    return json(request, 400, { error: "Upload failed" })
  }
  return json(request, 200, { path })
})
