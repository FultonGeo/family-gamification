# Contributing to Family Quest Hub

First off — **thank you for being here!** Whether this is your **very first open-source pull request** or you've been shipping code for years, contributions of all sizes are warmly welcomed.

By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

## Contribution Licensing
By submitting a pull request, issue, or other contribution to this repository, you agree that your contribution is licensed under the [Elastic License 2.0 (ELv2)](LICENSE) and you grant the copyright holder (FultonGeo) a perpetual, worldwide, non-exclusive, royalty-free, irrevocable license to use, modify, sublicense, distribute, and offer your contribution as part of any hosted or commercial version of Family Quest Hub. You also confirm that you have the right to grant this license.

---

## Ways to Contribute
- **Report bugs** or **suggest features** using our GitHub issue templates.
- **Pick up a [`good first issue`](https://github.com/FultonGeo/family-gamification/labels/good%20first%20issue)** — scoped specifically for newcomers!
- **Improve accessibility & UX** (clearer wording, larger tap targets, better tooltips/guides for grandparents).
- **Add games, trivia packs, US Geo-Radar landmarks, 3D house props, or quest templates.**
- **Harden privacy, security, or performance.**
- **Improve docs & deployment guides** (Railway, Render, Fly.io, Coolify, Unraid, Synology NAS, AWS, Azure, etc.).

---

## Core Design Principles
Please keep these non-negotiables in mind when submitting changes:

1. **Private Photos & Data First:**
   - Family photos and voice notes must **never** be exposed via public URLs.
   - Always check both the session cookie **and** Postgres `circle_memberships` before returning Circle-scoped data or media.
   - Never send private family Vault photos or personal data to AI APIs.
   - Preserve client-side EXIF/GPS stripping in `ImageUploader.tsx` and `noindex, nofollow, noimageindex` protections.
2. **Senior- & First-Timer-Friendly:**
   - Prefer generous touch targets (`min-height: 48px` / `tap-target`), clear contrast, and plain-English labels.
   - Add helpful `InfoTip` tooltips or short How-to-Play instructions for new features.
3. **Zero Hardcoded Secrets or Personal Data:**
   - Never commit `.env.local`, API keys, personal domains, email addresses, or cloud project IDs.
   - Use environment variables and update `.env.example` when introducing a new config variable.
4. **Client / Server Module Boundaries:**
   - Keep browser-safe helpers in `src/lib/` (like `relationships.ts`, `households.ts`, `home-customizer.ts`, `push-client.ts`, `map-quests.ts`) completely free of database/Node-only imports (`pg`, `web-push`, `node:*`, cloud storage SDKs).
5. **Cloud-Agnostic First (Zero Vendor Lock-In):**
   - Never tie core features to a single cloud provider.
   - Keep storage (`local`, `s3`/R2/MinIO/B2, `azure`, `gcs`), databases (any PostgreSQL + PostGIS), and email (Resend, any SMTP, or dev on-screen fallback) pluggable so anyone can self-host or choose their preferred platform.

---

## First Time Contributing to Open Source? Start Here!

Never opened a pull request before? Here's the exact workflow — no prior experience needed:

1. **Find an issue** labeled [`good first issue`](https://github.com/FultonGeo/family-gamification/labels/good%20first%20issue) and leave a quick comment saying *"I'd like to try this!"* so we don't duplicate work.
2. **Click "Fork"** in the top-right corner of this GitHub repo to create your own copy.
3. **Clone your fork, install packages & start the local database** (takes ~2 minutes with [Docker Desktop](https://www.docker.com/products/docker-desktop/) and [Node.js 22 LTS](https://nodejs.org/)):
   ```bash
   git clone https://github.com/<your-username>/family-gamification.git
   cd family-gamification
   npm install
   cp .env.example .env.local
   # (Windows PowerShell: Copy-Item .env.example .env.local)

   # Generate a local AUTH_SECRET and paste it into .env.local
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

   # Start PostgreSQL + PostGIS locally, seed quest templates, and launch the app
   docker compose up -d db
   npm run db:setup
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000)! Without email configured, `/login` shows a **one-tap preview sign-in link** right on screen.
4. **Create a branch** for your change:
   ```bash
   git checkout -b feat/my-awesome-change
   # or: git checkout -b fix/typo-in-help-page
   ```
5. **Make your edits** and run the exact same checks our CI runs:
   ```bash
   npx tsc --noEmit
   npm run lint -- src
   npm run build
   ```
6. **Commit and push** your branch to your fork:
   ```bash
   git add -A
   git commit -m "Describe your change clearly"
   git push -u origin feat/my-awesome-change
   ```
7. **Open a Pull Request** on GitHub! Fill out the PR template and attach a screenshot if you changed the UI (especially mobile/iOS PWA layouts).
8. Once CI passes and review notes are addressed, a maintainer will **squash-merge** your PR into `main`!

> **Stuck on anything?** Ask in [GitHub Discussions](https://github.com/FultonGeo/family-gamification/discussions) or comment on the issue — we are happy to help beginners learn!

---

## Further Reading
- **[docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)** — Full setup across local servers, Docker Compose, AWS, Azure, R2/MinIO, Railway, Render, Fly.io & Google Cloud
- **[docs/BUILDER_GUIDE.md](docs/BUILDER_GUIDE.md)** — Architecture decisions, privacy design & gamification philosophy
- **[docs/GITHUB_MAINTENANCE.md](docs/GITHUB_MAINTENANCE.md)** — Branch protection & CI/CD details
