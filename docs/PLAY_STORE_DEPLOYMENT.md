# ChronoScape 3D — Install as App (PWA) & Google Play Store Deployment Guide

## 1. Install Immediately as an App (PWA)
ChronoScape 3D includes a Web App Manifest and Workbox Service Worker generated automatically on build (`npm run build`).
1. Deploy the static `dist/` folder to any HTTPS host (Vercel, Netlify, Cloudflare Pages, or GitHub Pages).
2. Open the site on **Android Chrome**, **iOS Safari**, or **Desktop Chrome/Edge**.
3. Tap **"Install App"** / **"Add to Home Screen"** — it launches full-screen offline with your IndexedDB data persisted locally.

## 2. Package for Google Play Store (`.aab`) via Capacitor
This project already includes `capacitor.config.ts` configured for `webDir: 'dist'`.

```bash
# 1. Build the production web bundle
npm run build

# 2. Install Capacitor & Android platform
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android

# 3. Sync web assets into the native Android project
npx cap sync android

# 4. Open in Android Studio to generate a signed App Bundle (.aab)
npx cap open android
```

In Android Studio:
1. Choose **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)**.
2. Create or select your upload keystore.
3. Upload the `.aab` to **Google Play Console** (Internal Testing → Closed Testing → Production).

## 3. Enabling Live Two-Way Google Calendar Sync
1. Create a free OAuth 2.0 Web Client ID in [Google Cloud Console](https://console.cloud.google.com/apis/credentials) with the **Google Calendar API** enabled.
2. Add your hosted app origin (or `http://localhost:5173`) to **Authorized JavaScript origins**.
3. Open ChronoScape 3D → **Settings & Sync**, paste the Client ID, and click **Sync Now**.
