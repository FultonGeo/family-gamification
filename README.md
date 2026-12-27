<div align="center">

<img src="docs/assets/hero-banner.jpg" alt="Family Quest Hub — Private 3D Family Map, Quests, Games & Baby-Safe Vault" width="100%" />

<h1>Family Quest Hub</h1>

<p><strong>An invite-only, baby-safe, cross-generational Progressive Web App that turns staying close to family into a warm little neighborhood.</strong></p>

<p>
  <a href="https://github.com/FultonGeo/family-gamification/actions/workflows/ci.yml"><img src="https://github.com/FultonGeo/family-gamification/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-amber.svg" alt="MIT License" /></a>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg" alt="PRs Welcome" /></a>
  <a href="https://github.com/FultonGeo/family-gamification/labels/good%20first%20issue"><img src="https://img.shields.io/github/issues/FultonGeo/family-gamification/good%20first%20issue?label=good%20first%20issues&color=7057ff" alt="Good First Issues" /></a>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs" alt="Next.js 15" /></a>
  <a href="https://postgis.net/"><img src="https://img.shields.io/badge/PostgreSQL-PostGIS%203.x-336791?logo=postgresql&logoColor=white" alt="PostgreSQL + PostGIS" /></a>
  <a href="docker-compose.yml"><img src="https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white" alt="Docker Ready" /></a>
</p>

<p>
  <a href="#-why-i-built-this">Why?</a> ·
  <a href="#-features-at-a-glance">Features</a> ·
  <a href="#-quick-start-5-minutes-zero-cloud-accounts">Quick Start</a> ·
  <a href="#-run-it-anywhere">Run Anywhere</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-roadmap">Roadmap</a> ·
  <a href="#-contributing">Contributing</a>
</p>

</div>

---

## Why I Built This

Most ways families stay in touch are either **noisy group texts** where baby photos and grandpa's stories vanish in 20 minutes, or **big social media platforms** packed with ads, algorithms, creepy data harvesting, and confusing password resets.

**Family Quest Hub** is a private, self-hostable family home on the web — built to feel **delightful for kids & parents** and **effortless for grandparents**. Zero passwords, zero ads, zero public feeds, zero search-engine indexing, and **zero cloud vendor lock-in** (run it on your home server, AWS, Azure, Railway, Render, Fly.io, or Google Cloud).

| | Family Quest Hub | Social Media Groups | Group Texts |
| :--- | :---: | :---: | :---: |
| **Private, invite-only, zero ads or tracking** | Yes | No | Mostly |
| **Search-engine blocked + EXIF/GPS stripped photos** | Yes | No | No |
| **Grandparent-friendly passwordless one-tap login** | Yes | No | N/A |
| **Personal 3D neighborhood map, quests & daily games** | Yes | No | No |
| **Organized, searchable family Vault & Time Capsules** | Yes | Hard to find | Lost in scroll |
| **Self-host on any server or cloud (own your data)** | Yes (MIT) | No | No |

---

## Visual Preview

<div align="center">
  <img src="docs/assets/feature-showcase.jpg" alt="Family Quest Hub feature preview: Vice 3D Family Map, 3D Home & Porch Music, Daily Puzzles & Games, Private Baby-Safe Vault" width="100%" />
</div>

---

## Features at a Glance

| Feature | What It Does |
| :--- | :--- |
| **Vice 3D Family Map** (`/`) | Zoom into rotatable **Three.js 3D houses** (free OpenFreeMap tiles, no API key needed!), shared household homes, **GTA-style pulsing map missions**, real nearby place drops & a **48-landmark US Geo-Radar** hunt. |
| **Porch Music** | Search & preview 30-second song clips via the free Apple iTunes Search API (no key required) and attach a theme song to your house — keeps playing seamlessly in **3D Drone View**. |
| **Quests & Story Prompts** (`/quests`) | Low-pressure weekly Main Quest & VIP Spotlight Bounty plus a fresh Side Quest every 48 hours across **76 starter templates**, custom quests & Vault Memory Books. |
| **Daily Puzzles & Arcade** (`/games`) | Shared **Daily Wordle**, **4×4 Connections**, **Memory Match**, **Daily Poll**, **6 async turn-based games** (Connect 4, Tic-Tac-Toe, Checkers, Word Guess, Trivia Showdown, Charades) & **200+ trivia questions**. |
| **Baby-Safe Vault** (`/vault`) | Private photos (client-side EXIF/GPS stripped, served only through Circle-verified API proxies, watermark option), voice notes, recipes, quote wall, locked Time Capsules & Family Gazette. |
| **Personalized Names & Push** (`/circles`) | Every person chooses what *they* call each relative (`Dad`, `Grandpa Joe`, `Papaw`), invite-only 365-day persistent sessions, Senior VIP accessibility mode & Web Push alerts with Snooze/Mute. |

<details>
<summary><strong>Expand full feature breakdown</strong></summary>

- **Vice 3D Family Map (`/`):**
  - Sticky live-preview 3D House Customizer (stories, roof style, siding/brick/stone, garage, shutters, yard items, compass rotation, exact placement).
  - Consent-based **Shared Household Homes** — send an **Invite to Share My House** request with push alert & one-tap **Accept & Share / Decline** banner.
  - Optional **AI House Photo / Street View Matcher** (strictly opt-in; never touches Vault or baby photos) and optional **360° Google Photorealistic 3D Drone View**.
  - **GTA-style radar missions** (`M` Main Mission, `★` VIP Bounty, `?` Mystery/Trivia, `📷` Photo Op, `🧭` Explore, `S` Side Quest) with dark-radar briefing & **MISSION PASSED!** rewards.
  - **Real-Place Drops** (OpenStreetMap Overpass + curated fallback), **US Geo-Radar Scavenger Hunt** (48 US landmarks + Family Hunt), **Care Spots**, and permanent **Memorial Ofrendas**.
- **Quests (`/quests`):**
  - Auto-scheduled low-guilt cadence: 1 Main Quest & 1 VIP Spotlight weekly + 1 Side Quest every other day (48h).
  - 76 prompt templates covering `pass_the_story`, `then_vs_now`, `who_said_it`, `light_up_map`, `two_truths`, `geo_guess`, `mystery_sound`, and `family_trivia`.
- **Games & Trivia (`/games`):**
  - Daily shared Wordle (keyboard + How-to-Play guide), 4×4 Connections, Memory Match & Daily Poll.
  - 6 async multiplayer games (vs. family or Practice Bot), 200+ trivia questions across 11 categories, and custom *"How Well Do You Know Me?"* quizzes.
- **Private Vault (`/vault`):**
  - Client-side EXIF/GPS stripping, private storage backend proxy, `noindex, nofollow, noimageindex`, download & long-press protections, and optional viewer watermarks.
  - Transparent **For You (Family Pulse)** ranking (switchable to chronological **Latest**), audience controls (whole Circle, sub-group, or individuals), and server-locked Time Capsules.
- **Circles, Auth & Accessibility (`/circles`, `/help`):**
  - Invite-only passwordless Magic Links, **365-day sliding sessions** with dual IndexedDB/`localStorage` restore, and email recovery if cookies are cleared.
  - Host Approval Waiting Room (zero Circle data exposed until approved).
  - Web Push Notifications (iOS 16.4+ & Web) across 10+ events with personalized sender names, **Snooze (1h / 8h / 24h)**, **Mute All / Resume**, and **Send Test Alert**.
  - Owner-only, budget-capped **AI Studio** (`/ai-studio`) gated by `AI_OWNER_EMAILS` — never sees baby/Vault photos.
  - **Senior VIP Mode** (Large Text, Audio Hints, High Contrast), tooltips & plain-English guides everywhere.

</details>

---

## Quick Start (5 Minutes, Zero Cloud Accounts!)

New to the project? You don't need AWS, Google Cloud, Azure, a credit card, or an email provider to run the entire app on your computer.

**You need:** [Node.js 20+](https://nodejs.org/) (22 LTS recommended) and [Docker Desktop](https://www.docker.com/products/docker-desktop/) *(or any PostgreSQL 14+ database with PostGIS — see [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md))*.

```bash
# 1. Clone the repo & install packages
git clone https://github.com/FultonGeo/family-gamification.git
cd family-gamification
npm install

# 2. Copy the example config file
cp .env.example .env.local
# (Windows PowerShell: Copy-Item .env.example .env.local)

# 3. Generate a random secret and paste it as AUTH_SECRET= in .env.local
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 4. Start a local PostgreSQL + PostGIS database
docker compose up -d db

# 5. Create tables & seed the 76 starter quest templates (never creates demo users!)
npm run db:setup

# 6. Start the app!
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)**! Because no email provider is configured locally, entering your email on `/login` displays a **one-tap sign-in link right on screen** — click it to create your first Family Circle.

### Full Self-Hosted Stack (Home Server, NAS, or VPS)

Want to run **both** the app and Postgres+PostGIS in Docker with persistent local photo storage?

```bash
cp .env.example .env.local   # Set a strong AUTH_SECRET & AI_OWNER_EMAILS
docker compose up -d --build
npm run db:setup             # Run once to seed the 76 starter quest templates
```

Then put it behind **Caddy**, **Nginx Proxy Manager**, or a **Cloudflare Tunnel** so your family gets HTTPS (required for iPhone/iPad Home Screen install & Web Push notifications).

---

## Run It Anywhere

**Family Quest Hub is 100% cloud-agnostic.** Core media storage supports **Local Disk**, **AWS S3** (plus **Cloudflare R2, MinIO, Backblaze B2, DigitalOcean Spaces**), **Azure Blob Storage**, and **Google Cloud Storage** — just flip `STORAGE_PROVIDER`.

| Platform | Database (PostGIS) | Private Media Storage | How to Deploy |
| :--- | :--- | :--- | :--- |
| **Home Server / NAS / Pi / VPS** | Docker `postgis/postgis` | `local` (Docker volume) | `docker compose up -d --build` + Caddy/CF Tunnel |
| **AWS** | Amazon RDS for PostgreSQL | `s3` (Private S3 + IAM Role) | App Runner, ECS, or EC2 using `Dockerfile` |
| **Microsoft Azure** | Azure Database for PostgreSQL | `azure` (Private Blob Container) | Azure Container Apps using `Dockerfile` |
| **Railway / Render / Fly.io / Coolify** | Managed Postgres (PostGIS) | `s3` (Cloudflare R2 / B2 / MinIO) or volume | Deploy straight from `Dockerfile` |
| **Google Cloud** | Neon / Cloud SQL (PostGIS) | `gcs` (Private GCS Bucket) | Cloud Run + `npm run sync:env` |

Every single setup path is documented step-by-step for both beginners and experienced operators in **[docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)**.

---

## Architecture

```mermaid
flowchart LR
  U["Family Devices\n(iOS PWA · Web · Senior VIP)"] -->|"HTTPS · HttpOnly Session\n(No Public Media URLs)"| A["Family Quest Hub\nNext.js 15 App & API"]
  A --> D[("PostgreSQL + PostGIS\n(Docker / RDS / Neon /\nAzure / Railway / etc.)")]
  A --> S["Pluggable Private Storage\n(local | s3 | azure | gcs)"]
  S -.-> S1["Local Disk / Volume"]
  S -.-> S2["AWS S3 · R2 · MinIO · B2"]
  S -.-> S3["Azure Blob Storage"]
  S -.-> S4["Google Cloud Storage"]
  A -.-> E["Optional: Resend / SMTP\nWeb Push (VAPID)"]
  A -.-> M["Optional: Street View,\n3D Drone & AI Studio"]
```

---

## Roadmap

We're actively welcoming contributors on everything below — check **[open issues](https://github.com/FultonGeo/family-gamification/issues)** to claim one!

- [x] Vice 3D Family Map with personal rotatable Three.js 3D houses & Porch Music
- [x] GTA-style clickable map missions, Real-Place Drops & 48-landmark US Geo-Radar hunt
- [x] Baby-safe Private Vault, daily shared puzzles (Wordle, Connections, Match) & 6 async games
- [x] Web Push Notifications (iOS 16.4+ & Web) with Snooze / Mute & consent-based shared houses
- [x] Cloud-agnostic private storage (`local`, `s3`/R2/MinIO, `azure`, `gcs`) & Docker Compose
- [ ] Optional MinIO (local S3) profile inside `docker-compose.yml` *(great first issue!)*
- [ ] One-click deploy configs for Railway, Render & Fly.io
- [ ] More 3D house yard props (garden, treehouse, basketball hoop, doghouse)
- [ ] More US Geo-Radar landmarks & Family Trivia packs
- [ ] Internationalization (i18n) starting with Spanish & French
- [ ] Senior VIP high-contrast & screen-reader accessibility audit across all modals

---

## Useful Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start local dev server (auto-copies MapLibre worker) |
| `npm run db:setup` | Apply idempotent PostGIS schema & seed 76 quest templates |
| `docker compose up -d db` | Start local PostgreSQL + PostGIS container only |
| `docker compose up -d --build` | Run full self-hosted app + database stack |
| `npx tsc --noEmit` | Run TypeScript type check |
| `npm run lint -- src` | Run ESLint across `src/` |
| `npm run build` | Build standalone production bundle |
| `npm run test:e2e` | Run Playwright end-to-end tests |

---

## Security & Privacy Highlights

- **Zero public URLs for family photos:** Every `/api/media/*` request verifies both the `HttpOnly` session cookie and Postgres Circle membership.
- **No accidental secret leaks:** Server keys stay strictly server-side, `.env.local` is git-ignored, and GitHub Secret Scanning + Push Protection are enabled.
- **Search-engine blocked:** `public/robots.txt`, `noindex, nofollow, noimageindex` meta & headers, and `Cache-Control: private, no-store`.
- **Safe external audio:** Porch Music previews are validated strictly against trusted `https://` Apple/iTunes domains (`apple.com`, `mzstatic.com`).

Found a security issue? Please report it privately via **[Security Advisories](SECURITY.md)** — never in a public issue.

---

## Contributing

Whether this is your **very first open-source pull request** or your hundredth, you are welcome here!

1. Browse **[`good first issue`](https://github.com/FultonGeo/family-gamification/labels/good%20first%20issue)** or **[`help wanted`](https://github.com/FultonGeo/family-gamification/labels/help%20wanted)** issues.
2. Read **[CONTRIBUTING.md](CONTRIBUTING.md)** for our beginner-friendly walkthrough and privacy/accessibility principles.
3. Say hello or pitch an idea in **[GitHub Discussions](https://github.com/FultonGeo/family-gamification/discussions)**!

### Documentation Index
- **[docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)** — Beginner local setup + self-hosting + AWS / Azure / R2 / Railway / Render / Fly.io / GCP guides
- **[docs/BUILDER_GUIDE.md](docs/BUILDER_GUIDE.md)** — Architecture decisions, privacy design & gamification philosophy
- **[docs/GITHUB_MAINTENANCE.md](docs/GITHUB_MAINTENANCE.md)** — Branch protection, CI/CD & maintainer guide (with GitLab → GitHub cheat sheet)
- **[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)** — Community standards

### Contributors

<a href="https://github.com/FultonGeo/family-gamification/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=FultonGeo/family-gamification" alt="Contributors" />
</a>

---

<div align="center">

If Family Quest Hub brings a smile to your family — or inspires your next project — **please consider giving it a ⭐ Star!** It helps other families and contributors discover it.

**Licensed under the [MIT License](LICENSE)** © 2026 [FultonGeo](https://github.com/FultonGeo)

</div>
