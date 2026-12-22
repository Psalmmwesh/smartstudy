import { createClient } from "jsr:@supabase/supabase-js@2"

// Validates an MP4 that an admin has already uploaded to the private `episode-videos`
// bucket. The browser uploads straight to Storage (admin-only RLS); this function then
// checks size and the ISO Base Media `ftyp` signature with the service role. An invalid
// object is deleted before the request is rejected, so bad files never stay in the bucket.
//
// Actions (JSON body):
//   { action: "validate", path }  -> { ok: true, path, size }
//   { action: "remove", path }    -> { ok: true }   (cleanup after a failed save / delete)

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
const bucket = "episode-videos"
const maxBytes = 50 * 1024 * 1024
const defaultOrigin = "https://softwarestudy" + ".netlify.app"
const allowedOrigins = (Deno.env.get("SMARTSTUDY_ALLOWED_ORIGINS") ??
  `${defaultOrigin},http://localhost:5173`).split(",").map((value) => value.trim()).filter(Boolean)

// <episode uuid>/<timestamp>-<slug>.mp4
const pathPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9]{10,16}-[a-z0-9-]{1,60}\.mp4$/

function headersFor(request: Request) {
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
  return new Response(JSON.stringify(body), { status, headers: headersFor(request) })
}

/** MP4 / ISO Base Media files start with a box: 4-byte size, then the type "ftyp". */
function hasFtypBox(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false
  const boxSize = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
  const isFtyp = bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
  // A size of 1 means a 64-bit size follows; otherwise the box must hold at least size+type+brand.
  return isFtyp && (boxSize === 1 || boxSize >= 12)
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: headersFor(request) })

  try {
    if (request.method !== "POST") return json(request, 405, { error: "Method not allowed" })
    const origin = request.headers.get("Origin")
    if (!origin || !allowedOrigins.includes(origin)) return json(request, 403, { error: "Forbidden origin" })

    const authorization = request.headers.get("Authorization")
    if (!authorization?.startsWith("Bearer ")) return json(request, 401, { error: "Missing token" })
    const token = authorization.slice(7).trim()

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: authData, error: authError } = await adminClient.auth.getUser(token)
    if (authError || !authData.user) return json(request, 401, { error: "Invalid token" })

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("role, is_suspended")
      .eq("id", authData.user.id)
      .maybeSingle()
    if (profileError || !profile || profile.is_suspended || profile.role !== "ADMIN") {
      return json(request, 403, { error: "Admin access required" })
    }

    let body: { action?: unknown; path?: unknown } | null = null
    try {
      body = await request.json()
    } catch {
      return json(request, 400, { error: "Send a JSON body" })
    }
    const action = body?.action ?? "validate"
    const path = body?.path
    if (typeof path !== "string" || !pathPattern.test(path)) {
      return json(request, 400, { error: "Invalid video path" })
    }
    if (action !== "validate" && action !== "remove") {
      return json(request, 400, { error: "Unknown action" })
    }

    if (action === "remove") {
      // Never delete a file that a video resource still uses.
      const { data: inUse, error: useError } = await adminClient
        .from("video_resources")
        .select("id")
        .eq("storage_path", path)
        .limit(1)
      if (useError) return json(request, 500, { error: "Could not check video usage" })
      if (inUse && inUse.length > 0) return json(request, 409, { error: "This video file is still in use" })
      const { error: removeError } = await adminClient.storage.from(bucket).remove([path])
      if (removeError) return json(request, 500, { error: removeError.message })
      return json(request, 200, { ok: true })
    }

    const reject = async (status: number, error: string) => {
      await adminClient.storage.from(bucket).remove([path])
      await adminClient.from("admin_logs").insert({
        admin_id: authData.user.id,
        action: "Rejected video upload",
        entity_type: "episode_video_file",
        entity_id: null,
        details: { path, reason: error },
      })
      return json(request, status, { error })
    }

    // Size from Storage metadata, so a huge file is never downloaded.
    const folder = path.slice(0, path.lastIndexOf("/"))
    const name = path.slice(path.lastIndexOf("/") + 1)
    const { data: listed, error: listError } = await adminClient.storage.from(bucket).list(folder, {
      search: name,
      limit: 5,
    })
    const entry = listed?.find((item) => item.name === name)
    if (listError || !entry) return json(request, 404, { error: "Uploaded file not found in storage" })

    const size = Number((entry.metadata as { size?: number } | null)?.size ?? 0)
    if (!Number.isFinite(size) || size <= 0 || size > maxBytes) {
      return await reject(413, "Video must be between 1 byte and 50 MB")
    }

    // Read only the header bytes through a signed URL range request.
    const { data: signed, error: signError } = await adminClient.storage.from(bucket).createSignedUrl(path, 60)
    if (signError || !signed) return json(request, 404, { error: "Uploaded file not found in storage" })
    const head = await fetch(signed.signedUrl, { headers: { Range: "bytes=0-63" } })
    if (!head.ok && head.status !== 206) return json(request, 502, { error: "Could not read the uploaded file" })
    const headerBytes = new Uint8Array(await head.arrayBuffer()).slice(0, 64)
    if (!hasFtypBox(headerBytes)) {
      return await reject(415, "File content is not a valid MP4 video")
    }

    return json(request, 200, { ok: true, path, size })
  } catch (err) {
    console.error("Unexpected admin-video-upload error:", err)
    return json(request, 500, { error: "Unexpected error while checking the video" })
  }
})
