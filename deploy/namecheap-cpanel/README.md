# INNDOS cPanel staging bundle

This package prepares the web build and API for a **staging** deployment on
Namecheap Shared cPanel. It does not change DNS, copy production data, configure
provider accounts, or publish the Android app.

## Contents

- `public_html/`: Vite web build plus Apache SPA routing rules.
- `api/`: compiled Express API, cPanel startup file, runtime dependencies, and
  PostgreSQL-to-MySQL and JSON-table import tools.
- `mysql-schema/`: initial MySQL DDL generated from the project's current MySQL
  schema. Import it only into a new, empty staging database.
- `source-tools/`: Replit-side object-storage copy script.
- `MIGRATION_CHECKLIST.md`: staged setup, checks, and cutover gates.

No credentials, production rows, uploaded files, or `node_modules` are included.

## Build a fresh bundle

From the workspace root:

```bash
bash scripts/build-namecheap-cpanel.sh
```

The bundle is written to `generated-artifacts/namecheap-cpanel-staging.zip`.
The builder deliberately does not reuse Replit's client-side Google/Facebook/
LinkedIn keys. If staging needs those features, supply domain-restricted values
through the `CPANEL_GOOGLE_API_KEY`, `CPANEL_GOOGLE_CLIENT_ID`,
`CPANEL_FACEBOOK_APP_ID`, and `CPANEL_LINKEDIN_CLIENT_ID` environment variables
when building. Do not put keys in this ZIP or commit them.

## cPanel layout

1. Create a staging website subdomain and a separate API subdomain, for example
   `staging.example.com` and `api-staging.example.com`. Do not point the live
   domain at this package yet.
2. Upload `public_html/` contents to the staging website's document root.
3. In `public_html/namecheap-config.js`, set `apiBaseUrl` to the API origin
   only, such as `https://api-staging.example.com` (no trailing `/api`).
4. In **cPanel → Setup Node.js App**, create a Node 24 production app on the API
   subdomain. Keep its application root outside `public_html`, set the startup
   file to `app.js`, upload the contents of `api/`, and install dependencies
   using cPanel's Node.js app interface.
5. Add the required environment variables from `api/.env.example` using
   cPanel's environment-variable controls. Keep actual credentials out of the
   archive and source control.

The API's routes include the `/api` prefix, so the website will call paths such
as `https://api-staging.example.com/api/healthz`.

## Move production database rows

The schema SQL creates the 28 MySQL tables but contains no user or listing rows.
The production database currently reports 26 tables and about 5,700 estimated
rows; the count is approximate. The two extra MySQL tables are empty
`conversations` and `messages` tables.

For Replit-managed production data, export each table as JSON from **Tools →
Database → Production Database**. Name each file after its table, for example
`users.json`, and upload the exports into `data-export/` inside the cPanel API
application root. Do not put these files in `public_html`, Git, or a chat
attachment. `DATABASE_URL` available to the Replit workspace points to
development, not production.

Before starting the API on cPanel, import the schema and run:

```bash
node import-json-export.mjs --dry-run
node import-json-export.mjs
```

The importer requires the 26 production table exports and an empty staging
database. It preserves password hashes, clears password-reset tokens, skips
short-lived OTP codes, and skips the `settings` table because it may contain
provider credentials. Re-enter SMS, email, payment, AI, and other credentials
in cPanel/admin settings. Remove the JSON exports from the host after validating
the import; they contain private user data.

The separate `migrate-postgres-to-mysql.mjs` runner is only for a PostgreSQL
source that the cPanel host can legitimately reach. Do not use the workspace's
development `DATABASE_URL` as the production source.

## Move uploaded files

The database stores object paths; file bytes are in Replit App Storage and are
not included in the ZIP. The project needs an external GCS bucket for
Namecheap—the Replit storage sidecar is not available in cPanel.

1. Create a destination GCS bucket and a service account with access to list,
   read, and create objects.
2. Add these temporary destination credentials as Replit Secrets:
   `MIGRATION_GCS_PROJECT_ID`, `MIGRATION_GCS_CLIENT_EMAIL`,
   `MIGRATION_GCS_PRIVATE_KEY`, `MIGRATION_PRIVATE_OBJECT_DIR`, and
   `MIGRATION_PUBLIC_OBJECT_SEARCH_PATHS`. Keep their values out of chat and
   source control.
3. Run the source-side copy from the Replit workspace:

   ```bash
   node artifacts/api-server/copy-replit-storage-to-gcs.mjs --dry-run
   node artifacts/api-server/copy-replit-storage-to-gcs.mjs
   ```

   It copies every object under the configured private and public source
   prefixes, preserves relative object paths and ACL metadata, and does not
   overwrite destination files with different contents. It reports only
   counts and total bytes, not file names.
4. Set cPanel's `OBJECT_STORAGE_PROVIDER=gcs`, `GCS_PROJECT_ID`,
   `GCS_CLIENT_EMAIL`, `GCS_PRIVATE_KEY`, `PRIVATE_OBJECT_DIR`, and
   `PUBLIC_OBJECT_SEARCH_PATHS` to the destination values. Keep the public path
   list in the same order as the Replit source list.
5. Test public listing images and authorized private document downloads through
   the new API. Keep the source bucket unchanged until those checks pass.

The private bucket may contain identity and business documents. Restrict access
to the destination bucket and remove the temporary `MIGRATION_GCS_*` secrets
from Replit after the copy is verified.

## Important limitations to resolve before production

- **Database:** the API skips PostgreSQL-only startup migrations in MySQL mode.
  Create and import the MySQL schema before starting it. The database export
  and file copy steps above are manual, one-time staging operations.
- **Shared-hosting runtime:** the API uses `sharp`, FFmpeg/FFprobe, and a
  daily in-process reminder timer. Confirm the required native packages and
  binaries are available, test under your account's CPU limits, and decide how
  to run scheduled reminders reliably. Do not treat a successful Node.js app
  start as proof that these features work.
- **Replit integrations:** the AI proxy and connector-dependent features need
  external-host verification or replacement credentials before migration.
- **Mobile:** the Android/iOS app is not part of this cPanel package. Update its
  API origin and produce a new mobile build only when the new API is ready.

Use the checklist before moving any live traffic. Keep the Replit deployment
available as the rollback target until production data, uploads, payments, SMS,
email, login, and mobile clients have all been verified.
