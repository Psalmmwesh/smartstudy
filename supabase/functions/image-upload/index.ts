import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
const maxBytes = 5 * 1024 * 1024

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

function detectImage(bytes: Uint8Array): string | null {
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte)
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg"
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png"
  if (starts(0x52, 0x49, 0x46, 0x46) &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "image/webp"
  }
  return null
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json(405, { error: "Method not allowed" })
  const authorization = request.headers.get("Authorization")
  if (!authorization?.startsWith("Bearer ")) return json(401, { error: "Unauthorized" })

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await userClient.auth.getUser()
  if (userError || !userData.user) return json(401, { error: "Unauthorized" })

  const { data: profile, error: profileError } = await userClient
    .from("profiles")
    .select("role, is_suspended")
    .eq("id", userData.user.id)
    .maybeSingle()
  if (profileError || !profile || profile.is_suspended) return json(403, { error: "Forbidden" })

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return json(400, { error: "Expected multipart form data" })
  }
  const file = form.get("file")
  const bucket = form.get("bucket")
  const path = form.get("path")
  if (!(file instanceof File) || bucket !== "thumbnails" || typeof path !== "string" ||
      path.length > 500 || path.startsWith("/") || path.includes("..")) {
    return json(400, { error: "Invalid upload details" })
  }
  const isAvatar = path.startsWith(`avatars/${userData.user.id}/`)
  if (profile.role !== "ADMIN" && !isAvatar) return json(403, { error: "Forbidden" })
  if (file.size <= 0 || file.size > maxBytes) return json(413, { error: "Image must be between 1 byte and 5 MB" })

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const detectedType = detectImage(bytes)
  if (!detectedType || (file.type && file.type !== detectedType)) {
    return json(415, { error: "Image content is not a supported JPEG, PNG or WebP file" })
  }

  const { error: uploadError } = await userClient.storage.from("thumbnails").upload(path, file, {
    contentType: detectedType,
    cacheControl: "31536000",
    upsert: false,
  })
  if (uploadError) {
    console.error("Thumbnail upload failed", uploadError.message)
    return json(400, { error: "Upload failed" })
  }
  return json(200, { path })
})
