import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
const maxBytes = 50 * 1024 * 1024

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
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
  if (profileError || profile?.role !== "ADMIN" || profile.is_suspended) {
    return json(403, { error: "Forbidden" })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return json(400, { error: "Expected multipart form data" })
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
    return json(400, { error: "Invalid upload details" })
  }
  if (file.size <= 0 || file.size > maxBytes) {
    return json(413, { error: "PDF must be between 1 byte and 50 MB" })
  }

  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  if (new TextDecoder().decode(header) !== "%PDF-") {
    return json(415, { error: "File content is not a PDF" })
  }

  const { error: uploadError } = await userClient.storage.from(bucket).upload(path, file, {
    contentType: "application/pdf",
    upsert: false,
  })
  if (uploadError) {
    console.error("Admin PDF upload failed", uploadError.message)
    return json(400, { error: "Upload failed" })
  }
  return json(200, { path })
})
