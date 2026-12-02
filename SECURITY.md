# Security review

Scope: the whole project (backend API, frontend, database migrations, config files, the `dist/` build and the docs).
Method: every route was read, then the **running API was attacked directly with HTTP requests** (no frontend involved), against a real
PostgreSQL database. The attack script is now part of the project: `backend/tests/security.test.js` (113 checks).

## 1. "Is authentication / authorization only checked in the frontend?"

**No.** In this version the browser only *hides* menus and buttons; every API request is checked again on the server.

| What was tried (directly against the API, without the website) | Result |
|---|---|
| 27 admin/CRM routes (11 reads, 16 writes) with **no token** | all `401` |
| The same routes (except `/auth/me`) with a normal customer's token | all `403` |
| Register with `role: "admin"`, `permissions`, `see_all`, `access` in the body | ignored, account is a plain customer |
| Token with `alg: none`, wrong secret, expired, SQL text in `sub`, extra `role: "admin"` claim | all rejected / ignored |
| Staff with only some permissions (e.g. properties: view) creating / deleting / reading other modules | `403` for everything not ticked |
| Staff A's customer opened, edited, or given a conversation by staff B | `404` (B cannot even tell it exists) |
| Staff trying to run jobs, manage users, or assign customers | `403` |
| Admin PATCHing a staff user with `role: "admin"` | not accepted |
| Deactivated staff using a token that is still valid | `401` immediately (user is re-read from the database on every request) |
| SQL injection through `q`, `city`, `sort`, `type`, `budget`, and a malformed id | harmless, tables intact |
| Stack traces in errors, CORS from a foreign origin, helmet headers | no leak, blocked, present |

Where the rules live: `backend/src/middleware/auth.js` (`requireAuth`, `requireAdmin`, `requireCrm`, `requirePerm`) and
`backend/src/config/permissions.js`. The frontend (`RequireAdmin.jsx`, `AuthContext.jsx`) only reads the server's answer from `/api/auth/me`.

## 2. Problems found and fixed

| # | Severity | Problem | Fix |
|---|---|---|---|
| 1 | **High** | The API **crashed on start** after a clean `npm install`: the quotation e-mail limiter used an option (`keyGeneratorIpFallback`) that only exists in a newer express-rate-limit than the one pinned (7.5.1). | Removed the option (`routes/crm.js`). |
| 2 | **High** | In production the database connection used `rejectUnauthorized: false`, i.e. the Neon certificate was **not verified** (man-in-the-middle risk). | Verification is on by default (`config/db.js`). Escape hatch for self-signed hosts: `DB_SSL_INSECURE=true`. |
| 3 | Medium | `GET /api/media` was open to the whole internet (file names, sizes, links of every upload). The frontend never uses it. | Now needs the *Properties → view* permission. |
| 4 | Medium | Resetting a staff password did **not** sign out sessions that already existed (tokens live 7 days). | New column `users.password_changed_at` (migration 012); older tokens are rejected. |
| 5 | Medium | Sign-in was limited per IP only, so guesses spread over many IPs were not limited. | Added a per-account limit: 10 failed attempts, then 15 minutes' wait (correct logins are not counted). Per-IP limit stays at 20. |
| 6 | Low | Frontend had no clickjacking / CSP / permissions headers. | `frontend/vercel.json` now sends `X-Frame-Options`, `Content-Security-Policy`, `Permissions-Policy`, `Strict-Transport-Security`. |
| 7 | Low | `scripts/seed.js` failed on a fresh database (new NOT NULL columns `property_main_type` / `property_subtype`). | Seed now fills them. |

## 3. Location (City) filter and search: problems found and fixed

Reproduced first with realistic data (`Nashik`, `nashik`, `Nashik ` all in the table).

| # | Problem | Before | After |
|---|---|---|---|
| 1 | City drop-down listed the same city several times when it was typed differently | `Nashik`, `Nashik `, `nashik` as 3 entries | one entry per city |
| 2 | Picking "Nashik" missed listings spelled differently | 2 of 4 Nashik listings | 4 of 4 (compare ignoring case and stray spaces) |
| 3 | Searching the location exactly as the card shows it | `Nashik, Maharashtra` → **0 results** | 4 results |
| 4 | Multi-word search | `nashik villa` → 0 results | 2 results (every word must match) |
| 5 | `%` or `_` typed in the search box acted as wildcards | returned **every** listing | matched literally (0 results) |
| 6 | Breadcrumb link on the property page was not URL-encoded | cities with `&`, `#` etc. broke the filter link | encoded |
| 7 | A shared link such as `/?city=Pune` before the filter lists loaded | drop-down showed blank | shows the chosen city |
| 8 | Search box said "Name, **area** or type" but there is no area field | misleading | "Name, **city** or type" |
| 9 | New/edited properties could re-create the problem | free-text city | city is tidied on save and reuses the existing spelling |

Existing data is cleaned by `migrations/011_city_normalise.sql` (also adds a case-insensitive index). Run `npm run migrate`.

## 4. Credentials: nothing is leaking

| Checked | Result |
|---|---|
| `.env` files in the zip | none (only `.env.example` files, with empty or placeholder values) |
| Patterns for DB URLs with passwords, AWS/R2 keys, `sk_`, GitHub, Slack, Google API keys, private keys, JWTs, SMTP keys | no matches in source, scripts, docs, `render.yaml` or `dist/` |
| Secrets compiled into the frontend (`dist/`) | none; only the public API URL and (optional) public Google Client ID can be there |
| `.gitignore` | already ignores `.env`, `.env.*`, `dist/`, `uploads/` |
| API responses | never contain `password_hash`; `/auth/me` returns only id, name, email and the computed access |
| `render.yaml` | secrets are `sync: false` or `generateValue: true`, nothing hard-coded |
| Passwords | bcrypt (cost 12); login takes the same time for unknown e-mails |

Keep doing: never commit `.env`; delete `ADMIN_PASSWORD` from `.env` after `npm run create-admin`; if a key was ever pasted into a chat,
screenshot or commit, rotate it (Neon password, R2 keys, SMTP key, `JWT_SECRET`).

## 5. Known limitations (not changed, your call)

| Item | Why it is left | Option |
|---|---|---|
| Login token is kept in `localStorage` | Normal for a token-based SPA; React escapes output and the new CSP limits script sources, so the XSS risk is low | Move to an `HttpOnly` cookie (needs CSRF handling) |
| Sign-up says "an account with this email already exists" | Standard usability trade-off (allows checking whether an e-mail is registered) | Generic message + e-mail verification |
| Passwords need only 8 characters | Easy for customers | Raise to 10–12 for staff accounts |
| Budget filter reads the price text (`₹2.85 Cr`, `₹48 Lac`); a rent such as `₹25,000/month` is not a sensible "budget" match | Needs a product decision | Store price as a number and a unit |
| Old rows created by migration 007 have main type `Properties / Commercial Properties`, which the edit form's validator does not accept | Data decision | Re-save those listings, or rename the value to `Properties` |
| The Content-Security-Policy was written from reading the code and could not be tried in a real browser here | — | After deploying, open the site with DevTools → Console and look for "Refused to ..." messages. To roll back, delete that one header in `vercel.json`. |

## 6. Running the attack test yourself

```bash
cd backend
# throwaway database only! the test creates users, properties and enquiries
AUTH_RATE_LIMIT=1000 npm start                      # in one terminal
API=http://localhost:5000/api ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=... JWT_SECRET=<value from .env> npm run test:security
```
