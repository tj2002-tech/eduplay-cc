/**
 * EduPlay guestbook API — POST /api/guestbook
 *
 * Stores visitor messages ONLY. Nothing is ever listed publicly:
 * there is intentionally no GET endpoint that returns messages.
 *
 * Bindings (Cloudflare Pages dashboard → Settings → Functions):
 *   D1 database binding, variable name: GUESTBOOK_DB
 *     Database: eduplay-guestbook
 *     Table guestbook (id, username, message, created_at, reviewed)
 *     Table rate_limits (ip_hash, count, window_start)
 *   Environment variable (optional but recommended):
 *     TURNSTILE_SECRET_KEY — when set, a Turnstile token is required
 *     and verified server-side. When unset, submissions still go
 *     through (honeypot + per-IP rate limit apply) and the response
 *     says so explicitly: "turnstile": "not_configured".
 *
 * Rate limit: 5 submissions per IP per hour. Only a SHA-256 hash of
 * the IP is stored (rate_limits table); no raw IP is kept anywhere,
 * and no IP is stored with the guestbook rows themselves.
 */

const MAX_USERNAME = 30;
const MAX_MESSAGE = 1000;
const RATE_LIMIT_PER_HOUR = 5;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

async function sha256Hex(text) {
  const data = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return [...new Uint8Array(data)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyTurnstile(secret, token, ip) {
  const params = new URLSearchParams({ secret, response: token });
  if (ip) params.set("remoteip", ip);
  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    { method: "POST", body: params }
  );
  const data = await res.json().catch(() => ({}));
  return data.success === true;
}

async function checkRateLimit(db, ipHash) {
  const windowStart = new Date();
  windowStart.setMinutes(0, 0, 0);
  const windowKey = windowStart.toISOString();
  const row = await db
    .prepare("SELECT count FROM rate_limits WHERE ip_hash = ? AND window_start = ?")
    .bind(ipHash, windowKey)
    .first();
  if (row && row.count >= RATE_LIMIT_PER_HOUR) return false;
  if (row) {
    await db
      .prepare("UPDATE rate_limits SET count = count + 1 WHERE ip_hash = ? AND window_start = ?")
      .bind(ipHash, windowKey)
      .run();
  } else {
    await db
      .prepare("INSERT INTO rate_limits (ip_hash, count, window_start) VALUES (?, 1, ?)")
      .bind(ipHash, windowKey)
      .run();
  }
  return true;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "POST") {
    return json(405, { ok: false, error: "method_not_allowed" });
  }

  if (!env.GUESTBOOK_DB) {
    // D1 binding not attached yet (dashboard step). Fail explicitly.
    return json(503, { ok: false, error: "guestbook_unavailable" });
  }
  const db = env.GUESTBOOK_DB;

  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { ok: false, error: "invalid_json" });
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const honeypot = typeof body.website === "string" ? body.website : "";

  if (honeypot !== "") {
    // Honeypot filled: bot. Reject without saying why.
    return json(400, { ok: false, error: "invalid_input" });
  }
  if (username.length < 1 || username.length > MAX_USERNAME) {
    return json(400, { ok: false, error: "invalid_username" });
  }
  if (message.length < 1 || message.length > MAX_MESSAGE) {
    return json(400, { ok: false, error: "invalid_message" });
  }

  // Turnstile: enforced when the secret is configured; otherwise the
  // response says so openly instead of pretending a check happened.
  let turnstile = "not_configured";
  if (env.TURNSTILE_SECRET_KEY) {
    turnstile = "verified";
    const token = typeof body.turnstileToken === "string" ? body.turnstileToken : "";
    if (!token) {
      return json(400, { ok: false, error: "turnstile_required", turnstile });
    }
    const ip = request.headers.get("CF-Connecting-IP") || "";
    const ok = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, token, ip);
    if (!ok) {
      return json(403, { ok: false, error: "turnstile_failed", turnstile });
    }
  } else {
    console.warn("guestbook: TURNSTILE_SECRET_KEY not configured; Turnstile check skipped");
  }

  // Per-IP rate limit (5/hour), keyed by SHA-256 of the IP only.
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = await sha256Hex(ip);
  let allowed;
  try {
    allowed = await checkRateLimit(db, ipHash);
  } catch (e) {
    console.error("guestbook: rate limit check failed", e);
    return json(503, { ok: false, error: "guestbook_unavailable" });
  }
  if (!allowed) {
    return json(429, { ok: false, error: "rate_limited", turnstile });
  }

  try {
    await db
      .prepare(
        "INSERT INTO guestbook (username, message, created_at, reviewed) VALUES (?, ?, ?, 0)"
      )
      .bind(username, message, new Date().toISOString())
      .run();
  } catch (e) {
    console.error("guestbook: insert failed", e);
    return json(503, { ok: false, error: "guestbook_unavailable" });
  }

  return json(200, { ok: true, turnstile });
}
