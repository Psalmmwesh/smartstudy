import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
const maxBytes = 50 * 1024 * 1024
const allowedOrigins = (Deno.env.get("SMARTSTUDY_ALLOWED_ORIGINS") ??
  "https://softwarestudy.netlify.app,http://localhost:5173").split(",").map((value) => value.trim()).filter(Boolean)

function responseHeaders(request: Request) {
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
  return new Response(JSON.stringify(body), { status, headers: responseHeaders(request) })
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: responseHeaders(request) })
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

  let body: { bucket?: unknown; path?: unknown }
  try { body = await request.json() } catch {
    return json(request, 400, { error: "Expected JSON body" })
  }
  const bucket = body.bucket
  const path = body.path
  if (typeof bucket !== "string" || !["revision-docs", "past-papers"].includes(bucket) ||
      typeof path !== "string" || path.length > 500 ||
      !/^[0-9a-f-]{36}\/[^/]+\.pdf$/i.test(path)) {
    return json(request, 400, { error: "Invalid document location" })
  }

  const { data: file, error: downloadError } = await userClient.storage.from(bucket).download(path)
  if (downloadError || !file) return json(request, 404, { error: "Uploaded document could not be read" })
  if (file.size <= 0 || file.size > maxBytes) {
    await userClient.storage.from(bucket).remove([path])
    return json(request, 413, { error: "PDF must be between 1 byte and 50 MB" })
  }
  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  if (new TextDecoder().decode(header) !== "%PDF-") {
    await userClient.storage.from(bucket).remove([path])
    return json(request, 415, { error: "File content is not a PDF" })
  }
  return json(request, 200, { path, size: file.size, valid: true })
})
