# Publishing PropertyBricks on Vercel

This guide takes the site from a ZIP file on your computer to a live Vercel URL. The **frontend** (`frontend/`) is hosted on Vercel. The **backend** (`backend/`) can also be hosted on Vercel, or on Render; the database is hosted on Neon.

## Navigation

1. [How the pieces fit together](#1-how-the-pieces-fit-together)
2. [Before you start](#2-before-you-start)
3. [Step 1 – Put the project on GitHub](#3-step-1--put-the-project-on-github)
4. [Step 2 – Deploy the database and backend first](#4-step-2--deploy-the-database-and-backend-first)
5. [Step 3 – Import the project into Vercel](#5-step-3--import-the-project-into-vercel)
6. [Step 4 – Add environment variables](#6-step-4--add-environment-variables)
7. [Step 5 – Connect the backend to the Vercel URL (CORS)](#7-step-5--connect-the-backend-to-the-vercel-url-cors)
8. [Step 6 – Google sign-in (optional)](#8-step-6--google-sign-in-optional)
9. [Step 7 – Custom domain (optional)](#9-step-7--custom-domain-optional)
10. [Step 8 – Test the live site](#10-step-8--test-the-live-site)
11. [Updating the site later](#11-updating-the-site-later)
12. [Deploying with the Vercel CLI instead](#12-deploying-with-the-vercel-cli-instead)
13. [Troubleshooting](#13-troubleshooting)
14. [What changed in the project for Vercel](#14-what-changed-in-the-project-for-vercel)

Other documents: [Project README](../README.md) · [Security notes](../SECURITY.md) · [Performance notes](../OPTIMIZATIONS.md) · [Backend README](../backend/README.md) · [Frontend README](../frontend/README.md)

---

## 1. How the pieces fit together

| Part | Folder | Hosted on | Needs |
|---|---|---|---|
| Website (React + Vite) | `frontend/` | **Vercel** | `VITE_API_URL`, optional `VITE_GOOGLE_CLIENT_ID` |
| API (Express) | `backend/` | Vercel or Render | `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, SMTP settings |
| Database | – | Neon PostgreSQL | connection string |
| Media (optional) | – | Cloudflare R2 | R2 keys |

The browser loads the site from Vercel, and the site then calls the API. So **the backend must be live before the site can show any properties**, and the backend must allow the Vercel address (CORS).

## 2. Before you start

You need free accounts on: [GitHub](https://github.com), [Vercel](https://vercel.com), [Render](https://render.com) and [Neon](https://neon.tech). Optional: Google Cloud Console (Google sign-in), Brevo or another SMTP service (enquiry emails).

Nothing needs to be installed to deploy from GitHub. To try the build on your own computer first, install Node.js 22 and run:

```bash
cd frontend
npm install
npm run build      # must finish without errors; creates frontend/dist
```

## 3. Step 1 – Put the project on GitHub

1. Unzip the project and open a terminal in the `estate-platform` folder.
2. Create an **empty private repository** on GitHub (no README, no .gitignore).
3. Run:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR-USER/YOUR-REPO.git
git push -u origin main
```

The included `.gitignore` already keeps `.env`, `node_modules/` and `dist/` out of Git. Check that no `.env` file appears on GitHub. Never commit passwords.

## 4. Step 2 – Deploy the database and backend first

Create the Neon database, then deploy `backend/` using either option:

- **Vercel:** create a separate Vercel project with **Root Directory** `backend`. The included `backend/vercel.json` routes requests to the Express function. Add the backend environment variables listed in `backend/.env.example` in Vercel Project Settings. Vercel functions do not run the in-process email scheduler; invoke the protected jobs endpoint from an external scheduler if scheduled emails are required.
- **Render:** use Root Directory `backend`, build command `npm install`, and start command `npm start`.

Run `npm run migrate` against the production database (including migration `013_property_creator.sql`), and run `npm run create-admin` once. To enable property image uploads, configure `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_PUBLIC_URL` in the backend host. Open `<backend-url>/api/health`; it should answer `{"ok":true,...}`. On Render's free plan the first request after a period of inactivity can take about a minute.

## 5. Step 3 – Import the project into Vercel

1. In Vercel click **Add New… → Project** and pick your GitHub repository.
2. Under **Configure Project** set:

| Setting | Value |
|---|---|
| **Root Directory** | `frontend` (click *Edit* and choose the folder; this step is easy to miss) |
| Framework Preset | Vite (detected automatically) |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm install` |

These values are also written in `frontend/vercel.json`, so they are applied even if the form shows something different.

3. Open **Environment Variables** and add the variables from the next step **before** pressing **Deploy**.

## 6. Step 4 – Add environment variables

| Name | Value | Required |
|---|---|---|
| `VITE_API_URL` | `https://property-experts003-nayz.vercel.app/api` (include `/api`, no trailing slash) | **Yes** |
| `VITE_GOOGLE_CLIENT_ID` | your Google OAuth Client ID | Only for Google sign-in |

Image upload storage is configured on the backend, not the frontend. Keep the R2 access keys private in backend environment variables; never add them as `VITE_` variables.

Apply them to **Production** (and Preview if you use preview deployments).

> **Important:** Vite reads `VITE_` variables while the site is being **built**, not while it runs. After adding or changing one, open **Deployments → ⋯ → Redeploy** for the change to take effect.

Click **Deploy**. After a minute or two Vercel shows your address, such as `https://your-project.vercel.app`.

## 7. Step 5 – Connect the backend to the Vercel URL (CORS)

The API refuses requests from websites it does not know. In your backend host's environment settings, set `FRONTEND_URL` to the production frontend address. The production Vercel origin and `http://localhost:5173` are already allowed by the backend; set this variable to allow any additional frontend domains:

```
FRONTEND_URL=https://your-project.vercel.app
```

- Use the exact address from the browser, starting with `https://`, with no path.
- Several addresses (for example a custom domain too) are separated by commas: `https://your-project.vercel.app,https://www.yourdomain.com`
- Save, and redeploy the backend if your host requires it.

Vercel preview deployments get a different address each time, so they will not reach the API unless you add that address as well. Production only needs the main address.

## 8. Step 6 – Google sign-in (optional)

1. Google Cloud Console → **APIs & Services → Credentials** → your OAuth client (type *Web application*).
2. Under **Authorized JavaScript origins** add your Vercel address (and custom domain).
3. Make sure `GOOGLE_CLIENT_ID` is set on Render and `VITE_GOOGLE_CLIENT_ID` on Vercel, then redeploy the frontend.

If the variable is empty the Google button is simply hidden.

## 9. Step 7 – Custom domain (optional)

1. Vercel project → **Settings → Domains → Add**, type your domain.
2. Add the DNS records Vercel shows at your domain registrar (usually an `A` record for the root domain and a `CNAME` for `www`).
3. Wait for the status to turn green. HTTPS is issued automatically.
4. Add the new domain to `FRONTEND_URL` on Render and to Google's authorized origins, as above.

## 10. Step 8 – Test the live site

- [ ] Home page shows the property listings (if empty, see [Troubleshooting](#13-troubleshooting)).
- [ ] Open a property, then **refresh the page**. It must still load (this tests the single-page-app rewrite).
- [ ] Open `/contact` and `/admin` directly in the address bar.
- [ ] Register or sign in, then open `/admin` with the admin account.
- [ ] Send a test enquiry and confirm the email and the admin entry.
- [ ] Open DevTools → **Console**. There should be no red "Refused to …" messages (see the CSP note below).

## 11. Updating the site later

Every `git push` to `main` redeploys the site automatically.

```bash
git add .
git commit -m "Describe your change"
git push
```

Vercel keeps every earlier deployment. To undo a bad release, open **Deployments**, pick a good one and choose **Promote to Production** (or *Instant Rollback*).

## 12. Deploying with the Vercel CLI instead

```bash
npm i -g vercel
cd frontend
vercel login
vercel                 # first run: creates the project, answer the prompts
vercel env add VITE_API_URL production
vercel --prod
```

Run these from the `frontend` folder, because that is the folder Vercel builds.

## 13. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Build fails: `vite: command not found`, or `package.json` not found | Root Directory is not `frontend`. Settings → General → Root Directory. |
| Page loads but no properties; Network tab shows requests to `localhost` | `VITE_API_URL` was missing at build time. Add it, then **Redeploy**. |
| Console: "blocked by CORS policy" | Confirm the frontend origin is the production Vercel URL or is included in `FRONTEND_URL` (check `https`, spelling, `www`). Redeploy the backend after changing the variable. |
| Properties load very slowly the first time | Render's free plan was asleep. Wait about a minute, or use a paid/always-on plan. |
| 404 when refreshing `/admin` or `/property/…` | The rewrite in `frontend/vercel.json` is missing or the Root Directory is wrong. |
| Console: "Refused to load … Content Security Policy" | A source is not allowed in the CSP header in `frontend/vercel.json`. Add that host to the matching directive, or remove the header temporarily to confirm. |
| Google button missing | `VITE_GOOGLE_CLIENT_ID` not set on Vercel (redeploy needed). |
| Google sign-in fails after picking an account | Render's `GOOGLE_CLIENT_ID` must be the same value as Vercel's `VITE_GOOGLE_CLIENT_ID`; the Render log shows `Google token rejected: …` with the reason. Also run `npm run migrate` once (adds the `google_sub` column). |
| Camera says permission denied on the live site | The `Permissions-Policy` header in `frontend/vercel.json` must contain `camera=(self)`; redeploy after changing it. |
| Google says "origin_mismatch" | The Vercel address isn't listed under Authorized JavaScript origins. |
| Vercel preview URLs can't log in | Preview addresses aren't in `FRONTEND_URL`. Test on the production address. |
| Changing an environment variable has no effect | Vite bakes them in at build time. Redeploy. |

## 14. What changed in the project for Vercel

| File | Change |
|---|---|
| `frontend/vercel.json` | Added explicit `framework`, `installCommand`, `buildCommand` and `outputDirectory`. The catch-all rewrite now points to `/index.html` (the standard SPA setup). Security headers and caching are unchanged. |
| `frontend/package.json` | Added `"engines": { "node": "22.x" }` so Vercel builds with a known Node version. |
| `frontend/src/lib/api.js` | The Axios client uses `VITE_API_URL` as its base and appends endpoint paths such as `/properties`; set the production variable to the backend URL ending in `/api`. Its fallback is `http://localhost:5000/api` for local development. |
| `backend/src/server.js` | `FRONTEND_URL` entries are cleaned (trailing `/` removed, blanks ignored), so `https://your-project.vercel.app/` also works. |
| `backend/vercel.json`, `backend/api/index.js` | Route Vercel backend requests to the Express app as a serverless function. |
| `docs/VERCEL-DEPLOYMENT.md` | This guide. |
| `README.md`, `frontend/README.md` | Link to this guide; the Vercel section is updated. |

> The Content-Security-Policy in `frontend/vercel.json` has not been tested in a live browser. Check the console after your first deploy (Step 8). If something legitimate is blocked, adjust that one header.
