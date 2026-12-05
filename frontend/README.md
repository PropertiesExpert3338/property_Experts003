# Frontend
React + Vite + Material UI. Run `npm install` then `npm run dev`.
Set `VITE_API_URL` to your Express API base URL (and `VITE_GOOGLE_CLIENT_ID` for Google sign-in). Build with `npm run build`, then `npm run bundle-report` to check that the 360° viewer (Pannellum) stays out of the first-load bundle.

Pages: `/list-property` and `/my-listings` (signed-in users), 360° tour editor `components/tour/TourEditor.jsx` (used by the upload page and the admin property form), public viewer `components/tour/TourViewer.jsx` (loaded only when a visitor presses **View 360° tour**).

© 2026 PropertyBricks. All Rights Reserved. Proprietary software; see the root [`LICENSE`](../LICENSE) and [`BRAND-LICENSE.md`](../BRAND-LICENSE.md).
