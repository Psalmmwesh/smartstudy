import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
const allowedOrigins = (Deno.env.get("SMARTSTUDY_ALLOWED_ORIGINS") ?? "https://softwarestudy.netlify.app,http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean)

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const authClient = createClient(supabaseUrl, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

function responseHeaders(origin: string | null) {
  const allowed = origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0]
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  }
}

function json(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: responseHeaders(origin) })
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

Deno.serve(async (request) => {
  const origin = request.headers.get("origin")
  if (request.method === "OPTIONS") return new Response("ok", { headers: responseHeaders(origin) })
  if (request.method !== "POST") return json(405, { ok: false }, origin)
  if (!origin || !allowedOrigins.includes(origin)) return json(403, { ok: false }, origin)

  let body: { username?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return json(400, { ok: false }, origin)
  }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : ""
  const password = typeof body.password === "string" ? body.password : ""
  if (!/^[a-z0-9_]{3,20}$/.test(username) || password.length < 1 || password.length > 256) {
    return json(400, { ok: false }, origin)
  }

  const ip = request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  const rateKey = await sha256(`username-login:${ip}`)

  const { data: allowed, error: rateError } = await admin.rpc("consume_username_login_attempt", {
    p_key: rateKey,
  })
  if (rateError) {
    console.error("Username login rate limiter unavailable", rateError.message)
    return json(503, { ok: false, code: "temporarily_unavailable" }, origin)
  }
  if (!allowed) return json(429, { ok: false, code: "rate_limited" }, origin)

  const { data: profile, error: lookupError } = await admin
    .from("profiles")
    .select("email")
    .eq("username", username)
    .maybeSingle()

  if (lookupError) {
    console.error("Username login lookup failed", lookupError.message)
    return json(503, { ok: false, code: "temporarily_unavailable" }, origin)
  }

  // Use the same Auth password-verification path for known and unknown usernames.
  const email = profile?.email ?? `unknown+${await sha256(username)}@invalid.smartstudy`
  const { data, error } = await authClient.auth.signInWithPassword({ email, password })

  if (error || !data.session) {
    if (error?.code === "email_not_confirmed" && profile?.email) {
      return json(200, { ok: false, code: "email_not_confirmed" }, origin)
    }
    return json(200, { ok: false, code: "invalid_credentials" }, origin)
  }

  return json(200, {
    ok: true,
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  }, origin)
})
