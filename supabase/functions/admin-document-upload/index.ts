import { createClient } from "https://esm.sh/@supabase/supabase-js@2"\nimport { corsHeaders, jsonResponse, requireAdmin } from "../_shared/security.ts"

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
const maxBytes = 50 * 1024 * 1024

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(request) })
  const headers = corsHeaders(request)
  if (request.method !== "POST") return jsonResponse(405, { error: "Method not allowed" }, headers)
  const authorization = request.headers.get("Authorization")
  if (!authorization?.startsWith("Bearer ")) return jsonResponse(401, { error: "Unauthorized" }, headers)

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const access = await requireAdmin(userClient)
  if (!access.ok) return jsonResponse(access.status, { error: access.message }, headers)
  const userData = access.user

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonResponse(400, { error: "Expected multipart form data" }, headers)
  }
  const file = form.get("file")
  const bucket = form.get("bucket")
  const unitId = form.get("unit_id")
  const path = form.get("path")
  if (!(file instanceof File) || typeof bucket !== "string" ||
      !["revision-docs", "past-papers"].includes(bucket) ||
      typeof unitId !== "string" || typeof path !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(unitId) ||
      !path.startsWith(`${unitId}/`) || !path.toLowerCase().endsWith(".pdf")) {
    return jsonResponse(400, { error: "Invalid upload details" }, headers)
  }
  if (file.size <= 0 || file.size > maxBytes) {
    return jsonResponse(413, { error: "PDF must be between 1 byte and 50 MB" }, headers)
  }

  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  if (new TextDecoder().decode(header) !== "%PDF-") {
    return jsonResponse(415, { error: "File content is not a PDF" }, headers)
  }

  const { error: uploadError } = await userClient.storage.from(bucket).upload(path, file, {
    contentType: "application/pdf",
    upsert: false,
  })
  if (uploadError) {
    console.error("Admin PDF upload failed", uploadError.message)
    return jsonResponse(400, { error: "Upload failed" }, headers)
  }
  return jsonResponse(200, { path }, headers)
})
