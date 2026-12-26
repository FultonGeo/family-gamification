# Family Quest Hub

An invite-only, iOS-first Progressive Web App (PWA) for connecting family across generations with a stylized family map, chronological voice Vault, Gold Star Landmarks, and turn-based mini-games.

## Architecture
- **Frontend / API:** Next.js 15 (App Router, TypeScript, Tailwind CSS v4)
- **Database:** Neon PostgreSQL 18 + **PostGIS 3.6** (spatial landmarks, fuzzed city pins, `ST_Distance` Geo-Guess)
- **Media Storage:** Private Google Cloud Storage bucket (`gs://family-gamification-518901-media`) served via Circle-scoped authenticated routes with HTTP `Range` (`206 Partial Content`) support for iOS Safari `<audio>`
- **Map:** MapLibre GL JS v6 with 3 custom stylized OpenFreeMap vector themes (**Arcade**, **Heirloom**, **Night**) + Carto raster fallback
- **Email:** Passwordless Magic Links & direct one-tap invites via **Resend** (`contact@getagenticschema.com`) or optional Gmail/SMTP (`nodemailer`)
- **Hosting:** Google Cloud Run (`family-quest-hub`, `us-east1`, project `family-gamification-518901`)

## Environment Setup & Rotating Secrets
1. `.env.local` holds your local secrets and is **git-ignored** (never committed to GitHub). Copy `.env.example` → `.env.local` if setting up a fresh clone.
2. To update or rotate any secret (for example, pasting a new `RESEND_API_KEY`):
   - Edit `.env.local` and save the file.
   - Push the updated values straight to Cloud Run with one command:
     ```bash
     npm run sync:env
     ```

## Commands
| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start local dev server (copies MapLibre v6 worker automatically) |
| `npm run db:setup` | Apply idempotent PostGIS schema and seed all 37 starter quest templates |
| `npm run build` | Build production standalone bundle |
| `npm run test:e2e` | Run the multi-account Playwright E2E suite (Fulton & Viramontes families) |
| `npm run sync:env` | Sync `.env.local` variables to Google Cloud Run securely |
