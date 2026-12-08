# EduPlay Guestbook — setup & operations

Page: `/guestbook/` — visitors enter a username + message only.
Backend: `functions/api/guestbook.js` (POST `/api/guestbook`).
Messages are stored ONLY and never displayed publicly (kids' site, grades 3–7).
No email / age / IP columns on guestbook rows. Only a SHA-256 hash of the
IP is kept, in a separate `rate_limits` table, for the 5-per-hour limit.

## 1. Create the D1 database (dashboard — the API token cannot do this)

The Cloudflare API token in use returns 401 on every D1 call
(list and create, verified 2026-12-08), so this step needs the dashboard
or a token with D1 scope. Do NOT paste any token in chat.

1. Cloudflare dashboard → Workers & Pages → D1 → Create database
2. Name: `eduplay-guestbook`
3. After creation, run this SQL in the database (D1 console → Console):

```sql
CREATE TABLE IF NOT EXISTS guestbook (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  reviewed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS rate_limits (
  ip_hash TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start TEXT NOT NULL
);
```

## 2. Bind the database to the Pages project (dashboard)

Pages project `eduplay-cc` is GitHub-connected (not wrangler-deployed),
so the panel binding is available:

1. Dashboard → Workers & Pages → `eduplay-cc` → Settings → Functions
2. D1 database bindings → Add binding
3. Variable name: `GUESTBOOK_DB` (the function reads `env.GUESTBOOK_DB`)
4. D1 database: `eduplay-guestbook`
5. Save, then redeploy (or push any commit — GitHub auto-deploys)

Until the binding exists, POST `/api/guestbook` answers
`503 {"ok":false,"error":"guestbook_unavailable"}` instead of crashing.

## 3. Turnstile (dashboard, recommended)

The API token also cannot reach the Turnstile endpoints
(`404 No route for that URI`, verified 2026-12-08), so create keys here:

1. Dashboard → Turnstile → Add site
2. Site name: `eduplay-guestbook`, domain: `eduplay.cc`, widget mode: Managed
3. Copy the **sitekey** into `guestbook/index.html`:
   `var TURNSTILE_SITE_KEY = "<sitekey>";`
   (empty string = widget skipped; the form still works)
4. Copy the **secret key** into the Pages project as an environment variable:
   Workers & Pages → `eduplay-cc` → Settings → Environment variables
   → Production → `TURNSTILE_SECRET_KEY` = secret → Save → redeploy
5. When the secret is set, the function requires and verifies the token
   server-side. When it is not set, submissions still work (honeypot +
   rate limit) and the API reply says `"turnstile": "not_configured"`.

## 4. Verify the endpoint

```bash
# validation: empty message -> 400, no row inserted
curl -s -X POST https://eduplay.cc/api/guestbook \
  -H 'Content-Type: application/json' \
  -d '{"username":"test","message":"","website":""}'
# -> {"ok":false,"error":"invalid_message"}

# real insert (only after the D1 binding is live), then delete the row:
curl -s -X POST https://eduplay.cc/api/guestbook \
  -H 'Content-Type: application/json' \
  -d '{"username":"test","message":"smoke test, please delete","website":""}'
# -> {"ok":true,"turnstile":"not_configured"} (or "verified" once Turnstile is set)
```

Delete the smoke-test row afterwards (D1 console or the read-path query
below with a DELETE).

## 5. Read path (for the reminder cron)

No public endpoint lists messages. The cron reads D1 directly:

- Option 1 — D1 REST API (needs a token with D1:Read):
  `GET /accounts/{account_id}/d1/database/{database_id}/query`
  with body `{"sql": "SELECT id, username, message, created_at FROM guestbook WHERE reviewed = 0 ORDER BY created_at ASC"}`.
  Mark as read after reminding:
  `{"sql": "UPDATE guestbook SET reviewed = 1 WHERE id IN (...)"}`.
- Option 2 — `wrangler d1 execute eduplay-guestbook --remote --command "SELECT ..."` from a machine with wrangler + a D1-scoped token.
- Option 3 — a secret-gated admin Function (not built yet): only if
  options 1–2 prove impractical; it must check a bearer secret and
  must never be linked from any page.

Database ID: fill in after step 1 (dashboard → D1 → eduplay-guestbook → Overview).
Account ID: `2b9932f61b63dee486b0fdf3f0af654f` (main account).

Reminder cadence is NOT promised here — the read path above must be
proven first (token scope is the known blocker), then the cron is set.

## Files

- `functions/api/guestbook.js` — POST handler (validation, honeypot,
  Turnstile verify when configured, 5/hour per-IP rate limit, insert)
- `guestbook/index.html` — the page (username + message form)
- `css/guestbook.css` — form styles (same card system as `css/about.css`)
- `js/i18n.js` — `nav.guestbook` added to COMMON (留言板 / Guestbook)
- All 27 pages with a top nav now link `/guestbook/` (404.html excepted)
