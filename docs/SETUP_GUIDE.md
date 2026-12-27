# Family Quest Hub — Beginner & Cloud-Agnostic Setup Guide

This guide helps **everyone** — from first-time developers trying the app on a laptop, to families self-hosting on a home server or NAS, to teams deploying on **AWS, Microsoft Azure, Railway, Render, Fly.io, Coolify, or Google Cloud**.

> **Zero vendor lock-in:** You only need **Node.js + PostgreSQL (with PostGIS)**. Media storage defaults to a private local folder/volume and can be switched to **AWS S3, Cloudflare R2, MinIO, Backblaze B2, DigitalOcean Spaces, Azure Blob Storage, or Google Cloud Storage** with a single environment variable (`STORAGE_PROVIDER`).

---

## Table of Contents
1. [Part 1: Absolute Beginner Local Setup (Zero Cloud Accounts)](#part-1-absolute-beginner-local-setup-zero-cloud-accounts)
2. [Part 2: Private Media Storage (Pick ONE)](#part-2-private-media-storage-pick-one)
3. [Part 3: Deploy Anywhere (Pick Your Platform)](#part-3-deploy-anywhere-pick-your-platform)
4. [Part 4: Optional Features (Push, Email, Maps 3D, AI, Cron)](#part-4-optional-features)
5. [Part 5: iPhone / iPad PWA Checklist](#part-5-iphone--ipad-pwa-checklist)

---

## Part 1: Absolute Beginner Local Setup (Zero Cloud Accounts)

You do **not** need a cloud account, credit card, domain name, or API keys to run the whole app locally.

### Step 1: Install two free tools
- **[Node.js 22 LTS](https://nodejs.org/)** (Node.js 20+ also works)
- **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** (easiest way to run PostgreSQL + PostGIS with one command!)
  - *No Docker?* You can use a free [Neon](https://neon.tech) PostgreSQL database instead — just copy its `?sslmode=require` connection string into `DATABASE_URL` in Step 3.

### Step 2: Download the code & install packages
```bash
git clone https://github.com/FultonGeo/family-gamification.git
cd family-gamification
npm install
```

### Step 3: Create your `.env.local` file
**macOS / Linux:**
```bash
cp .env.example .env.local
```
**Windows PowerShell:**
```powershell
Copy-Item .env.example .env.local
```

Now generate a random secret key:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Open `.env.local` in any text editor and update just **two** lines (plus your email so you're recognized as the app owner):
```env
DATABASE_URL=postgresql://fqh:fqh_local_dev_password@localhost:5432/fqh
AUTH_SECRET=paste-your-generated-64-character-hex-here
AI_OWNER_EMAILS=you@example.com
```
Everything else can stay blank for local development!

### Step 4: Start the database & initialize tables
```bash
docker compose up -d db
npm run db:setup
```
`npm run db:setup` safely creates all PostGIS tables and seeds **76 starter quest templates**. It is idempotent (safe to re-run after pulling updates) and **never** creates fake demo accounts.

### Step 5: Run the app!
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)**.
1. Click to sign in at `/login` and enter your email.
2. Since no email provider is configured yet, you'll see a **"Open One-Tap Sign-In Link"** right on the page — click it!
3. Create your first Family Circle and start customizing your 3D house!
4. *(Optional)* Tap the **Settings gear icon** in the header (or visit `/settings`) to tailor quest timers, late-entry rules, XP goals, privacy options, and turn optional map modules on or off.

> **Troubleshooting tip:** If `npm run db:setup` says `ECONNREFUSED`, make sure Docker Desktop is running and wait ~10 seconds after `docker compose up -d db` for PostgreSQL to finish booting. Check status with `docker compose ps`.

---

## Part 2: Private Media Storage (Pick ONE)

All uploaded family photos and voice notes stay strictly **private**. Every file is served only through `/api/media/*` after verifying both the user's `HttpOnly` session cookie and Postgres Circle membership — **no public bucket URLs are ever used.**

Set `STORAGE_PROVIDER` in your `.env.local` or host environment variables:

### Option A: Local Disk / Docker Volume / NAS *(Default — Easiest!)*
Best for local development, home servers, NAS boxes, Raspberry Pis, and single-server VPS installs.
```env
STORAGE_PROVIDER=local
LOCAL_MEDIA_DIR=./.local-media   # Automatically /data/media inside docker-compose.yml
```
> Remember to back up your `media_data` Docker volume (or `.local-media` folder) alongside your PostgreSQL database!

### Option B: AWS S3 *(Production-ready on AWS)*
1. Create a **private** S3 bucket with **Block all public access = ON** and default encryption (SSE-S3 or KMS).
2. Grant your app's IAM Role (or IAM User) `s3:PutObject` and `s3:GetObject` on `arn:aws:s3:::YOUR_BUCKET/*`.
3. Set:
   ```env
   STORAGE_PROVIDER=s3
   S3_BUCKET=your-private-bucket-name
   S3_REGION=us-east-1
   # Leave access/secret blank on EC2/ECS/App Runner to use IAM Roles automatically:
   # S3_ACCESS_KEY_ID=
   # S3_SECRET_ACCESS_KEY=
   ```

### Option C: S3-Compatible (Cloudflare R2, MinIO, Backblaze B2, DigitalOcean Spaces)
Great low-cost or self-hosted options (Cloudflare R2 has zero egress fees; MinIO runs on your own server!).
1. Create a **private** bucket (do **not** enable public access or public domains).
2. Create an API token / access key pair scoped only to that bucket.
3. Set:
   ```env
   STORAGE_PROVIDER=s3
   S3_BUCKET=your-private-bucket-name
   S3_REGION=auto
   S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com   # or http://minio:9000, etc.
   S3_ACCESS_KEY_ID=your-access-key
   S3_SECRET_ACCESS_KEY=your-secret-key
   S3_FORCE_PATH_STYLE=true   # Required for MinIO & most self-hosted S3 servers
   ```

### Option D: Microsoft Azure Blob Storage
1. Create a **Storage Account** and a **private** container (Public access level: **Private — no anonymous access**).
2. Copy your **Connection String** (or Account Name + Key) from *Access keys*.
3. Set:
   ```env
   STORAGE_PROVIDER=azure
   AZURE_STORAGE_CONTAINER=family-media
   AZURE_STORAGE_CONNECTION_STRING=DefaultEndpointsProtocol=https;AccountName=...;AccountKey=...;EndpointSuffix=core.windows.net
   # OR use separate variables instead of connection string:
   # AZURE_STORAGE_ACCOUNT=youraccountname
   # AZURE_STORAGE_KEY=youraccountkey
   ```

### Option E: Google Cloud Storage (GCS)
1. Create a private bucket with **uniform bucket-level access** and **public access prevention**:
   ```bash
   gcloud storage buckets create gs://YOUR_UNIQUE_PRIVATE_BUCKET \
     --project=YOUR_GCP_PROJECT_ID \
     --location=us-east1 \
     --uniform-bucket-level-access
   gcloud storage buckets update gs://YOUR_UNIQUE_PRIVATE_BUCKET \
     --public-access-prevention
   ```
2. Grant your runtime service account `roles/storage.objectAdmin` on that bucket.
3. Set:
   ```env
   STORAGE_PROVIDER=gcs
   GCS_BUCKET=YOUR_UNIQUE_PRIVATE_BUCKET
   ```

---

## Part 3: Deploy Anywhere (Pick Your Platform)

> **Important for ALL platforms:** iOS Home Screen installation and Web Push notifications **require HTTPS**. Use your platform's built-in TLS, Caddy, Nginx Proxy Manager, or a Cloudflare Tunnel.

### 1. Home Server, NAS, Raspberry Pi, or VPS (Docker Compose)
```bash
git clone https://github.com/FultonGeo/family-gamification.git
cd family-gamification
cp .env.example .env.local
# Edit .env.local: set a strong AUTH_SECRET, strong POSTGRES_PASSWORD (optional), AI_OWNER_EMAILS, and email/push vars
docker compose up -d --build
# Seed the 76 starter quest templates once:
npm run db:setup
```
*(If you prefer running `db:setup` inside the server without Node installed locally, connect to the exposed Postgres port from your laptop or run a one-off Node container.)*

**Adding HTTPS cleanly:**
- **Cloudflare Tunnel (no port forwarding!):** Point a tunnel hostname (e.g., `family.yourdomain.com`) to `http://localhost:3000`.
- **Caddy (2-line config on a VPS with a domain):**
  ```caddyfile
  family.yourdomain.com {
      reverse_proxy localhost:3000
  }
  ```

### 2. AWS (App Runner, ECS Fargate, or EC2)
1. **Database:** Create an **Amazon RDS for PostgreSQL** instance (Postgres 15/16). Inside `psql`, enable PostGIS (`CREATE EXTENSION IF NOT EXISTS postgis;`) or run `npm run db:setup`.
2. **Storage:** Follow **Part 2 → Option B (AWS S3)** and attach an IAM Role to your service.
3. **App:** Deploy this repo's `Dockerfile` on **App Runner**, **ECS**, or **EC2** on port `8080`.
4. **Env vars:** Set `DATABASE_URL` (`?sslmode=require`), `AUTH_SECRET`, `STORAGE_PROVIDER=s3`, `S3_BUCKET`, `S3_REGION`, plus optional email/push keys.
5. Verify `https://<your-url>/api/health` returns `"ok": true` and `"storageMode": "s3"`.

### 3. Microsoft Azure (Container Apps)
1. **Database:** Create **Azure Database for PostgreSQL Flexible Server**. Under *Server parameters*, add `postgis` to **`azure.extensions`**, save, and run `npm run db:setup`.
2. **Storage:** Follow **Part 2 → Option D (Azure Blob Storage)**.
3. **App:** Deploy this repo's `Dockerfile` to **Azure Container Apps** (target port `8080`, external HTTPS ingress enabled).
4. **Env vars:** Set `DATABASE_URL` (`?sslmode=require`), `AUTH_SECRET`, `STORAGE_PROVIDER=azure`, `AZURE_STORAGE_CONTAINER`, and `AZURE_STORAGE_CONNECTION_STRING`.
5. Verify `https://<your-url>/api/health` returns `"ok": true` and `"storageMode": "azure"`.

### 4. Railway, Render, Fly.io, or Coolify
All four build straight from the included `Dockerfile` (port `8080`) with automatic HTTPS:
1. Add a **PostgreSQL with PostGIS** service (e.g., `postgis/postgis:16-3.4-alpine` template on Railway/Coolify, or Render/Fly Postgres with PostGIS enabled).
2. Choose **Private Storage:** either **Cloudflare R2 / Backblaze B2** (`STORAGE_PROVIDER=s3`, recommended for multi-instance/stateless deploys) **or** mount a persistent volume at `/data/media` (`STORAGE_PROVIDER=local`, `LOCAL_MEDIA_DIR=/data/media`).
3. Set `DATABASE_URL`, `AUTH_SECRET`, your storage vars, and run `npm run db:setup` once against the production `DATABASE_URL`.
4. Verify `/api/health` returns `"ok": true`.

### 5. Google Cloud (Cloud Run)
1. **Database:** Use [Neon](https://neon.tech) (free tier, PostGIS built in) or Cloud SQL for PostgreSQL (PostGIS enabled).
2. **Storage:** Follow **Part 2 → Option E (GCS)**.
3. **Deploy:**
   ```bash
   gcloud run deploy family-quest-hub \
     --source . \
     --project=YOUR_GCP_PROJECT_ID \
     --region=us-east1 \
     --allow-unauthenticated
   ```
4. *(Optional)* Fill in `GCP_PROJECT_ID`, `GCP_REGION`, and `CLOUD_RUN_SERVICE` in `.env.local` and run `npm run sync:env` to push your runtime variables to Cloud Run.
5. Verify `https://<your-service-url>/api/health` returns `"ok": true` and `"storageMode": "gcs"`.

---

## Part 4: Optional Features

### Web Push Notifications (iOS 16.4+ & Web)
Generate a VAPID keypair once:
```bash
npx web-push generate-vapid-keys
```
Set:
```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=<public-key>
VAPID_PRIVATE_KEY=<private-key>
VAPID_SUBJECT=mailto:you@example.com
```
> The runtime public key is served dynamically by `GET /api/push/subscribe`, so you do **not** have to bake it into your Docker image at build time.

### Magic Link Email Delivery (Pick One)
When neither is set, `/login` shows a **one-tap preview link** right on screen (ideal for testing/local installs!).

- **Option 1 — Resend (custom domain):**
  ```env
  RESEND_API_KEY=re_your_key
  EMAIL_FROM=Family Quest Hub <hello@yourdomain.com>
  ```
- **Option 2 — Gmail or ANY SMTP Server (no domain required!):**
  ```env
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=465
  SMTP_USER=youraddress@gmail.com
  SMTP_PASS=your-16-char-app-password
  ```

### Optional Google Maps 3D Drone View
The Vice 3D Map and rotatable Three.js 3D houses work **100% free with zero API keys** (using OpenFreeMap vector tiles). To also enable photorealistic 360° Drone View, create a restricted browser key in Google Cloud Console:
- `GOOGLE_MAPS_WEB_API_KEY` (browser): restrict to `Maps JavaScript API`, `Map Tiles API`, `Elevation API`, and your **HTTP referrers** (`https://yourdomain.com/*`, `http://localhost:3000/*`).
- If you don't add a Google Maps key, hosts can hide the 3D Drone View button in **Circle Admin Settings (`/settings`)**.

### Optional Owner-Only AI Studio & 3D House Photo Scanner
Get a key from [Google AI Studio](https://aistudio.google.com/) and set:
```env
AI_OWNER_EMAILS=you@example.com
GEMINI_API_KEY=your-gemini-key
AI_MODEL=gemini-2.5-flash-lite
AI_MAX_DAILY_RUNS=15
AI_MAX_MONTHLY_RUNS=120
AI_MONTHLY_BUDGET_USD=2.00
```
> **Privacy guarantee:** Family photos and personal data in the Vault are **never** sent to AI. The only image scan is strictly opt-in when a user uploads an exterior photo of their house inside **My Home → Build 3D**.

### Optional Scheduled Digest Cron Job
To email inactive members (without push subscriptions) after 48 hours and trigger scheduled quest maintenance automatically, set `CRON_SECRET` and send `POST /api/cron/digest` with header `Authorization: Bearer <CRON_SECRET>` from any scheduler (systemd timer, cron, GitHub Actions, AWS EventBridge, Azure Logic Apps, or Cloud Scheduler).

---

## Part 5: iPhone / iPad PWA Checklist
- Open your live **HTTPS** URL in **Safari** on iOS 16.4+.
- Tap **Share → Add to Home Screen** and open the app from the new icon.
- Sign in once using your invite link or email Magic Link (365-day sliding session).
- Tap **Enable Alerts** on the green banner (or **Profile Settings → Push Notifications**) and press **Send Test Alert**.
- Use **Snooze (1h / 8h / 24h)** or **Mute All** anytime without losing your subscription.

---

## Verify Any Installation
Hit `/api/health` in your browser or with `curl`:
```json
{
  "ok": true,
  "postgis": "3.4 ...",
  "questTemplates": 76,
  "storageMode": "local",
  "storageConfigured": true
}
```
If `"ok": true` and `"storageConfigured": true`, your instance is healthy and ready to invite your family!
