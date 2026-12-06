# Backend
Express API with Neon PostgreSQL and optional Cloudflare R2 integration.
Run `npm install`, configure `.env`, then `npm run migrate`, `npm run seed`, `npm run dev`.

## Staff, permissions and "own work only"

Administrators add staff under **Admin → Staff & permissions** (name, email, phone, password) and tick, per module, what each person may do (View / Create / Edit / Delete). Staff only see the sidebar items they have View on, and the API enforces the same rules.

- Staff see only prospects, customers, visits, quotations and dashboard numbers for customers assigned to them (a customer is assigned to whoever converts the prospect). Unclaimed new leads are visible to staff with the Prospects permission so they can pick them up.
- The **Can see everyone's records** checkbox lifts that restriction for a given person.
- Administrators see everything, can filter the dashboard by staff member, reassign a customer from its profile, and read each staff member's activity.
- Staff can be deactivated (they are signed out immediately) or have their access removed.
- Run `npm run migrate` in `backend` (adds migration `008_staff_permissions.sql`). Staff that existed before keep their previous access.

## Automation

- **Scheduled emails** (India time): follow-up reminders to staff at 09:00, site-visit reminders to customers (for visits tomorrow) at 10:00, and a weekly dashboard digest to administrators on Monday at 08:00. Each email is recorded in `email_log`, so none is sent twice, even after a restart. They need the SMTP settings. Test them any time with `npm run jobs -- followups|visits|digest|all`, or as an administrator with `POST /api/jobs/run/all`.
- **Free hosting note:** a sleeping server cannot send on time. Either use an always-on plan or ping `POST /api/jobs/run/all` with the `x-cron-secret` header (set `CRON_SECRET`) from an external scheduler every 15 minutes or so.
- **Quotation PDFs:** Download PDF and Email to customer on every quotation (the customer's email must be recorded, or type another address).
- **Stage automation:** scheduling the first site visit moves a customer to Visited; creating the first quotation (after a completed visit) moves them to Quotation; accepting a quotation sets their interest to High. Each automatic move is labelled in the activity history.
- **Enquiry form protection:** 3 submissions per minute and 15 per hour per connection, 5 per day per phone number or email, a hidden bot-trap field, plus an overall limit of 300 API calls per minute per connection.
- **Indexes:** migration `009_automation_indexes.sql`; run `npm run migrate`.

## Lazy loading

- **Pages** are separate downloads (code splitting); the chart library only downloads when the dashboard opens.
- **Property listings** load 12 at a time (`GET /api/properties?limit=12&offset=0&q=&city=&type=&budget=&sort=`, answer `{ data, total }`); the next page loads as you scroll, with a "Show more" button as a fallback. Filters, search, budget and sorting run on the server. `GET /api/properties/facets` supplies the city and type menus without loading listings.
- **Admin lists**: Properties loads 20 at a time with server-side search; Enquiries loads 25 at a time (`GET /api/enquiries?limit=25&offset=0`). Prospects and customers were already paged.
- **Dashboard**: the summary cards and monthly chart load first; the performance, breakdown and activity sections are requested only when they scroll near the screen (`GET /api/analytics?section=summary|performance|breakdown|activity`).
- **Images** below the first photo use native lazy loading. Property pickers inside dialogs fetch their list only when a dialog first opens.

## Property image uploads

The property form accepts up to 12 images per listing. Photos up to 20 MB are resized and compressed on the device before upload (the resulting upload must be 4 MB or smaller); the API validates and sends each photo to R2. Staff need the Properties **Create** permission to upload photos to listings they create, or **Edit** permission to upload to other listings; administrators can upload to any listing. Uploads require Cloudflare R2 configuration (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_PUBLIC_URL`) and migration `013_property_creator.sql`.

## Client listings and 360° tours

- `routes/listings.js` (`/api/listings`): signed-in people create, read, edit and delete only their own listings; anything else answers 404. Owner details live in `listing_owners`, never in `properties`.
- `routes/panoramas.js` (`/api/panoramas`): rooms and arrows of a tour. The browser prepares each panorama, sends it through the API, and `/commit` verifies the R2 object before saving. Panorama uploads are limited to 4 MB to fit the Vercel request-body limit; viewer images are streamed through the API so WebGL does not depend on R2 CORS.
- `GET /api/properties/:id/tour` (public, cached): rooms and arrows of a visible listing. `GET /api/crm/client-listings/:propertyId`: owner details and leads, administrators only, every view is written to `crm_audit_log`.
- Migrations: `014_client_listings.sql`, `015_panoramas.sql`. Settings: `LISTING_AUTO_PUBLISH`, `MAX_LISTINGS_PER_USER`, `LISTING_SUBMIT_GAP_SECONDS`, `MAX_PANORAMA_SCENES`; API CORS must allow the deployed frontend origin.
- Scripts: `npm run explain` (query plans of the public pages), tests: `test:listings`, `test:images`, `test:panoramas`, `test:security`.

---
© 2026 PropertyBricks. All Rights Reserved. Proprietary software; see the root [`LICENSE`](../LICENSE).
