import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
const maxBytes = 5 * 1024 * 1024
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
function detectImage(bytes: Uint8Array): string | null {
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte)
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg"
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png"
  if (starts(0x52, 0x49, 0x46, 0x46) &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp"
  return null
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
  if (profileError || !profile || profile.is_suspended) return json(request, 403, { error: "Forbidden" })

  let form: FormData
  try { form = await request.formData() } catch {
    return json(request, 400, { error: "Expected multipart form data" })
  }
  const file = form.get("file")
  const bucket = form.get("bucket")
  const path = form.get("path")
  if (!(file instanceof File) || bucket !== "thumbnails" || typeof path !== "string" ||
      path.length > 500 || path.startsWith("/") || path.includes("..")) {
    return json(request, 400, { error: "Invalid upload details" })
  }
  const isAvatar = path.startsWith(`avatars/${authData.user.id}/`)
  if (profile.role !== "ADMIN" && !isAvatar) return json(request, 403, { error: "Forbidden" })
  if (file.size <= 0 || file.size > maxBytes) return json(request, 413, { error: "Image must be between 1 byte and 5 MB" })

  const detectedType = detectImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  if (!detectedType || (file.type && file.type !== detectedType)) {
    return json(request, 415, { error: "Image content is not a supported JPEG, PNG or WebP file" })
  }
  const { error: uploadError } = await userClient.storage.from("thumbnails").upload(path, file, {
    contentType: detectedType, cacheControl: "31536000", upsert: false,
  })
  if (uploadError) {
    console.error("Thumbnail upload failed", uploadError.message)
    return json(request, 400, { error: "Upload failed" })
  }
  return json(request, 200, { path })
})
