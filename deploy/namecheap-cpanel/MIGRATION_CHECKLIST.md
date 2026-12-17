# Staged Namecheap migration checklist

This is a **staging-first** checklist. Nothing here changes the live domain.
Do not use the production database or real payment/SMS credentials for routine
staging tests.

## 1. Confirm the hosting account

- [ ] Confirm **Setup Node.js App** appears in cPanel for this specific plan.
- [ ] Select Node 24 for the API application.
- [ ] Verify `sharp`, FFmpeg, and FFprobe resolve inside the running app.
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
- [ ] Keep the API stopped until production rows have been imported.

The existing API intentionally skips its PostgreSQL-specific migrations when
`DB_DIALECT=mysql`; do not rely on API startup to create the MySQL schema.

### Copy production rows

- [ ] In **Tools → Database → Production Database**, export each of the 26
  production tables as JSON. Do not use the Replit workspace's `DATABASE_URL`;
  that variable points at development.
- [ ] Keep exports on a private device, name each file after its table, and
  upload them to `data-export/` inside the cPanel API application root—not
  `public_html`.
- [ ] Keep the API stopped. First run `node import-json-export.mjs --dry-run`;
  fix any missing table or JSON-format errors before importing.
- [ ] Run `node import-json-export.mjs` only against the empty staging database.
- [ ] Start the API after the import; verify
  `https://api-staging.example.com/api/healthz`.
- [ ] Compare imported counts and test sign-in, listings, bookings,
  subscriptions, notifications, referrals, and CMS pages.
- [ ] Remove the JSON exports from cPanel after validation. They contain private
  user data and password hashes.

The importer clears password-reset tokens, skips OTP rows, and omits the
`settings` table to avoid copying provider credentials. Re-enter provider and
site settings through cPanel/admin configuration. The direct PostgreSQL-to-MySQL
runner is an alternative only if a production PostgreSQL connection is
available and authorized from the host; never substitute the development URL.

## 3. Move photos and other files

- [ ] Create a destination GCS bucket and a service account that can list, read,
  and create objects.
- [ ] Add the destination `MIGRATION_GCS_*`,
  `MIGRATION_PRIVATE_OBJECT_DIR`, and `MIGRATION_PUBLIC_OBJECT_SEARCH_PATHS`
  values as temporary Replit Secrets. Do not paste credentials into chat.
- [ ] Run `node artifacts/api-server/copy-replit-storage-to-gcs.mjs --dry-run`
  from the Replit workspace to count the source objects and estimate bytes.
- [ ] Review that total, then run the same command without `--dry-run`. It
  copies all objects under both configured source prefixes, preserves relative
  paths and ACL metadata, and never overwrites a different destination object.
- [ ] Configure cPanel with `OBJECT_STORAGE_PROVIDER=gcs`, the destination
  `GCS_*` credentials, `PRIVATE_OBJECT_DIR`, and
  `PUBLIC_OBJECT_SEARCH_PATHS`.
- [ ] Test representative photos, profile documents, listing videos, and
  authorized private downloads through the new API.
- [ ] Keep the Replit bucket unchanged until the new storage has passed these
  checks.
- [ ] Remove temporary migration credentials from Replit after verification.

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
