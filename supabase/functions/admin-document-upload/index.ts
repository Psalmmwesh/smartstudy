import { createClient } from "jsr:@supabase/supabase-js@2"

// Admin-only document upload checks for the private `past-papers` and `revision-docs` buckets.
//
// Mode A (JSON { bucket, path }): the browser already uploaded the object. This function reads it with the
//   service role, checks size, extension and real file signature, and DELETES the object when invalid.
// Mode B (multipart FormData: file, bucket, path): validates, then uploads with the service role.
// Success: { ok: true, valid: true, bucket, path, size, extension }.
//
// Allowed: pdf, doc, docx, ppt, pptx, xls, xlsx, txt, md, csv, zip (max 50 MB).
// Keep the rules in step with `signatureProblem` in src/lib/storage.ts.

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
const maxBytes = 50 * 1024 * 1024
const textScanBytes = 2 * 1024 * 1024
const allowedBuckets = new Set(["revision-docs", "past-papers"])
const defaultOrigin = "https://softwarestudy" + ".netlify.app"
const allowedOrigins = (Deno.env.get("SMARTSTUDY_ALLOWED_ORIGINS") ??
  `${defaultOrigin},http://localhost:5173`).split(",").map((value) => value.trim()).filter(Boolean)

const mimeByExtension: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  zip: "application/zip",
}

// Rejected even when they are only a middle part of the name, such as "report.exe.pdf".
const blockedExtensions = new Set([
  "exe", "html", "htm", "xhtml", "js", "mjs", "cjs", "bat", "cmd", "sh", "svg", "php", "jar", "msi", "com", "scr", "ps1", "vbs", "dll",
])

const OLE2 = [0xd0, 0xcf, 0x11, 0xe0]
const ZIP_LOCAL = [0x50, 0x4b, 0x03, 0x04]
const markup = /<\s*\/?\s*(script|html|head|body|iframe|object|embed|svg|style|link|meta|form|img|!doctype)\b|javascript\s*:/i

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

const startsWith = (bytes: Uint8Array, signature: number[]) =>
  bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value)

/** Extension of a storage path, or an error message when the name is not acceptable. */
function checkName(path: string): { extension: string } | { error: string } {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase()
  const parts = name.split(".").slice(1)
  if (parts.some((part) => blockedExtensions.has(part))) return { error: "This file type is not allowed" }
  const extension = parts.length > 0 ? parts[parts.length - 1] : ""
  if (!(extension in mimeByExtension)) return { error: "Unsupported file type" }
  return { extension }
}

/** Compares the first bytes with the extension. Returns a message, or null when they match. */
function signatureProblem(extension: string, bytes: Uint8Array): string | null {
  switch (extension) {
    case "pdf": {
      const offset = startsWith(bytes, [0xef, 0xbb, 0xbf]) ? 3 : 0
      const marker = [0x25, 0x50, 0x44, 0x46, 0x2d] // %PDF-
      return marker.every((value, index) => bytes[offset + index] === value) ? null : "File content is not a valid PDF"
    }
    case "docx":
    case "pptx":
    case "xlsx":
    case "zip":
      return startsWith(bytes, ZIP_LOCAL) ? null : `File content is not a valid .${extension} file`
    case "doc":
    case "ppt":
    case "xls":
      return startsWith(bytes, OLE2) ? null : `File content is not a valid .${extension} file`
    case "txt":
    case "md":
    case "csv": {
      for (const byte of bytes) {
        if (byte === 0 || (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d && byte !== 0x0c)) {
          return "Text file looks like a binary file"
        }
      }
      let text: string
      try {
        // stream: true tolerates a multi-byte character cut off at the end of the scanned part.
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: true })
      } catch {
        return "Text files must be valid UTF-8"
      }
      return markup.test(text) ? "Text files cannot contain HTML or script tags" : null
    }
    default:
      return "Unsupported file type"
  }
}

const headLength = (extension: string) => (["txt", "md", "csv"].includes(extension) ? textScanBytes : 16)

function validPath(bucket: unknown, path: unknown): bucket is string {
  return (
    typeof bucket === "string" &&
    allowedBuckets.has(bucket) &&
    typeof path === "string" &&
    path.length > 0 &&
    path.length <= 500 &&
    !path.startsWith("/") &&
    !path.includes("..") &&
    !path.includes("\\")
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

    // Mode A: the frontend already uploaded to Storage and sends JSON { bucket, path } to validate.
    if (contentType.includes("application/json")) {
      const body = await request.json()
      const bucket = body?.bucket
      const path = body?.path

      if (!validPath(bucket, path) || typeof path !== "string") {
        return json(request, 400, { ok: false, valid: false, error: "Invalid bucket or path" })
      }

      const name = checkName(path)
      if ("error" in name) {
        // Remove it too: an object with a blocked or unknown extension should not stay in the bucket.
        await adminClient.storage.from(bucket).remove([path])
        return json(request, 415, { ok: false, valid: false, error: name.error })
      }

      const { data: blob, error: downloadError } = await adminClient.storage.from(bucket).download(path)
      if (downloadError || !blob) {
        return json(request, 404, { ok: false, valid: false, error: "Uploaded file not found in storage" })
      }

      if (blob.size <= 0 || blob.size > maxBytes) {
        await adminClient.storage.from(bucket).remove([path])
        return json(request, 413, { ok: false, valid: false, error: "File must be between 1 byte and 50 MB" })
      }

      const headBytes = new Uint8Array(await blob.slice(0, headLength(name.extension)).arrayBuffer())
      const problem = signatureProblem(name.extension, headBytes)
      if (problem) {
        await adminClient.storage.from(bucket).remove([path])
        return json(request, 415, { ok: false, valid: false, error: problem })
      }

      return json(request, 200, { ok: true, valid: true, bucket, path, size: blob.size, extension: name.extension })
    }

    // Mode B: direct multipart FormData upload.
    const form = await request.formData()
    const file = form.get("file")
    const bucket = form.get("bucket")
    const path = form.get("path")

    if (!(file instanceof File) || !validPath(bucket, path) || typeof path !== "string") {
      return json(request, 400, { ok: false, valid: false, error: "Invalid upload details" })
    }

    const name = checkName(path)
    if ("error" in name) return json(request, 415, { ok: false, valid: false, error: name.error })

    if (file.size <= 0 || file.size > maxBytes) {
      return json(request, 413, { ok: false, valid: false, error: "File must be between 1 byte and 50 MB" })
    }

    const headBytes = new Uint8Array(await file.slice(0, headLength(name.extension)).arrayBuffer())
    const problem = signatureProblem(name.extension, headBytes)
    if (problem) return json(request, 415, { ok: false, valid: false, error: problem })

    const mime = mimeByExtension[name.extension]
    // Storage takes the type from the blob itself, so tag it explicitly.
    const { error: uploadError } = await adminClient.storage.from(bucket).upload(
      path,
      file.slice(0, file.size, mime),
      { contentType: mime, cacheControl: "3600", upsert: false },
    )

    if (uploadError) {
      return json(request, 400, { ok: false, valid: false, error: uploadError.message })
    }

    return json(request, 200, { ok: true, valid: true, bucket, path, size: file.size, extension: name.extension })
  } catch (err) {
    console.error("Unexpected admin-document-upload error:", err)
    return json(request, 500, { ok: false, valid: false, error: "Unexpected error while checking the file" })
  }
})
