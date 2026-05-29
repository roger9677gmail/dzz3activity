# Codex Project Guide

This repository is the production app for `大自在山活動報名系統`.

Stack:
- Next.js 14 App Router
- MySQL 8 on Cloud SQL
- Cloud Run deployment through `cloudbuild.yaml`
- PWA enabled through `@ducanh2912/next-pwa`

Production:
- GitHub repo: `https://github.com/roger9677gmail/dzz3activity.git`
- Default branch: `master`
- GCP project: `dzz3hc`
- Cloud Run service: `dzz3activity`
- Region: `asia-east1`
- Cloud SQL instance: `dzz3hc:asia-east1:dzz3`
- Production URL: `https://dzz3activity-zcmxtcnj3q-de.a.run.app`

## Read First

- Treat `CLAUDE.md` as the detailed project rulebook.
- Keep this `AGENTS.md` as the quick-start guide for Web Codex / cloud tasks.
- Do not edit generated build output such as `.next/`, `public/sw.js`, `public/workbox-*.js`, or `public/swe-worker-*.js` unless the task explicitly concerns generated PWA assets.
- Preserve unrelated user changes. Check `git status --short --branch` before editing.

## Version Rule

Every production code change that will be deployed must bump:

```js
src/lib/version.js
```

Format:

```text
v<YYMMDD>.<SS>
```

Example: `v260529.01`.

Use the Asia/Taipei date for the version. Increment the same-day serial by one. Include the version in the commit message, for example:

```text
feat: 調整活動報名流程 (v260529.01)
```

Current app display names:
- `APP_NAME`: `大自在山活動報名系統`
- `APP_SHORT_NAME`: `大自在山`

## Local / Web Codex Setup

Install dependencies:

```bash
npm ci
```

Build check:

```bash
npm run build
```

Run locally:

```bash
npm run dev
```

The app expects production secrets at deploy time. Do not invent secret values. For cloud tasks without GCP credentials, limit work to code changes and build checks.

## Database Migration

Schema changes go into `scripts/migrate.js`:

1. Add new columns/tables to the `SCHEMA` block for fresh databases.
2. Add idempotent `ALTER TABLE` / migration logic for existing databases.
3. Run migration before deploying code that depends on the new schema.

Migration helper:

```bash
npm run db:migrate
```

This uses `scripts/db-proxy.sh`, Cloud SQL Auth Proxy, `gcloud` ADC, and Secret Manager. In Web Codex, only run it if the cloud environment has the required GCP credentials and the user explicitly wants production migration.

Known production command used from local Windows/Git Bash:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS='C:\Users\RogerChuang\AppData\Roaming\gcloud\application_default_credentials.json'; $env:CLOUD_SQL_PROXY='C:/tmp/cloud-sql-proxy.exe'; & 'C:\Program Files\Git\bin\bash.exe' scripts/db-proxy.sh migrate
```

## Deploy

Deployment is via Cloud Build:

```bash
gcloud builds submit --project=dzz3hc --config=cloudbuild.yaml \
  --substitutions="_CLOUDSQL_INSTANCE=dzz3hc:asia-east1:dzz3,SHORT_SHA=<version>,_SMTP_USER=roger9677@gmail.com,_SMTP_FROM=大自在山活動報名系統 <roger9677@gmail.com>"
```

After deploying, verify:

```bash
gcloud run services describe dzz3activity --project=dzz3hc --region=asia-east1 --format="value(status.latestReadyRevisionName)"
gcloud run services describe dzz3activity --project=dzz3hc --region=asia-east1 --format="value(status.url)"
```

## Current Feature Notes

- Registration/login uses email and password, plus optional Passkey / device biometrics.
- Passkey is implemented with WebAuthn. The app stores public keys, not face images.
- Member activity pages separate current, past, and past-participated events. Past participated events are read-only.
- Admin event list hides past events by default behind a collapsible section.
- Event types currently include puja, camp, and general behavior in `src/lib/event-types.js`.
- Event promo images are stored as resized data URLs in `events.promo_image`.
- PWA installed app name should display as `大自在山`.

## Common Safety Checks

Before finishing code changes:

```bash
npm run build
git status --short --branch
```

If schema changed, also confirm migration was run or clearly tell the user it was not run.
