# propertybricks – Performance Optimizations

This document lists every optimization in the project, where it lives, what it does and what you gain from it.
Items marked **Already there** were in your project before and are kept; everything else is **New** in this version.

## How to apply

| Step | Command | Why |
|---|---|---|
| 1 | `cd backend && npm install` | Installs the new `compression` package |
| 2 | `cd backend && npm run migrate` | Creates the new listing indexes (`010_performance_indexes.sql`, safe to run again) |
| 3 | `cd frontend && npm install && npm run build` | Builds the optimized frontend (`dist/`) |
| 3b | `cd backend && npm run migrate` (again, on a Neon branch first) | Also creates `014_client_listings.sql`, `015_panoramas.sql` (client listings, tours) and `016_price_lakh.sql` (faster price search); see the README rollout steps |
| 4 | Redeploy backend (Render) and frontend (Vercel) | `vercel.json` now also sets the cache headers |

---

## 1. Loading less code (JavaScript)

| # | Optimization | Status | Where | What it does | Use / benefit |
|---|---|---|---|---|---|
| 1 | Route-level lazy loading | Already there | `App.jsx` | Every page is a separate file loaded with `lazy()` | Visitors download only the page they open |
| 2 | Lazy admin dashboard sections | Already there | `DashboardPage.jsx` | Charts and sections load when scrolled near | The 490 kB chart library never loads for normal visitors |
| 3 | Lazy plot calculator | **New** | `PropertyDetail.jsx` | The calculator is loaded only when the property has a saved plot (or you are an admin) **and** you scroll near it | Property page chunk fell from 26 kB to 12 kB; most visitors never download the calculator (15 kB) |
| 4 | Lazy customer workspace and dialogs | **New** | `CustomersPage.jsx`, `CustomerProfile.jsx`, `VisitedStage.jsx`, `QuotationStage.jsx` | The customer profile, visit dialog and quotation dialog download only when opened | Customers page chunk fell from 49 kB to 5 kB |
| 5 | Vendor chunk splitting | **New** | `vite.config.js` | React/router and axios get their own stable files | Returning visitors keep them cached after every deploy; only app code is re-downloaded |
| 6 | Modern build target, no debug code | **New** | `vite.config.js` | `es2020` output, `debugger` and `console.log/debug/info` removed in production, no license comments | Slightly smaller, faster files |
| 7 | Prefetch likely next pages | **New** | `lib/prefetch.js`, `App.jsx` | When the browser is idle, the Property and Contact pages are downloaded quietly (skipped on data-saver / 2G) | Next click opens instantly |

## 2. Images

| # | Optimization | Status | Where | What it does | Use / benefit |
|---|---|---|---|---|---|
| 8 | Native lazy images | Already there | `PropertyCard.jsx`, `PropertyDetail.jsx` | `loading="lazy"` and `decoding="async"` | Off-screen photos are not downloaded |
| 9 | Responsive images (`srcset`) | **New** | `lib/img.js`, `PropertyCard.jsx`, `PropertyDetail.jsx` | Unsplash photos are requested at 480 / 800 / 1200 px and in WebP/AVIF (`auto=format`); the browser picks the size that fits | Phones stop downloading desktop-sized photos |
| 10 | Image width/height + skeleton cards | **New** | `PropertyCard.jsx`, `Home.jsx` | Reserved space (4:3) and placeholder cards while loading | No layout jumping (better CLS), feels faster than a spinner |
| 11 | Priority for the main photo | **New** | `PropertyDetail.jsx` | First gallery photo uses `fetchPriority="high"` | Main photo shows sooner |
| 12 | Responsive hero image + preload | **New** | `styles.css`, `index.html` | 800 / 1400 / 2000 px hero depending on screen, preloaded in the HTML | Faster first screen, much smaller on phones |

## 3. Rendering and fonts

| # | Optimization | Status | Where | What it does | Use / benefit |
|---|---|---|---|---|---|
| 13 | `React.memo` on listing cards | **New** | `PropertyCard.jsx` | A card re-renders only when its own data changes | Loading the next page does not repaint the cards above |
| 14 | `content-visibility: auto` | **New** | `PropertyCard.jsx`, `styles.css` | The browser skips layout and paint for cards and footer far off-screen | Faster scrolling and first render on long lists |
| 15 | Non-blocking fonts | **New** | `index.html` | Google Fonts stylesheet loads in the background (`display=swap` was already set) | Text appears immediately; fonts no longer delay first paint |
| 16 | Early connections | **New** | `index.html`, `lib/prefetch.js` | `preconnect` to the image host and to the API server | First API call and first photo start faster |

## 4. Fewer and smarter network requests

| # | Optimization | Status | Where | What it does | Use / benefit |
|---|---|---|---|---|---|
| 17 | Paged listings (12 at a time) | Already there | `usePaged.js`, backend `GET /properties` | Only one page is fetched | Small responses |
| 18 | Debounced search | Already there | `Home.jsx` | Waits 300 ms after typing | Fewer API calls while typing |
| 19 | **Infinite scroll fix** | **New (bug fix)** | `lib/useInView.js` | The scroll observer now attaches even when its element appears after data loads. Before, listings only grew when you clicked "Show more" | The next page now loads automatically while scrolling |
| 20 | In-memory GET cache | **New** | `lib/api.js` (`cachedGet`) | Repeat requests within 30–60 s are answered from memory; identical simultaneous requests share one call; cleared on sign-in/out and after any change | Going back to the list is instant; fewer server calls |
| 21 | Hover prefetch | **New** | `PropertyCard.jsx`, `lib/prefetch.js` | Hovering, focusing or touching a card loads that property's page code and data | Property page opens with no waiting |
| 22 | Cancel unwanted requests | **New** | `usePaged.js` | Requests made obsolete by new filters, or by leaving the page, are aborted | No wasted bandwidth, no out-of-order results |
| 23 | Long-term caching headers | **New** | `vercel.json` | `/assets/*` is cached for a year (`immutable`); file names change when content changes | Repeat visits download almost nothing |

## 5. Backend and database

| # | Optimization | Status | Where | What it does | Use / benefit |
|---|---|---|---|---|---|
| 24 | Response compression (gzip) | **New** | `server.js` | All JSON responses are compressed | Much less data over the network (JSON often shrinks 70–90 %) |
| 25 | Server-side TTL cache with request merging | **New** | `lib/cache.js`, `routes/properties.js` | Listings, property pages, plots and filters are kept in memory for 30–120 s; 50 simultaneous identical requests cause one database query; cleared on every create / edit / delete / plot change | Far fewer Neon queries and faster answers, also after Render wakes up |
| 26 | Parallel queries | **New** | `routes/properties.js` | The match count and the page of ids now run at the same time | Listing request is one database round-trip shorter |
| 27 | ETag / 304 revalidation | **New** | `routes/properties.js` | `Cache-Control: no-cache` + ETag on public reads | Unchanged data costs an empty 304 reply |
| 28 | Dashboard cache (30 s) | **New** | `routes/analytics.js`, `lib/cache.js` | Heavy dashboard queries are reused for 30 s. The key includes role, staff scope, period and section, so staff never see each other's numbers | Dashboard opens faster and costs less database work |
| 29 | Listing indexes | **New** | `migrations/010_performance_indexes.sql` | Indexes matching the default "Featured" sort, the "Largest area" sort, the city filter and the photo lookup | Database reads the first page straight from an index |
| 30 | Keep-alive timeouts | **New** | `server.js` | Node keeps connections open longer than Render's load balancer | Avoids sporadic 502 errors |
| 31 | Existing: rate limit, connection pool, targeted indexes (009), photos fetched only for the page's ids, public `max-age` on filters | Already there | `server.js`, `config/db.js`, migrations | – | Kept as is |

---

## Verified results

Measured on this project (production build, headless Chrome against a mock API):

| Check | Result |
|---|---|
| Home page loads 12 cards; no console errors | Pass |
| Plot calculator, dashboard and chart code are **not** downloaded on the home page | Pass |
| Property page code is prefetched while idle | Pass |
| Scrolling loads the next page automatically (original build: stayed at 12 cards with 0 extra requests) | Pass, now 40 |
| Hovering a card prefetches that property; opening it makes 0 extra requests | Pass |
| Property without a saved plot never downloads the calculator; with a plot it loads on demand | Pass |
| Returning to the list reuses the cached first page (no new request) | Pass |
| Server: repeat listing request hits the database 0 times; conditional request returns 304 | Pass |
| Server: 3 simultaneous identical requests cause 1 query; "not found" and writes during a fetch are never cached | Pass |

| Build size | Before | After |
|---|---|---|
| First-load JavaScript + CSS (gzip) | about 142 kB | about 141 kB (same; the gain is better caching) |
| Property page chunk | 26.1 kB | 12.4 kB (+ calculator 14.9 kB only when needed) |
| Customers page chunk | 49.4 kB | 4.7 kB (+ profile 29.8 kB only when a customer is opened) |

## Client listings and 360° tours: guardrails (Tasks 9 to 13)

The new features must not slow down anyone who does not use them. Each guarantee below is a property of the code (checked by reading it); the measurements at the end are what you run to prove it.

| # | Guarantee | Where | How it is kept |
|---|---|---|---|
| 1 | Pannellum and the tour code never load with the main bundle | `TourSection.jsx`, `TourViewer.jsx`, `TourEditor.jsx` | `TourViewer` is `React.lazy`; Pannellum and its CSS are imported dynamically inside it; `vite.config.js` has no manual chunk for it. `npm run bundle-report` fails if Pannellum shows up in the files `index.html` loads |
| 2 | Pages are lazy | `App.jsx`, `ListProperty.jsx`, `PropertyForm.jsx` | `ListProperty`, `MyListings`, `SignInDialog` are `lazy()` routes; `TourEditor` is `lazy()` in both forms; `TourViewer` is `lazy()` in the editor and on the property page |
| 3 | A listing without a tour costs nothing extra | `routes/properties.js` | The listing answer carries one boolean, `has_tour` (an `EXISTS` on the indexed `panorama_scenes(property_id, sort_order)`). With `false` the page renders no tour block and makes no tour request |
| 4 | A listing with a tour downloads nothing until the visitor presses "View 360° tour" | `TourSection.jsx` | The button only; the tour JSON (`GET /properties/:id/tour`), the viewer code, Pannellum and the pictures all start on click |
| 5 | The tour answer is cached and cleared on every edit | `routes/properties.js`, `routes/panoramas.js` | `publicCache` key `tour:<id>`; every panorama write calls `publicCache.clear()`; "no tour" is never cached |
| 6 | Panorama files are cached for a year | `lib/r2Presign.js` | Keys are random per upload and never reused, and the upload link signs `Cache-Control: public, max-age=31536000, immutable`, so R2 and the browser keep them |
| 7 | No panorama work on the API server | `routes/panoramas.js` | The browser uploads straight to R2 with a 5-minute link; the server only signs, then reads the first 256 KB of the object to check it. Resizing happens in the visitor's own browser (`lib/panoramaPrep.js`, Web Worker) |
| 8 | Public list queries keep their shape | `routes/properties.js` | Only `AND p.listing_status = 'published'` was added. Almost every row is published, so it is a cheap row filter, not an index lookup; migration 014 adds the partial index `idx_properties_not_published` (only the few hidden rows) for the admin "Pending" view. `npm run explain` shows the real plan |

### Before / after

Run these on the finished build and fill the *After* column. *Before* was measured on the `dist/` shipped in `property_Experts003_tasks1-11.zip`, which was built before any panorama code existed (no Pannellum anywhere in it).

| Measurement | How | Before | After |
|---|---|---|---|
| First-load JS + CSS, raw | `cd frontend && npm run build && npm run bundle-report` | 459,021 bytes (index 232,464 + vendor-react 165,261 + vendor-http 60,079 + css 1,217) | **459,389 bytes** (+368, inside the "few hundred bytes" limit) |
| First-load JS + CSS, gzip | same command | 151,947 bytes | **152,069 bytes** (+122) |
| Pannellum in the first-load files | same command (exit code) | none | **none** (`bundle-report` prints OK) |
| Chunks that contain Pannellum | same command, second list | none | **`pannellum` 53.9 kB raw / 17.0 kB gzip + `TourViewer` 3.6 kB + 9.3 kB CSS**, all lazy |
| `GET /properties` count + page of ids | `cd backend && npm run explain` (run once before applying 014, once after) | not measured here | not measured here: needs a Neon branch with real data (a seeded database of 8 listings is too small to show a difference) |
| `GET /properties/:id`, with and without `has_tour` | `npm run explain` (both variants are printed) | not measured here | not measured here |
| Lighthouse (mobile) Home and a property page without a tour | Chrome DevTools, Lighthouse, Mobile, on the preview deploy | not measured here (needs a deployed preview) | not measured here |

Pass when: the first-load size is unchanged to within a few hundred bytes, Pannellum is only in a lazy chunk, the `EXPLAIN` times are within noise, and the Lighthouse performance score does not drop.

## Deliberately not done, and ideas for later

| Topic | Why not now | Suggestion |
|---|---|---|
| Caching the user lookup in `middleware/auth.js` | It re-reads the user on every request so deactivated accounts are signed out instantly. Caching would weaken that | Keep as is |
| Resizing images stored in Cloudflare R2 | Their links cannot be resized by changing the URL | Upload WebP at 2–3 sizes, or enable Cloudflare Image Resizing, then extend `lib/img.js` |
| Price filter/sort | The price is parsed from text (`₹2.85 Cr`) for every row | Add a numeric `price_lakh` column when the table grows beyond a few thousand rows |
| Server cache on several servers | The cache lives in one process (fine for one Render instance) | Use Redis with the same `wrap` / `clear` interface if you scale out |
| Use Neon's pooled connection string | Reduces connection time on a cold start | Use the `-pooler` host for `DATABASE_URL` |
| Existing warning (not changed) | `routes/crm.js` passes `validate: { keyGeneratorIpFallback: false }`, which express-rate-limit 7.5 does not know; it only logs a message at start-up | Remove that option, or upgrade express-rate-limit to v8 |

### Review changes (after Tasks 1 to 15)

Found while running every test suite against a real PostgreSQL 16 database and the built site in a real browser.

| # | Change | Where | Why |
|---|---|---|---|
| R1 | **Price filter and price sort read a stored number** | `migrations/016_price_lakh.sql`, `routes/properties.js` | The price text (\"₹2.85 Cr\") was turned into a number with two regular expressions for every row on every budget filter or price sort. It is now a generated, indexed column `price_lakh` (285 for \"₹2.85 Cr\"), the same values as before. Run `npm run migrate` once. It changes nothing for visitors but keeps these searches fast as the catalogue grows |
| R2 | **Pexels photos are resized like Unsplash photos** | `frontend/src/lib/img.js`, `index.html` | Phones downloaded the full 1400 px Pexels photo; now they get the 240 to 1200 px size they need. A `preconnect` to `images.pexels.com` was added |
| R3 | **A mistake on the \"List your property\" form no longer starts the 30 second wait** | `routes/listings.js` | `skipFailedRequests: true`: only a saved listing counts towards the limit, so a typo (400) does not lock the person out |
| R4 | `API_RATE_LIMIT` setting (default 300 per minute, unchanged) | `server.js`, `.env.example` | Lets the security tests run without being throttled by the general limit |
| R5 | Brand name in page titles, footer, emails and quotation PDFs | several files | They still said \"propertybricks\" while the header shows propertiesExperts. Legal and copyright lines were left as they are |

### Round 3

| # | Change | Where | Why |
|---|---|---|---|
| S1 | First 3 listing photos load at once (`eager`, high priority) | `PropertyCard.jsx`, `Home.jsx` | They were lazy like the rest, which delayed the first visible picture |
| S2 | Uploaded photos are resized to 1600 px at quality 0.78 (was 1920 / 0.82) | `lib/listingImageUpload.js` | Smaller files: faster uploads and faster pages for every visitor. Photos are shown at most about 1200 px wide |
| S3 | Photos are shrunk when chosen, 4 uploaded at once, and the server's save checks run in parallel | `lib/listingImageUpload.js`, `services/propertyShared.js` | Less waiting after pressing Save |
| S4 | Keep-alive ping every 10 minutes | `.github/workflows/keep-api-awake.yml` | Stops Render's free plan sleeping, which caused the longest waits. Needs the `API_URL` variable (see the file) |
<<<<<<< HEAD
=======
<<<<<<< HEAD
>>>>>>> 39a8e994608b66329abbacafeb5aeb5320be2426

### Round 4 (360° tours)

| # | Change | Where | Why |
|---|---|---|---|
| T1 | 360° pictures are prepared at 3072 x 1536 (was 4096 x 2048), WebP 80% | `lib/panoramaPrep.js` | Roughly half the bytes and a lighter GPU upload, so a room appears sooner, especially on phones. The server still accepts up to 4096 |
| T2 | The tour's room list, viewer code, Pannellum and first picture start together (and on hover/touch, before the click) | `components/tour/TourSection.jsx`, `lib/prefetch.js` | They used to load one after the other |
| T3 | After a room shows, the rooms its arrows lead to are downloaded quietly | `components/tour/TourViewer.jsx` | Tapping an arrow opens the next room at once |
| T4 | Room picture and preview upload at the same time | `components/tour/TourEditor.jsx` | Saves the preview's separate wait |
<<<<<<< HEAD
=======
=======
>>>>>>> 31d616eafc015e14f4b98ebc8b4ba3c6a6dce892
>>>>>>> 39a8e994608b66329abbacafeb5aeb5320be2426
