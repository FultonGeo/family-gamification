# Family Quest Hub — Self-Hosting & Production Setup Guide

This guide walks you through setting up a fresh instance of **Family Quest Hub** from scratch — from a blank database to a deployed, custom-domain PWA with push notifications, private baby-safe storage, 3D houses, and AI photo matching.

---

## Prerequisites
- **Node.js 20+** (22 recommended)
- **PostgreSQL database with PostGIS 3.x** (free tier on [Neon](https://neon.tech) works great)
- Optional for full production features:
  - **Google Cloud project** (Cloud Run + private Cloud Storage bucket + optional Maps 3D / Street View keys)
  - **Resend** account or a **Gmail App Password** (for Magic Link emails)
  - **Google AI Studio** key (for optional AI 3D House Photo Scanner & Owner AI Studio)

---

## 1. Clone, Install & Create `.env.local`

```bash
git clone https://github.com/<your-username>/family-gamification.git
cd family-gamification
npm install
cp .env.example .env.local
```

Generate a strong `AUTH_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Paste it into `.env.local` as `AUTH_SECRET=...`.

---

## 2. Database Setup (Neon PostgreSQL + PostGIS)

1. Create a PostgreSQL database (Neon enables PostGIS cleanly via `CREATE EXTENSION IF NOT EXISTS postgis;`, which `db:setup` runs automatically).
2. Set `DATABASE_URL` in `.env.local` (include `?sslmode=require`).
3. Apply the idempotent schema and seed the 76 starter quest templates:
   ```bash
   npm run db:setup
   ```
   > **Note:** `db:setup` is completely safe to re-run whenever you pull new updates, and it **never** seeds demo accounts into your database.

---

## 3. Web Push Notifications (iOS 16.4+ & Web)

Generate a VAPID keypair:
```bash
npx web-push generate-vapid-keys
```
Add to `.env.local`:
```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=<public-key>
VAPID_PRIVATE_KEY=<private-key>
VAPID_SUBJECT=mailto:you@example.com
```

> **Production note:** You do **not** need to bake `NEXT_PUBLIC_VAPID_PUBLIC_KEY` into the Docker build. `GET /api/push/subscribe` serves the runtime key directly to authenticated browsers.

---

## 4. Magic Link Email Delivery (Pick One)

If neither option is set, `/login` shows a **one-tap preview link** right on the page (great for local development!).

### Option A: Resend (Recommended with a custom domain)
```env
RESEND_API_KEY=re_your_key
EMAIL_FROM=Family Quest Hub <hello@yourdomain.com>
```

### Option B: Free Gmail / SMTP (No custom domain needed)
1. Enable 2-Step Verification on Google and create an **App Password**.
2. Set:
```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=youraddress@gmail.com
SMTP_PASS=your-16-char-app-password
```

---

## 5. Private Google Cloud Storage Bucket (Baby-Safe Media)

If `GCS_BUCKET` is left empty in local dev, uploads fall back to `./.local-media/` (git-ignored). For production:

```bash
gcloud storage buckets create gs://YOUR_UNIQUE_PRIVATE_BUCKET \
  --project=YOUR_GCP_PROJECT_ID \
  --location=us-east1 \
  --uniform-bucket-level-access

gcloud storage buckets update gs://YOUR_UNIQUE_PRIVATE_BUCKET \
  --public-access-prevention
```

Grant your Cloud Run runtime service account `roles/storage.objectAdmin` on that bucket, and set `GCS_BUCKET=YOUR_UNIQUE_PRIVATE_BUCKET` in `.env.local`.

---

## 6. Optional: Google Maps 3D Houses, Street View & Drone View

The Vice 3D Map and rotatable Three.js personal 3D houses work **100% free with zero API keys** (using OpenFreeMap vector tiles).

To unlock **Auto Street View house matching** and the **360° Google Photorealistic 3D Drone View**, create **two separate restricted API keys** in Google Cloud Console:

1. **Server Key (`GOOGLE_MAPS_API_KEY`):**
   - Enable: `Street View Static API` (`street-view-image-backend.googleapis.com`)
   - API restriction: *Street View Static API only*
   - Never exposed to the browser.
2. **Browser Key (`GOOGLE_MAPS_WEB_API_KEY`):**
   - Enable: `Maps JavaScript API` (`maps-backend.googleapis.com`), `Map Tiles API` (`tile.googleapis.com`), and `Elevation API` (`elevation-backend.googleapis.com`)
   - API restriction: limit strictly to those 3 APIs
   - Application restriction: **HTTP referrers** matching your domains:
     - `https://your-custom-domain.com/*`
     - `https://*.run.app/*`
     - `http://localhost:3000/*`

---

## 7. Optional: Gemini AI (3D House Photo Scanner & Owner AI Studio)

1. Get a free-tier/low-cost key from [Google AI Studio](https://aistudio.google.com/).
2. Set in `.env.local`:
   ```env
   AI_OWNER_EMAILS=you@example.com
   GEMINI_API_KEY=your-gemini-key
   AI_MODEL=gemini-2.5-flash-lite
   AI_MAX_DAILY_RUNS=15
   AI_MAX_MONTHLY_RUNS=120
   AI_MONTHLY_BUDGET_USD=2.00
   ```
   - AI Studio (`/ai-studio`) is visible **only** to emails listed in `AI_OWNER_EMAILS`.
   - Vault & baby photos are **never** sent to AI; the only image analysis is strictly opt-in inside **My Home → Build 3D** when a user uploads an exterior photo of their house.

---

## 8. Deploying to Google Cloud Run

1. Set deploy-CLI variables in `.env.local` (or your shell):
   ```env
   GCP_PROJECT_ID=your-gcp-project-id
   GCP_REGION=us-east1
   CLOUD_RUN_SERVICE=family-quest-hub
   ```
   *(These 3 keys are used only by `npm run sync:env` and are not uploaded as container runtime vars.)*
2. First deploy:
   ```bash
   gcloud run deploy family-quest-hub \
     --source . \
     --project=your-gcp-project-id \
     --region=us-east1 \
     --allow-unauthenticated
   ```
3. Push all runtime secrets from `.env.local` to Cloud Run:
   ```bash
   npm run sync:env
   ```
4. Verify your live deployment:
   ```bash
   curl https://your-service-url.run.app/api/health
   ```
   Expect: `{"ok":true,"postgis":"3.6 ...","questTemplates":76,"storageMode":"gcs","gcsBucketConfigured":true}`

5. *(Optional)* Map a custom domain in Cloud Run → **Domain Mappings**, and remember to add that domain to your `GOOGLE_MAPS_WEB_API_KEY` HTTP referrer list!

---

## 9. iPhone / iPad PWA & Push Checklist
- Open your live HTTPS URL in **Safari** on iOS 16.4+.
- Tap **Share → Add to Home Screen** and launch from the new icon.
- Sign in once with your invite link or email Magic Link (sessions stay active for 365 days with automatic sliding renewal).
- Tap **Enable Alerts** on the green banner (or **Profile Settings → Push Notifications**) and tap **Send Test Alert** to confirm delivery!
- Use **Snooze (1h / 8h / 24h)** or **Mute All** anytime without losing your device subscription.

---

## 10. Optional: Scheduled Digest Cron Job
To email inactive members (without push subscriptions) after 48 hours and run scheduled quest maintenance automatically, set `CRON_SECRET` and call `POST /api/cron/digest` with header `Authorization: Bearer <CRON_SECRET>` from Cloud Scheduler or any cron service.
