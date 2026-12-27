# Family Quest Hub

[![CI](https://github.com/FultonGeo/family-gamification/actions/workflows/ci.yml/badge.svg)](https://github.com/FultonGeo/family-gamification/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](LICENSE)

An invite-only, baby-safe, cross-generational **Progressive Web App (PWA)** that brings families together with a stylized **Vice 3D Map** of personal 3D homes, **GTA-style clickable missions**, daily shared puzzles, a private voice & photo **Vault**, and zero-guilt **Push Notifications**.

Built to feel warm and effortless for both grandparents and young parents — **no passwords**, **no public feeds**, **no ads**, and **no search-engine indexing**.

---

## Features at a Glance

### 1. Vice 3D Family Map (`/`)
- **Personal Rotatable 3D Houses (Three.js):** Zoom in on any family pin to see their customized 3D home (stories, roof style, siding/brick/stone, garage, shutters, yard items, compass rotation, and exact map position).
- **Sticky Live Preview Customizer:** The 3D house stays pinned in view while you scroll through styles, colors, address settings, and porch flair.
- **AI House Photo / Street View Matcher (Optional):** Upload an exterior photo or pull an automatic Street View shot to match your home's real 3D blueprint using Gemini Vision (strictly opt-in; never touches Vault/baby photos).
- **360° Real 3D Drone View (Optional):** Launch a live Google Photorealistic 3D drone orbit around any family member's real house and neighborhood.
- **Shared Household Homes (With Permission):** Multiple people living in the same house share **one** 3D home and combined nameplate (e.g., `"Alex & Sam"`). Send a consent-based **Invite to Share My House** request with push alert & one-tap **Accept & Share / Decline** banner.
- **House Theme Song (Porch Music):** Search real songs via the free Apple iTunes Search API (no key required), preview 30-second clips, and attach a theme song to your house. Plays automatically on house visit with album art, equalizer, progress bar, Play/Pause, Mute toggle, and **continuous playback when entering 3D Drone View**.
- **GTA-Style Map Missions:** Active family quests appear as pulsing radar blips (`M` Main Mission, `★` diamond VIP Bounty, `?` Mystery/Trivia, `📷` Photo Op, `🧭` Explore, `S` Side Quest). Click any blip for a dark-radar briefing, complete it right on the map for XP + **MISSION PASSED!** banner, or drop custom missions anywhere.
- **Real-Place Drops:** Discovers real nearby parks, libraries, museums, and historic spots (via OpenStreetMap Overpass + curated fallback), turns Gold Star family landmarks into trivia drops, and lets family plant their own favorite spots.
- **US Geo-Radar Scavenger Hunt:** Hot/cold map guessing game across **48 US landmarks** (Daily 5, US Icons, US Nature, Historic USA, Pop Culture) plus custom **Family Hunt** clues with 2 Radar Pings per round, Region Hints, medals, and leaderboards.
- **Care Spots & Memorial Ofrendas:** Place temporary get-well/gathering pins with voice wishes, or create permanent candlelight altars for loved ones.

### 2. Quests (`/quests`)
- Auto-scheduled low-pressure rhythm: **1 Main Quest** & **1 VIP Spotlight Bounty** weekly, plus a fresh **Side Quest every other day (48h)**.
- 76 starter prompt templates across `pass_the_story`, `then_vs_now`, `who_said_it`, `light_up_map`, `two_truths`, `geo_guess`, `mystery_sound`, and `family_trivia`.
- Custom quest launcher & Memory Book Card publishing straight to the Vault.

### 3. Games & Trivia (`/games`)
- **Daily Shared Puzzles:** Same **Daily Wordle** (with physical keyboard support & How to Play tiles), **4×4 Connections**, **Memory Match**, and **Daily Poll** for the whole family every day.
- **6 Async Turn-Based Games:** Connect 4, Tic-Tac-Toe, Word Guess, Trivia Showdown, Checkers, and Emoji Charades (play against family or Practice Bot).
- **200+ Trivia Questions** across 11 categories + custom **"How Well Do You Know Me?"** family quizzes.

### 4. Private Vault (`/vault`)
- **Baby-Safe View-Only Photos:** Uploaded images are stripped of EXIF/GPS metadata client-side, stored in a **private** Google Cloud Storage bucket, served only through Circle-verified API proxies, blocked from search engines/downloads/iOS long-press save, and support optional viewer watermarks.
- **Memories, Voice Notes, Recipes, Quote Wall & Time Capsules:** Server-locked Time Capsules never expose content before their unlock date.
- **Transparent "For You" (Family Pulse) Feed:** Surfaces unseen posts, active conversations, and quiet posts needing love — switchable to chronological **Latest** anytime.
- **Family Gazette & Audience Controls:** Share with the whole Circle, a sub-group, or specific individuals.

### 5. Circles, Relationships & Notifications (`/circles`, `/help`)
- **Per-Viewer Personalized Names:** Every member picks what *they* call someone (`Dad` for you, `Grandpa Joe` for your spouse, `Papaw` for your daughter) from a full relationship dropdown.
- **Invite-Only, Passwordless & Persistent:** Closed front door requiring an invite link to join, **365-day sliding sessions** with dual IndexedDB/`localStorage` restore, and email-based one-tap recovery if cookies are cleared.
- **Host Approval Waiting Room:** New joiners stay in a warm lobby with zero Circle data exposed until approved.
- **Web Push Notifications (iOS 16.4+ & Web):** Proactive opt-in banner, runtime VAPID key delivery, alerts across 10+ family events with personalized sender names, **Snooze (1h / 8h / 24h)**, **Mute All / Resume**, and **Send Test Alert**.
- **Owner-Only AI Studio (`/ai-studio`):** Budget-capped, draft-first text/voice tools restricted to `AI_OWNER_EMAILS` (baby photos are never sent to AI).
- **Built-In Accessibility & Help Center:** Senior VIP mode (Large Text, Audio Hints, High Contrast), tooltips & Rules guides everywhere, and global modal scroll locking.

---

## Architecture & Tech Stack
- **Frontend & API:** Next.js 15 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4
- **Database:** PostgreSQL + **PostGIS 3.6** (e.g., [Neon](https://neon.tech))
- **Maps & 3D:** MapLibre GL JS v6 (custom **Vice** vector theme), Three.js (rotatable 3D houses), optional Google Maps Photorealistic 3D Tiles
- **Media Storage:** Private Google Cloud Storage bucket (with local disk fallback for dev)
- **Email & Push:** Resend API or SMTP (`nodemailer`) + Web Push (`web-push` v4, VAPID)
- **Hosting:** Docker standalone container on Google Cloud Run (works anywhere Docker runs)

---

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in `DATABASE_URL` (PostGIS-enabled Postgres) and `AUTH_SECRET`. All other keys (GCS, Resend/SMTP, VAPID, Google Maps, Gemini) are optional for local development!
3. **Initialize the database & seed 76 quest templates:**
   ```bash
   npm run db:setup
   ```
   *(Never seeds demo accounts into your database.)*
4. **Start the dev server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). To get your first login link in local dev without email configured, set `AI_OWNER_EMAILS=you@example.com` in `.env.local` and sign in at `/login` — a one-tap preview link will appear right on screen!

For full production deployment (Neon, GCS, VAPID push, Resend/Gmail, Google Maps 3D keys, Gemini, and Cloud Run), see **[docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)**.

For design decisions, security architecture, and gamification psychology, see **[docs/BUILDER_GUIDE.md](docs/BUILDER_GUIDE.md)**.

---

## Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start local Next.js dev server (auto-copies MapLibre worker) |
| `npm run db:setup` | Apply idempotent PostGIS schema & seed 76 quest templates |
| `npm run lint -- src` | Run ESLint across `src/` |
| `npx tsc --noEmit` | Run TypeScript type check |
| `npm run build` | Build standalone production bundle |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run sync:env` | Sync `.env.local` runtime variables to Google Cloud Run |

---

## Security & Privacy Highlights
- **No public URLs for family photos:** Every media request checks both the `HttpOnly` session cookie and Postgres Circle membership.
- **Strict key separation:** Server secrets (`GOOGLE_MAPS_API_KEY`, `GEMINI_API_KEY`, `VAPID_PRIVATE_KEY`, `AUTH_SECRET`) never reach the browser; `.env.local` is git-ignored.
- **Zero search indexing:** `public/robots.txt`, `noindex, nofollow, noimageindex` meta & response headers, and `Cache-Control: private, no-store`.
- **Safe external links:** House Theme Song previews are strictly validated against trusted `https://` Apple/iTunes domains (`apple.com`, `mzstatic.com`).

---

## Contributing, Security & License
Contributions are warmly welcomed — whether it's a bug fix, a new family mini-game, accessibility polish, or setup docs!

- **[Contributing Guide](CONTRIBUTING.md)** — local setup, core privacy/accessibility principles & PR workflow
- **[Code of Conduct](CODE_OF_CONDUCT.md)** — keeping this community welcoming and family-friendly
- **[Security Policy](SECURITY.md)** — private vulnerability reporting instructions
- **[GitHub Maintainer & CI/CD Guide](docs/GITHUB_MAINTENANCE.md)** — branch protection, security toggles & Cloud Run Workload Identity setup (with a GitLab → GitHub cheat sheet)
- **License:** [MIT License](LICENSE) © 2026 FultonGeo
