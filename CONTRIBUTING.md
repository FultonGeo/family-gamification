# Contributing to Family Quest Hub

First off — **thank you for being here!** Whether you are fixing a typo, improving accessibility for grandparents, designing a new 3D house item, or building a whole new family game, contributions are warmly welcomed.

By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

---

## Ways to Contribute
- **Report bugs** or **suggest features** using our GitHub issue templates.
- **Improve accessibility & UX** (clearer wording, larger tap targets, better tooltips/guides).
- **Add games, trivia packs, US Geo-Radar landmarks, or quest templates.**
- **Harden privacy, security, or performance.**
- **Improve documentation** (setup guides for other hosts like Vercel, Railway, Fly.io, Docker Compose, etc.).

---

## Core Design Principles
Please keep these non-negotiables in mind when submitting changes:

1. **Baby-Safe Privacy First:**
   - Family photos and voice notes must **never** be exposed via public URLs.
   - Always check both the session cookie **and** Postgres `circle_memberships` before returning Circle-scoped data or media.
   - Never send private Vault/baby photos to AI APIs.
   - Preserve client-side EXIF/GPS stripping in `ImageUploader.tsx` and `noindex, nofollow, noimageindex` protections.
2. **Senior- & First-Timer-Friendly:**
   - Prefer generous touch targets (`min-height: 48px` / `tap-target`), clear contrast, and plain-English labels.
   - Add helpful `InfoTip` tooltips or short How-to-Play instructions for new features.
3. **Zero Hardcoded Secrets or Personal Data:**
   - Never commit `.env.local`, API keys, personal domains, email addresses, or cloud project IDs.
   - Use environment variables and update `.env.example` when introducing a new config variable.
4. **Client / Server Module Boundaries:**
   - Keep browser-safe helpers in `src/lib/` (like `relationships.ts`, `households.ts`, `home-customizer.ts`, `push-client.ts`, `map-quests.ts`) completely free of database/Node-only imports (`pg`, `web-push`, `node:*`).

---

## Local Development Setup

You can run the full app locally in ~5 minutes (no paid API keys required — email falls back to on-screen one-tap links, storage falls back to `./.local-media/`, and the Vice 3D map + Three.js houses use free OpenFreeMap vector tiles):

```bash
# 1. Fork the repo on GitHub, then clone your fork
git clone https://github.com/<your-username>/family-gamification.git
cd family-gamification

# 2. Install dependencies
npm install

# 3. Create your local environment file
cp .env.example .env.local
# Set DATABASE_URL (PostgreSQL + PostGIS), AUTH_SECRET, and AI_OWNER_EMAILS=you@example.com

# 4. Initialize the database (idempotent, never seeds demo accounts)
npm run db:setup

# 5. Start the dev server
npm run dev
```

See [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) and [docs/BUILDER_GUIDE.md](docs/BUILDER_GUIDE.md) for deeper context.

---

## Pull Request Workflow

1. **Branch from `main`** with a descriptive name:
   ```bash
   git checkout -b feat/new-quest-pack
   # or fix/mobile-map-pin
   ```
2. **Keep PRs focused and small** — one logical change per PR makes review fast and easy.
3. **Run all required checks locally** (the same checks our GitHub Actions CI runs):
   ```bash
   npx tsc --noEmit
   npm run lint -- src
   npm run build
   ```
4. **Open a Pull Request** against `main` using our PR template. Include screenshots or a short screen recording for UI changes (especially mobile/iOS PWA views).
5. Once CI passes and review feedback is addressed, a maintainer will **squash-merge** your PR into `main`!

---

## Questions?
Open a GitHub Discussion or Issue — no question is too small. Happy building!
