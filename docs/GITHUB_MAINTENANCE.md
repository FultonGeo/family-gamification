# GitHub Maintainer, Branch Protection & CI/CD Guide

If you're coming from **GitLab**, GitHub has almost identical features under slightly different names. This guide gets your repo locked down, automated, and ready to open source in ~5 minutes.

---

## GitLab → GitHub Quick Cheat Sheet

| GitLab | GitHub Equivalent | Where It Lives Here |
| :--- | :--- | :--- |
| Merge Request (MR) | **Pull Request (PR)** | **Pull requests** tab |
| `.gitlab-ci.yml` | **GitHub Actions Workflows** | `.github/workflows/ci.yml` & `deploy.yml` |
| Protected Branches | **Branch Rulesets** | Settings → Rules → Rulesets |
| CI/CD Variables (Masked / Plain) | **Secrets & Variables** | Settings → Secrets and variables → Actions |
| Service Desk / Confidential Issues | **Private Vulnerability Reporting** | Settings → Code security |
| MR / Issue Templates | **PR & Issue Templates** | `.github/ISSUE_TEMPLATE/` & `PULL_REQUEST_TEMPLATE.md` |

---

## What's Already Set Up in This Repo
- **CI (`.github/workflows/ci.yml`):** Automatically runs `npm ci`, `tsc --noEmit`, `eslint src`, and `next build` on pushes to `main` and Pull Requests (skips docs/markdown-only changes).
- **CD (`.github/workflows/deploy.yml`):** Optional manual-only keyless deploy to Google Cloud Run (**Actions → "Deploy to Cloud Run" → Run workflow → choose a branch**) — safely skipped on forks and until you turn on `ENABLE_CLOUD_RUN_DEPLOY=true`.
- **Dependabot (`.github/dependabot.yml`):** Weekly PRs for outdated `npm` and GitHub Action packages.
- **Open-source docs:** `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue forms, and PR template.

---

## Step 1: Lock `main` so Only You Can Push (Require PRs + Passing CI)
> **Note for GitHub Free:** Branch Rulesets require either a **Public** repository or GitHub Pro. Right now this repo is **Private**, so GitHub blocks creating the Ruleset until you flip it public (or ask us to do it right after!).

1. Open your repo on GitHub: **Settings** → **Rules** → **Rulesets** → **New ruleset** → **New branch ruleset**.
2. Name it **`Protect main`** and set **Enforcement status** → **Active**.
3. Under **Target branches**, click **Add target** → **Include default branch** (this locks `main`).
4. Under **Rules**, check:
   - ✅ **Restrict deletions**
   - ✅ **Block force pushes**
   - ✅ **Require a pull request before merging**
     - Required approvals: `0` while solo (or `1` once you add co-maintainers — otherwise GitHub won't let you merge your own PRs!).
     - ✅ Dismiss stale pull request approvals when new commits are pushed.
   - ✅ **Require status checks to pass**
     - Click **Add checks** → type **`verify`** (from `.github/workflows/ci.yml`) and select it.
5. Under **Bypass list** *(so only you can push directly if you ever need to)*:
   - Click **Add bypass** → select **Repository admin** (`Always` or `Pull request only`).
6. Click **Create**.

> **Recommended Merge Button Setting:** Go to **Settings** → **General** → **Pull Requests**:
> - Keep **Allow squash merging** enabled (clean history!).
> - Check **Automatically delete head branches** after merging.

---

## Step 2: Enable Free GitHub Security Settings
Go to **Settings** → **Code security**:
- ✅ **Private vulnerability reporting** — matches `SECURITY.md` so researchers message you privately.
- ✅ **Dependabot alerts** and **Dependabot security updates**.
- ✅ **Secret scanning** and **Push protection** (available on public repos; blocks accidental API key pushes!).

Go to **Settings** → **Actions** → **General**:
- Under **Fork pull request workflows from outside collaborators**, choose **"Require approval for first-time contributors"** (prevents untrusted PRs from running Actions until you glance at them).
- Under **Workflow permissions**, keep **"Read repository contents and packages permissions"** (least privilege!).

---

## Step 3: Turn On Automatic Cloud Run Deploys (Optional CD)
Our `deploy.yml` uses **keyless Workload Identity Federation** (zero long-lived JSON service-account keys!).

1. In your terminal (replace `<YOUR_PROJECT_ID>` and `<YOUR_PROJECT_NUMBER>`):
   ```bash
   PROJECT_ID="YOUR_PROJECT_ID"
   PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
   REPO="FultonGeo/family-gamification"

   # 1. Create a Workload Identity Pool & GitHub OIDC Provider
   gcloud iam workload-identity-pools create "github-pool" \
     --project="$PROJECT_ID" --location="global" --display-name="GitHub Actions"

   gcloud iam workload-identity-pools providers create-oidc "github-provider" \
     --project="$PROJECT_ID" --location="global" \
     --workload-identity-pool="github-pool" \
     --display-name="GitHub OIDC" \
     --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
     --attribute-condition="assertion.repository == '$REPO'" \
     --issuer-uri="https://token.actions.githubusercontent.com"

   # 2. Create a deploy service account
   gcloud iam service-accounts create "github-deployer" \
     --project="$PROJECT_ID" --display-name="GitHub Cloud Run Deployer"

   SA_EMAIL="github-deployer@${PROJECT_ID}.iam.gserviceaccount.com"

   # 3. Grant only the roles needed to deploy via --source .
   for ROLE in roles/run.admin roles/cloudbuild.builds.editor roles/artifactregistry.writer roles/iam.serviceAccountUser roles/storage.objectAdmin; do
     gcloud projects add-iam-policy-binding "$PROJECT_ID" \
       --member="serviceAccount:${SA_EMAIL}" --role="$ROLE"
   done

   # 4. Allow only this GitHub repo to impersonate it
   gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
     --project="$PROJECT_ID" \
     --role="roles/iam.workloadIdentityUser" \
     --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github-pool/attribute.repository/${REPO}"

   # 5. Print the two values to paste into GitHub Secrets:
   echo "GCP_WORKLOAD_IDENTITY_PROVIDER=projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github-pool/providers/github-provider"
   echo "GCP_SERVICE_ACCOUNT=${SA_EMAIL}"
   ```
2. In GitHub: **Settings** → **Secrets and variables** → **Actions**:
   - **Secrets tab** (add both):
     - `GCP_WORKLOAD_IDENTITY_PROVIDER`
     - `GCP_SERVICE_ACCOUNT`
   - **Variables tab** (add these):
     - `ENABLE_CLOUD_RUN_DEPLOY` = `true`
     - `GCP_PROJECT_ID` = `<your-gcp-project-id>`
     - `GCP_REGION` = `us-east1`
     - `CLOUD_RUN_SERVICE` = `family-quest-hub`
     - `APP_HEALTH_URL` = `https://your-domain.com/api/health`

From then on, deploys are manual: go to **Actions → "Deploy to Cloud Run" → Run workflow**, choose a branch (for example `main`), and run it. It remains gated by `ENABLE_CLOUD_RUN_DEPLOY=true` and checks `/api/health` after deploying.

*(You can still deploy manually anytime with `gcloud run deploy` and update runtime env vars with `npm run sync:env`.)*

---

## Step 4: Pre-Flight Checklist Before Switching Private → Public
- [x] Full git history scanned for leaked API keys (`HISTORY_SECRET_HITS=0`)
- [x] Current repo scanned for personal emails, domains, and project IDs (`SCAN_HITS=0`)
- [x] `.env.local` and `.local-media/` git-ignored
- [x] `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md` committed
- [ ] Step 1 (`Protect main` ruleset) & Step 2 (Security toggles) enabled on GitHub
- [ ] Add a short **About** description & topics on GitHub (e.g., `nextjs`, `pwa`, `family`, `threejs`, `maplibre`, `postgis`, `open-source`)
- [ ] Flip **Settings → General → Danger Zone → Change visibility → Make public**!
- [ ] *(Optional)* Turn on **GitHub Discussions** so new adopters can share ideas and ask setup questions.
