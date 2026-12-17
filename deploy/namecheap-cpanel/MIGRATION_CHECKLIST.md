# Staged Namecheap migration checklist

This is a **staging-first** checklist. Nothing here changes the live domain.
Do not use the production database or real payment/SMS credentials for routine
staging tests.

## 1. Confirm the hosting account

- [ ] Confirm **Setup Node.js App** appears in cPanel for this specific plan.
- [ ] Confirm Node 24 is selectable.
- [ ] Ask Namecheap whether this account supports `sharp`, FFmpeg, and FFprobe.
- [ ] Check the account's CPU/memory limits against image and video processing.
- [ ] Confirm there is enough storage for the web files and any files you intend
  to keep on the account.
- [ ] Create staging subdomains and SSL certificates without changing the live
  domain's DNS records.

Namecheap's shared-hosting limits restrict sustained CPU use and prohibit
unattached server processes. The API's in-process reminder timer and video
processing must be tested or moved to a suitable scheduler/runtime before
production.

## 2. Prepare a staging database

- [ ] Create a new, empty MySQL database and a dedicated database user in cPanel.
- [ ] Grant that user access only to the new staging database.
- [ ] Import `mysql-schema/0000_initial.sql` into that empty database.
- [ ] Configure the API with `DB_DIALECT=mysql`, `MYSQL_HOST=localhost`, the
  cPanel database name/user/password, and fresh staging JWT/session secrets.
- [ ] Start the API only after the schema is present; verify
  `https://api-staging.example.com/api/healthz`.

The existing API intentionally skips its PostgreSQL-specific migrations when
`DB_DIALECT=mysql`; do not rely on API startup to create the MySQL schema.

### Optional production data copy

Only do this after making and verifying a separate backup of the source
PostgreSQL database and confirming the staging data is permitted.

- [ ] Set `SOURCE_DATABASE_URL` temporarily where the migration runner can reach
  both source PostgreSQL and Namecheap MySQL. Namecheap shared MySQL is local to
  the hosting account; remote connections are normally restricted.
- [ ] Run `node migrate-postgres-to-mysql.mjs --dry-run` first and review the
  table counts.
- [ ] Copy data only into an empty target, after reviewing the dry-run and
  backup. The runner refuses a non-empty target by default.
- [ ] Remove the temporary source database URL from the host environment after
  migration.
- [ ] Compare row counts and verify login, listings, bookings, subscriptions,
  notifications, CMS pages, and settings before proceeding.

Do not use the runner's `--allow-existing` option for a first migration.

## 3. Move photos and other files

- [ ] Provision the chosen external storage provider. The package is configured
  for the project's existing GCS mode; it does not include credentials.
- [ ] Configure `OBJECT_STORAGE_PROVIDER=gcs`, the GCS service-account
  environment variables, `PRIVATE_OBJECT_DIR`, and
  `PUBLIC_OBJECT_SEARCH_PATHS` in cPanel.
- [ ] Copy the existing object files to the target storage while preserving
  their object keys/paths.
- [ ] Test representative photos, profile documents, listing videos, and
  downloads through the new API.
- [ ] Keep the Replit bucket unchanged until the new storage has passed these
  checks.

## 4. Configure and test the web/API pair

- [ ] Upload the `api/` contents to the cPanel Node application's root, which
  must be outside `public_html`.
- [ ] Select Node 24, production mode, and `app.js` as the startup file.
- [ ] Install dependencies from the cPanel Node.js app interface and set all
  required environment variables there—not in the ZIP.
- [ ] Configure `public_html/namecheap-config.js` with the API origin only.
- [ ] Upload the contents of `public_html/` to the staging website document
  root; keep `.htaccess` beside `index.html`.
- [ ] Confirm staging `robots.txt` blocks crawling. Before production, restore
  the production `robots.txt` and sitemap rules.
- [ ] Verify SPA refreshes, API health, property browsing, image loading,
  sign-in/signup, bookings, owner tools, and admin tools.
- [ ] Verify Google/Facebook/LinkedIn login origins, maps, email, SMS, payment
  callbacks, AI-backed features, and RevenueCat-related server calls on
  staging. Use test/sandbox accounts and credentials.
- [ ] Decide how daily reminders will run. The current API starts a timer inside
  its web process; do not assume that is reliable on Shared cPanel or across
  app restarts.
- [ ] Check cPanel and application logs after restarts and test with a
  representative mobile device.

## 5. Production cutover — not performed by this bundle

- [ ] Schedule a brief write freeze or documented final data sync.
- [ ] Take fresh database and object-storage backups.
- [ ] Repeat the final data/media sync and verify counts and sample files.
- [ ] Update OAuth, payment, email, SMS, map, and API callback settings for the
  production domain.
- [ ] Update the mobile app's API origin and release a new mobile build.
- [ ] Change DNS only after sign-off; keep Replit running and unchanged during
  the rollback window.
- [ ] If any production check fails, restore DNS to the previous host and keep
  the source data untouched while investigating.

No DNS change, production data copy, or payment-provider change has been made
as part of this package.
