# propertybricks — Real Estate Demo Platform

**© 2026 PropertyBricks. All Rights Reserved.** Proprietary software owned by Tanmay Nirgude and Sahil Somani. See [Ownership, copyright and licensing](#ownership-copyright-and-licensing).

<!-- Website: [Your Website URL] -->

A starter project using React + Vite + Material UI, Node.js + Express, Neon PostgreSQL, Vercel, Render and optional Cloudflare R2.

> **Important:** Property listings, prices, locations and descriptions are illustrative demo data, not verified offers. Replace them before production use.

## Project structure

- `frontend/` — React + Vite + MUI property catalogue and detail pages.
- `backend/` — Express REST API, Neon connection pool, SQL migration, demo seed and R2 bulk uploader.
- `backend/migrations/` — database schema (`001_init.sql`) plus users, enquiries and saved plots (`002_auth.sql`). `npm run migrate` applies them all.
- `backend/scripts/seed.js` — inserts illustrative demo property data and image references.
- `backend/scripts/bulkUpload.js` — uploads local media to R2 and records metadata in Neon.

> **Security:** see [`SECURITY.md`](SECURITY.md) for the review, what was fixed, and how to run the attack test (`npm run test:security` in `backend/`).

## Local setup

### 1. Backend

```bash
cd backend
cp .env.example .env
npm install
```

Fill `DATABASE_URL` in `backend/.env` using your Neon connection string. Run:

```bash
npm run migrate
npm run seed
npm run create-admin   # see "Accounts and permissions" below
npm run dev
```

API health check: `http://localhost:5000/api/health`  
Properties: `http://localhost:5000/api/properties`

### 2. Frontend

In another terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Set `VITE_API_URL=http://localhost:5000/api`. The site reads all listings from the API, so the backend must be running (and migrated and seeded) for properties to appear.

## Accounts and permissions

There are two roles, enforced by the API (the UI only mirrors the rules):

| | Visitor / `user` | `admin` |
|---|---|---|
| Browse properties, see saved plot layouts and results | yes | yes |
| Send enquiry and contact forms | yes | yes |
| Add, edit or delete properties | no | yes |
| Draw, save or remove a plot layout | no | yes |
| See and manage enquiries | no | yes |
| Use the CRM (prospects, customers, visits, quotations) | no | yes (CRM staff role also can) |
| Give someone CRM access (Admin → Team) | no | yes |

- Anyone can create a `user` account at `/register`. The role is never read from the request, so nobody can sign up as an admin.
- Create the admin from the backend: set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (10+ characters) and optionally `ADMIN_NAME` in `backend/.env`, run `npm run create-admin`, then delete `ADMIN_PASSWORD` from `.env`. Running it again for the same email resets that admin's password.
- **Google sign-in** (optional): in Google Cloud Console create an OAuth client of type *Web application*, add `http://localhost:5173` and your Vercel URL under *Authorized JavaScript origins*, then put the Client ID in `backend/.env` as `GOOGLE_CLIENT_ID` and in `frontend/.env` as `VITE_GOOGLE_CLIENT_ID` (also set `GOOGLE_CLIENT_ID` on Render and `VITE_GOOGLE_CLIENT_ID` on Vercel). Run `npm install` and `npm run migrate` in `backend` (adds migration `005_google.sql`). Google accounts are always plain `user`s; if the Google email matches an existing account it is linked to it, so an admin can sign in with Google too. Without the variables the button is simply hidden.
- Sign-up rejects mistyped popular domains (for example `gmai.com`, `gmial.com`, `gmail.con`) and suggests the corrected address.
- Set `JWT_SECRET` (32+ random characters) in production. On Render, `render.yaml` generates one for you. Sessions last 7 days (`JWT_EXPIRES_IN`).
- Roles are re-read from the database on every request, so removing or demoting an account takes effect immediately.
- Admin area: sign in, then open `/admin`. CRM staff are regular accounts that an admin has given CRM access under **Admin → Team**; they only see the CRM.

## CRM

Open **Admin → CRM**. The whole journey is stored in PostgreSQL (`migrations/004_crm.sql`); run `npm run migrate` to add it. Existing enquiries are turned into prospects automatically by that migration.

1. **Prospects** — every enquiry or contact form creates a prospect automatically. A second enquiry from the same phone number or email is added to the same open prospect (its enquiry history is kept) instead of creating a duplicate. Search by name, phone or email; newest enquiry first.
2. **Convert to Customer** — asks for confirmation, then, in one database transaction, creates the customer, marks the prospect *Converted* and writes the audit trail. The same prospect can never be converted twice, even if two people click at once.
3. **Customers** — open a customer to see a clickable three-step progress bar: **Conversation → Visited → Quotation**. Clicking a step only changes what you're viewing; the customer's real stage is stored in the database and changes only through the buttons below.
   - *Conversation*: log calls, WhatsApp, emails, meetings and notes (with optional follow-up date), plus requirements and level of interest. **Move to Visited** needs at least one conversation and the site-visit details.
   - *Visited*: schedule, reschedule and complete visits, with feedback and notes. **Move to Quotation** needs at least one visit marked *Completed*, plus the quotation details.
   - *Quotation*: Final quoted = Base + Additional − Discount; difference = Final quoted − Customer offer (this is **not** profit). Every save keeps a negotiation-history entry; **New version** adds a revision without touching earlier ones. *Accepted* requires the final agreed amount.
4. Nothing is ever deleted when a customer moves forward, and the **Activity log** at the bottom of the profile shows who did what and when.

## Enquiry emails

Every enquiry (property page) and contact message is saved, then emailed to the addresses in `ENQUIRY_NOTIFY_TO` (comma-separated, e.g. two addresses). The email has the visitor's name, phone, email and message if given, the property they picked with a link to its page, and the time. Replying to the email goes to the visitor when they entered an email.

Set these in `backend/.env` (and in Render's environment settings): `ENQUIRY_NOTIFY_TO`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. Any SMTP service works; Brevo's free plan with port 2525 is a good fit because Render's free plan blocks ports 25, 465 and 587. `MAIL_FROM` must be a sender address verified with your SMTP service. Run `npm run migrate` once to add the tracking column.

If mail isn't configured or the mail service is down, the visitor's form still succeeds and the enquiry appears in the admin dashboard (marked "Email not sent" when sending failed).

## Deployment

### Neon PostgreSQL
1. Create a Neon project and database.
2. Copy its pooled or direct connection string with SSL enabled.
3. Set it as `DATABASE_URL` in Render.
4. Run `npm run migrate` from the backend directory against the production database.
5. Run `npm run seed` once only if you want the demo records.

### Render backend
- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`
- Environment variables: `NODE_ENV=production`, `DATABASE_URL`, `FRONTEND_URL` (your Vercel origin), `JWT_SECRET`, `GOOGLE_CLIENT_ID`, and the R2 variables (needed for listing photos and 360° tours). The optional listing/tour limits are in `render.yaml` and explained in "List your property and 360° tours".
- Render free web services can spin down when idle and have ephemeral local filesystems. Do not store user uploads on the Render filesystem.

### Vercel frontend
- Root directory: `frontend`
- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Environment variables: `VITE_API_URL=https://YOUR-RENDER-SERVICE.onrender.com/api` and `VITE_GOOGLE_CLIENT_ID` (same value as the backend `GOOGLE_CLIENT_ID`)
- `vercel.json` includes an SPA rewrite.

## Cloudflare R2 media storage

Create a bucket, configure a custom public domain for public assets, and create an R2 API token restricted to the bucket. Add these to Render (and local backend `.env` for migration):

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_PUBLIC_URL`

Put local files under `backend/uploads/` or set `UPLOAD_ROOT` to your folder. Then run:

```bash
cd backend
npm run bulk-upload
```

The uploader supports images, common video formats and PDFs, uses multipart uploads, and records metadata in Neon. It preserves relative folder paths as object keys. It skips objects already registered in the metadata table; keep source files until you verify the upload. For robust production migration, add checksums, R2 object existence checks, resumable logs, and retry/backoff before large-scale runs.

For private files, do not expose a public R2 bucket URL. Use authenticated authorization and short-lived presigned URLs instead. The sample app uses public demo image references.

## List your property and 360° tours

Signed-in visitors (Google or email) can list their own property from **List your property** (`/list-property`) and manage it under **My listings**. Admins see a **Client** chip, owner details and the leads of each client listing under Admin → Properties. Rooms can be added as a 360° tour (Upload Panorama); visitors open it with **View 360° tour** on the property page.

### Settings (backend `.env` locally, Render environment variables in production)

| Variable | Default | What it does |
|---|---|---|
| `LISTING_AUTO_PUBLISH` | `true` | `true`: a client's listing is live at once and an admin can unpublish it. `false`: it waits as "pending" until an admin publishes it |
| `MAX_LISTINGS_PER_USER` | `10` | Most listings one account can have |
| `LISTING_SUBMIT_GAP_SECONDS` | `30` | Wait between two new listings from one account |
| `MAX_PANORAMA_SCENES` | `8` | Most rooms in one tour |
| `GOOGLE_CLIENT_ID` (backend) and `VITE_GOOGLE_CLIENT_ID` (frontend) | empty | Needed for the "Continue with Google" button in the sign-in pop-up |
| `R2_*` | empty | Photos and panorama pictures are stored in R2; the upload page needs them (see the R2 section above) |

### R2 CORS rule (required for listing photos and 360° tours)

Listing photos and panorama pictures go from the browser straight to R2, so the bucket needs a CORS rule for your frontend origin. In Cloudflare: R2 → your bucket → Settings → CORS policy:

```json
[
  {
    "AllowedOrigins": ["https://YOUR-FRONTEND-DOMAIN", "http://localhost:5173"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["Content-Type", "Cache-Control"],
    "MaxAgeSeconds": 3600
  }
]
```

Use the exact origin (no trailing slash, no `*`). Without `PUT`, uploads fail in the browser; without `GET`, the picture downloads but the viewer cannot draw it. If the bucket is served through a custom domain, the rule must be applied to that bucket, and `R2_PUBLIC_URL` must be that domain.

### Rollout: migrations first, on a branch

1. In Neon, create a **branch** of the production database and set its connection string as `DATABASE_URL` in `backend/.env`.
2. `cd backend && npm run migrate` runs `014_client_listings.sql`, `015_panoramas.sql` and `016_price_lakh.sql` (a stored price number that makes budget filters and price sorting fast; the public listing queries need it, so run migrations before deploying the new backend). Run it a second time: it must finish with no error (all are safe to repeat).
3. Check that existing listings are untouched: `SELECT listing_source, listing_status, COUNT(*) FROM properties GROUP BY 1,2;` should show only `admin | published`.
4. Run the tests against the branch. Start the API with `AUTH_RATE_LIMIT=1000 API_RATE_LIMIT=100000 LISTING_SUBMIT_GAP_SECONDS=1`, and give **each** suite a fresh database (the tests create users, enquiries and listings, and the second suite is confused by the first one's data) (see `SECURITY.md`, section 7): `npm run test:listings`, `npm run test:panoramas`, `npm run test:security`. Use a throwaway database for these, not production data.
5. Put the R2 variables and the CORS rule in place, deploy the backend (Render), then the frontend (Vercel).
6. Point `DATABASE_URL` in Render at production and run `npm run migrate` there once. Delete the Neon branch when you are done.
7. Smoke test on the live site: sign in with Google, list a property with a photo, a plot and two rooms with an arrow between them, open it on the public page, then unpublish and delete it from the admin and My listings pages.

Privacy: the owner's name, phone and residential address are stored in a separate table (`listing_owners`), are shown only to the owner and to administrators, and never appear in a public response. The upload page says so and the site footer repeats it.

## Property images

The demo catalogue contains 8 illustrative property listings and 24 distinct individual image URLs (three unique photos per property), sourced from individual Unsplash and Pexels image endpoints. The images are remote references, not bundled image files. Before commercial use, review each source's current license and any attribution requirements, download/import approved originals, upload them to R2, and replace the remote URLs with your R2 URLs. The Pexels photo pages used as references identify the selected photos as free stock; licensing should still be rechecked before production use.

## Production checklist

- Restrict CORS to the exact deployed frontend origin.
- Keep `.env` out of Git; use secret environment variables.
- Authentication and admin-only writes are in place; review `JWT_SECRET` and the admin password before launch.
- Add server-side upload validation, MIME sniffing, per-user quotas and rate limits. (Done for client listings and panoramas: type, size and real pixel-size checks, per-user limits and rate limits; see "List your property and 360° tours".)
- Set the R2 CORS rule (GET, HEAD, PUT from your frontend origin) before enabling 360° tours.
- Decide `LISTING_AUTO_PUBLISH` (`true` = live at once, `false` = admin approval first).
- Use private buckets and signed URLs for non-public documents.
- Add backups and database migration discipline.
- Verify every demo price, address and availability field before replacing demo labels.
- Check current free-tier limits; free services are not uptime guarantees.

## Performance
See [OPTIMIZATIONS.md](OPTIMIZATIONS.md) for every optimization, where it lives and how to apply it (including the new `010_performance_indexes.sql` migration and `npm install` in the backend).

## Ownership, copyright and licensing

**Project:** PropertyBricks
**Owners:** Tanmay Nirgude and Sahil Somani
**Copyright:** © 2026 PropertyBricks. All Rights Reserved.

### Software licence

The PropertyBricks source code (frontend, backend, components, utilities, scripts, migrations and configuration) is **proprietary and not open source**. Copying, modifying, redistributing, sublicensing, hosting or commercially exploiting it without written permission is prohibited. The full terms are in [`LICENSE`](LICENSE). Source files carry a short copyright header pointing to it. The `package.json` files declare `"license": "UNLICENSED"`, the npm convention for proprietary packages.

### Logo and brand assets

The PropertyBricks logo mark (a geometric house/building symbol in green and golden-brown), wordmark and brand identity are original, proprietary brand assets. They may not be reproduced, modified, used commercially or redistributed without written permission. See [`BRAND-LICENSE.md`](BRAND-LICENSE.md). No trademark registration is claimed or implied. The wordmark is set in the third-party font Newsreader (see below), which stays under its own licence.

### Third-party components

PropertyBricks does not claim ownership of third-party code, fonts, images or icons. They remain under their own licences. The full list, including transitive packages, is in [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md). The direct dependencies are:

| Frontend package | Licence | | Backend package | Licence |
|---|---|---|---|---|
| react, react-dom | MIT | | express, cors, compression, helmet | MIT |
| react-router-dom | MIT | | express-rate-limit | MIT |
| @mui/material, @mui/icons-material | MIT | | jsonwebtoken, bcryptjs | MIT |
| @emotion/react, @emotion/styled | MIT | | pg, pdfkit, mime-types | MIT |
| axios | MIT | | nodemailer | MIT-0 |
| recharts | MIT | | dotenv | BSD-2-Clause |
| vite, @vitejs/plugin-react (dev) | MIT | | @aws-sdk/client-s3, @aws-sdk/lib-storage | Apache-2.0 |
| | | | google-auth-library | Apache-2.0 |
| | | | nodemon (dev) | MIT |

Licences are as declared in `package-lock.json`. Other third-party resources used by the site:

- **Fonts:** Instrument Sans and Newsreader, loaded from Google Fonts at runtime (not bundled). Published by Google Fonts under the SIL Open Font License; confirm the current terms on fonts.google.com.
- **Photographs:** the hero image and demo listings hotlink photos from Unsplash and Pexels, which remain under the Unsplash License and Pexels License respectively. They are not owned by PropertyBricks. See "Property images" above.
- **Icons:** `@mui/icons-material` (MIT).
- **Google Identity Services:** the optional Google sign-in script is subject to Google's terms.

### Licensing contact

To request permission or a commercial licence, contact **PropertyBricks** (Tanmay Nirgude / Sahil Somani) at **sahilsomani654@gmail.com**.



run guid:
cd property_Experts003\backend
copy .env.example .env
npm install

DATABASE_URL=your Neon (or local Postgres) connection string
JWT_SECRET=any random text, 32 characters or more
FRONTEND_URL=http://localhost:5173
ADMIN_EMAIL=you@example.com
ADMIN_PASSWORD=a password of 10+ characters

npm run migrate        # creates the tables, including the new 016 price column

          # adds the 8 demo properties (optional, run once only)
npm run create-admin   # creates your admin login
npm run dev            # starts the API on http://localhost:5000

cd property_Experts003\frontend
copy .env.example .env
npm install
npm run dev

VITE_API_URL=http://localhost:5000/api