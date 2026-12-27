# Family Quest Hub — Builder's Guide

Welcome! This document explains **why** each piece of Family Quest Hub is designed the way it is—covering visual design, behavioral psychology, security architecture, 3D mapping, gamification math, and AI guardrails.

For step-by-step installation and deployment instructions, see [SETUP_GUIDE.md](SETUP_GUIDE.md).

---

## 1. Design System: "Warm Hearth & Heirloom" + Vice 3D Map
Instead of cold corporate blues or harsh dark chrome, the app pairs a calm paper-and-hearth UI (*Apple Photos*, *Tinybeans*, *NYT Games*) with a vibrant **Vice 3D** map aesthetic:

| Token | Hex | Purpose |
| :--- | :--- | :--- |
| Canvas | `#FBF9F5` | Warm cream paper background (gentle on eyes, lets photos glow) |
| Soft Surface | `#F3EDE2` | Secondary pills, inactive tabs, input backgrounds |
| Card | `#FFFFFF` | Crisp elevated content cards |
| Primary Ink | `#231F1D` | Deep espresso (~15:1 contrast ratio — WCAG AAA) |
| Muted Ink | `#5C5550` | Secondary labels & timestamps (>6:1 contrast — WCAG AA+) |
| Terracotta Primary | `#C2410C` | Primary actions & active bottom nav tab (`white` text = 5.1:1+) |
| Sage Success | `#1E6B52` | Privacy locks, solved states, recipes, team goals |
| Honey XP | `#B45309` | XP, titles, streaks, golden accents |

**Key Tailwind v4 Rule:** Keep custom classes like `.fqh-card` inside `@layer components { ... }` so utility overrides (`bg-*`, `text-*`, `border-*`) always win cleanly.

**Global Modal Scroll Locking:** `src/lib/scroll-lock.ts` (mounted once in `AppContext.tsx`) observes `.fixed.inset-0` overlays and freezes background scrolling while restoring exact scroll position on close — paired with `overscroll-behavior: contain` on modal scroll containers.

---

## 2. Smart Feed Algorithm ("Family Pulse")
Small family groups (5–25 people) go quiet between posts if a feed is strictly chronological. `src/lib/feed-ranking.ts` implements a transparent, warmth-first ranking formula:

```text
pulseScore = recencyDecay               // 100 / (1 + ageHours / 18)
           + activeConversationBump     // +35 / (1 + latestReplyAgeHours / 12)
           + unseenBoost                // +28 if viewer hasn't seen it yet
           + mediaWarmthBoost           // +20 voice | +19 private photo | +18 recipe | +16 photo | +14 quote
           + unlockedCapsuleBoost       // +42 for 7 days after a Time Capsule unlocks
           + seniorVipLift              // +14 for Senior VIP posts
           + needsFamilyLoveBoost       // +18 if 0 reactions & < 72h old (prevents ignored posts!)
```

Every card shows *why* it appeared (`✨ Active Conversation`, `💛 Needs Family Love`, `🆕 Unseen Memory`) and users can toggle between **For You** and **Latest** anytime.

---

## 3. Engagement Psychology (Healthy Loops)
1. **Shared Daily Rituals:** Every member gets the **same** Daily Wordle, 4×4 Connections, Memory Match, and Daily Poll each day.
2. **Low-Friction Micro-Actions:** 1-tap **"Thinking of You" Waves**, doorbell rings, and porch guestbook notes keep the Circle warm between big stories.
3. **Configurable Quest Cadence:** `src/lib/quest-scheduler.ts` keeps Main Quests, VIP Spotlight Bounties, and Side Quests stocked using per-Circle settings stored in `circles.settings` (`src/lib/circle-settings.ts`). By default, all three stay active for **1 week (7 days)** with late entries still welcome after expiration, and new Side Quests arrive every 2 days (max 2 active) using a PostgreSQL advisory lock so concurrent requests never create duplicates.
4. **Interactive Map Quests:** Active quests appear right on the 3D neighborhood map as pulsing radar blips (`M`, `★`, `?`, `📷`, `🧭`, `S`) spaced on a golden-angle ring around family homes so blips never overlap each other or cover a 3D house.
5. **Curiosity Gaps:** Polls hide percentages until you vote; Time Capsules stay genuinely locked on the server until their unlock date; Who Said It quests mask authors until participation.
6. **Zero-Guilt Streaks & Co-op Goals:** Monthly **Streak Shields** (default 2/month), forgiving **Daily Sparks** (default 2-day grace window, +25 XP), Levels `1–50`, 14 Trophy Badges, and a shared **Team Weekly Goal** (default 500 XP) — all tunable per Circle in **Circle Admin Settings (`/settings`)**.

---

## 4. 3D Family Map, Houses & House Theme Songs Architecture
- **True Rotatable Three.js 3D Houses (`src/lib/maplibre-3d-houses.ts`):** Uses MapLibre GL v6 `CustomLayerInterface` with `options.defaultProjectionData?.mainMatrix`, `frustumCulled = false`, `THREE.DoubleSide` (for the Y-flipped mercator plane), and a vertical compass `pivot` so each house faces its real street.
- **Sticky House Customizer (`src/components/HomeCustomizerModal.tsx`):** Pinned header + live `House3DScene` preview + sub-tabs at the top, scrollable options in the middle, and pinned Save bar at the bottom.
- **MapLibre Marker Guardrail:** `.maplibregl-marker { position: absolute !important; }` in `globals.css` prevents inline `position: relative` styles from shifting markers vertically out of position.
- **Google Photorealistic 3D Drone View (`src/components/RealHouse3DViewer.tsx`):** Loads Google Maps JS 3D (`loading=async&callback=...`) with `gm_authFailure` handling, timeouts, ElevationService fallback, and 360° `flyCameraAround` orbit. Intentionally kept clean and minimal (Back, Pause/Orbit, and Labels/Clean controls only — no Street View or clutter).
- **Focused Mobile House Popup (`src/app/page.tsx`):** Opening a member's home card hides the top map HUD and renders inside a full-screen dimmed blurred backdrop (`z-[55]`) so underlying map icons never bleed through on mobile screens, while reserving top space for the floating `PorchMusicPlayer`.
- **Shared Households & Consent Invites (`src/lib/households.ts`, `/api/homes/share-invite`):** Groups members linked by `shared_home_host_id` (or sitting within ~30m) into one 3D house & stacked-avatar nameplate. Consent-based invites send a push notification and show a global **Accept & Share / Decline** banner (`HouseholdInviteBanner.tsx`).
- **House Theme Songs (`src/components/PorchMusicPlayer.tsx`, `/api/music/search`):** Brings back the nostalgia of MySpace-style profile songs — searches Apple iTunes Search API (no key required) and validates preview/artwork URLs against trusted `https://` `apple.com` / `mzstatic.com` hosts. Mounted as a single persistent floating player keyed by `previewUrl` so music keeps playing smoothly when switching from a house card into **Real 3D Drone View**.
- **Real-Place Drops & US Geo-Radar (`src/lib/world-games.ts`, `/api/world-games`):** Pulls real nearby places via OpenStreetMap Overpass (cached daily per Circle) with 30 curated fallbacks, family landmark drops, community-planted spots, and 48 US-only Geo-Radar landmarks across 4 themed packs + Daily 5 + Family Hunt.

---

## 5. Security, Privacy & Persistent Auth Architecture
1. **Private Media Storage:** Uploads go to pluggable private storage (`local` disk/volume, **AWS S3 / Cloudflare R2 / MinIO / B2 / Spaces**, **Azure Blob Storage**, or **Google Cloud Storage**) with zero public URLs. `GET /api/media/[...key]` verifies both the `HttpOnly` session cookie AND Postgres `circle_memberships`. Client-side `<canvas>` re-encoding in `ImageUploader.tsx` strips EXIF/GPS metadata before upload. `ProtectedPhoto.tsx` adds no-download/no-callout protection and optional viewer watermarks.
2. **Closed Front Door, Unified Invites & Persistent Sessions:** Single invite link flow (`/join/[token]?rel=...&name=...&by=...`) with optional pre-filled relationship & name that auto-populates the newcomer's signup form and the inviter's personal `user_relationships` entry — no QR codes or security questions. Host Approval Waiting Room keeps all Circle data locked until approved. `src/lib/auth.ts` issues **365-day sliding sessions** (auto-renewed on `/api/auth/me` when < 180 days remain), with refresh tokens mirrored in IndexedDB + `localStorage` (`src/lib/indexeddb-auth.ts`) to resist iOS Safari eviction. Cleared cookies recover cleanly via one-tap email Magic Link.
3. **Web Push Delivery (`src/lib/push.ts`, `src/lib/push-client.ts`, `/api/push/subscribe`, `/api/push/test`):**
   - Runtime VAPID public key served dynamically via `GET /api/push/subscribe` (avoids Docker build-time empty `NEXT_PUBLIC_*` issues on Cloud Run).
   - Every event route `await`s push delivery (`Promise.allSettled`, 5s timeout) so serverless CPU throttling never drops notifications.
   - Respects per-user **Snooze** (`pushSnoozedUntil`) and **Mute All** (`pushMuted`) preferences stored in `accessibility_prefs`, and prunes stale `404`/`410` subscriptions automatically.
4. **Per-Viewer Personalized Names (`src/lib/relationships.ts`, `src/lib/relationships-server.ts`):** Every API response & push notification resolves display names per viewer so one person can appear as `"Dad"`, `"Grandpa Joe"`, and `"Papaw"` simultaneously.
5. **Search Engine & Cache Lockdown:** `public/robots.txt`, `noindex, nofollow, noimageindex` meta/response headers, and `Cache-Control: private, no-store`.

---

## 6. Key Module Map
- `src/lib/maplibre-3d-houses.ts` — Rotatable Three.js 3D house custom layer for MapLibre v6
- `src/lib/households.ts` — Shared household grouping & combined nameplates
- `src/lib/map-quests.ts` — Interactive radar quest blip styles & golden-angle spacing
- `src/lib/world-games.ts` — US Geo-Radar (48 US landmarks) & Real-Place Drops (Overpass + curated)
- `src/lib/circle-settings.ts` / `circle-settings-server.ts` — Per-Circle open-source settings schema, defaults, clamping & runtime loader
- `src/app/settings/page.tsx` — Circle Admin Settings UI (quest durations, cadence, XP goals, privacy & map feature toggles)
- `src/lib/quest-scheduler.ts` — Advisory-locked configurable scheduler (default 7-day active quests, new side quest every 2 days)
- `src/lib/relationships.ts` / `relationships-server.ts` — Per-viewer relationship & nickname catalog
- `src/lib/push.ts` / `push-client.ts` — Server & client Web Push engine with Snooze/Mute support
- `src/lib/scroll-lock.ts` — Global modal background scroll lock
- `src/lib/home-customizer.ts` — House styles, `HouseBlueprint`, `AnthemTrack` & trusted host validation
- `src/lib/badges.ts` & `src/lib/titles.ts` — 14 trophy badges & Levels 1–50 XP curve
- `src/lib/feed-ranking.ts` — Smart "Family Pulse" feed ranker & throwback picker
- `src/lib/daily-puzzles.ts`, `src/lib/trivia-bank.ts`, `src/lib/async-games.ts` — Daily puzzles, 200+ trivia questions & 6 async games
- `src/components/RealHouse3DViewer.tsx` — Google Photorealistic 3D Drone Orbit
- `src/components/PorchMusicPlayer.tsx` — Persistent house theme song player
- `src/components/HouseholdInviteBanner.tsx` & `src/components/PushPromptBanner.tsx` — Global consent & opt-in banners
- `src/components/ProtectedPhoto.tsx` & `src/components/IosInstallModal.tsx` — Private photo shield & PWA install guide

---

## 7. Optional AI Studio (Owner-Only & Budget-Capped)
All AI tools live in `/ai-studio`, restricted strictly to emails listed in `AI_OWNER_EMAILS` (no hardcoded default — set in `.env.local`). Seven built-in heirloom tools turn collected family text & voice stories into keepsakes once a family builds up data:
- `heirloom_book` — Heirloom Memory Book chapters
- `family_radio` — Family podcast / radio episode script
- `voice_copilot` — Voice story transcription & archival helper
- `family_game_gen` — Custom trivia & guessing games from real family stories
- `gazette_editorial` — Periodic Family Gazette newspaper summary
- `vault_assistant` — Plain-English Vault Q&A (*"Ask the Vault"*) & local recipe scaling
- `capsule_interviewer` — Thoughtful interview prompts for future Time Capsules

- **Zero runaway spend:** Daily run cap (`15`), monthly run cap (`120`), monthly spend cap (`$2.00`), prompt size cap (`14k` chars), and output token cap (`1,800`). Usage logs into `ai_usage_log`.
- **Photo privacy guarantee:** `src/lib/ai-client.ts` never accepts Vault image buffers or photo URLs.
- **Draft-first workflow:** AI outputs save privately in `ai_artifacts` until explicitly published.
