# ChronoScape 3D — Personal Time, Audit & Project Command Center

An interactive 3D personal time & life manager built with **React, TypeScript, Vite, Three.js, Tailwind CSS, Dexie (IndexedDB), and PWA**—designed to expose where your time is **spent**, **wasted**, and **unutilized**, and ready for **Cloudflare Pages**, **PWA install**, and **Google Play Store (Capacitor)**.

## Highlights
- **3D Time-City Skyline:** Days as luminous avenues; productive blocks rise as beveled glass towers, wasted time appears as coral hazard prisms, and open opportunity gaps pulse as cyan blueprint pads.
- **3D Spatial Calendar:** Tilted frosted-glass weekly timeline with a live "Now" laser plane and elevated schedule cards.
- **Hybrid Time Capture & End-of-Day Audit:** 1-tap Live Focus Timer + Quick-Log + guided Plan vs. Actual daily review.
- **Smart Opportunity Finder:** Automatically detects open windows and matches unscheduled tasks/workouts based on priority, fit, and domain weekly targets.
- **Project Progress Command Center:** Tracks milestones, hours vs. target, and health status (`On Track`, `At Risk`, `Stalled`).
- **Local-First + Calendar Sync:** 100% offline via IndexedDB, JSON backup/restore, `.ics` import/export, and client-side Google Calendar OAuth sync.

## Local Development
```bash
npm install
npm test
npm run dev
```

## Deploy to Cloudflare Pages
1. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select `allyyeo/chronoscape-3d`.
3. Use these build settings:
   - **Framework preset:** Vite
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Click **Save and Deploy**. Every future push to `main` will auto-deploy!

## Google Play Store Packaging
See [docs/PLAY_STORE_DEPLOYMENT.md](docs/PLAY_STORE_DEPLOYMENT.md) for Capacitor Android `.aab` instructions.
