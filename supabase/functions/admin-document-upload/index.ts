import { createClient } from "jsr:@supabase/supabase-js@2"

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
const maxBytes = 50 * 1024 * 1024
const allowedBuckets = new Set(["revision-docs", "past-papers"])
const defaultOrigin = "https://softwarestudy" + ".netlify.app"
const allowedOrigins = (Deno.env.get("SMARTSTUDY_ALLOWED_ORIGINS") ??
  `${defaultOrigin},http://localhost:5173`).split(",").map((value) => value.trim()).filter(Boolean)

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

function hasPdfHeader(bytes: Uint8Array): boolean {
  let offset = 0
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    offset = 3
  }
  return (
    bytes.length >= offset + 5 &&
    bytes[offset] === 0x25 &&
    bytes[offset + 1] === 0x50 &&
    bytes[offset + 2] === 0x44 &&
    bytes[offset + 3] === 0x46 &&
    bytes[offset + 4] === 0x2d
  )
}

function validPath(bucket: unknown, path: unknown): bucket is string & { length: number } {
  return (
    typeof bucket === "string" &&
    allowedBuckets.has(bucket) &&
    typeof path === "string" &&
    path.length > 0 &&
    path.length <= 500 &&
    !path.startsWith("/") &&
    !path.includes("..")
  )
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: headers(request) })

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

    const contentType = request.headers.get("Content-Type") ?? ""

    // Mode A: Frontend already uploaded to Storage and sends JSON { bucket, path } to validate
    if (contentType.includes("application/json")) {
      const body = await request.json()
      const bucket = body?.bucket
      const path = body?.path

      if (!validPath(bucket, path) || typeof path !== "string") {
        return json(request, 400, { error: "Invalid bucket or path" })
      }

      const { data: blob, error: downloadError } = await adminClient.storage.from(bucket).download(path)
      if (downloadError || !blob) {
        return json(request, 404, { error: "Uploaded file not found in storage" })
      }

      if (blob.size <= 0 || blob.size > maxBytes) {
        await adminClient.storage.from(bucket).remove([path])
        return json(request, 413, { error: "PDF must be between 1 byte and 50 MB" })
      }

      const headerBytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer())
      if (!hasPdfHeader(headerBytes)) {
        await adminClient.storage.from(bucket).remove([path])
        return json(request, 415, { error: "File content is not a valid PDF" })
      }

      return json(request, 200, { ok: true, bucket, path })
    }

    // Mode B: Direct multipart FormData upload
    const form = await request.formData()
    const file = form.get("file")
    const bucket = form.get("bucket")
    const path = form.get("path")

    if (!(file instanceof File) || !validPath(bucket, path) || typeof path !== "string") {
      return json(request, 400, { error: "Invalid upload details" })
    }

    if (file.size <= 0 || file.size > maxBytes) {
      return json(request, 413, { error: "PDF must be between 1 byte and 50 MB" })
    }

    const headerBytes = new Uint8Array(await file.slice(0, 16).arrayBuffer())
    if (!hasPdfHeader(headerBytes)) {
      return json(request, 415, { error: "File content is not a valid PDF" })
    }

    const { error: uploadError } = await adminClient.storage.from(bucket).upload(path, file, {
      contentType: "application/pdf",
      cacheControl: "3600",
      upsert: false,
    })

    if (uploadError) {
      return json(request, 400, { error: uploadError.message })
    }

    return json(request, 200, { ok: true, bucket, path })
  } catch (err) {
    console.error("Unexpected admin-document-upload error:", err)
    return json(request, 500, { error: String(err) })
  }
})
