# INNDOS cPanel staging bundle

This package prepares the web build and API for a **staging** deployment on
Namecheap Shared cPanel. It does not change DNS, copy production data, configure
provider accounts, or publish the Android app.

## Contents

- `public_html/`: Vite web build plus Apache SPA routing rules.
- `api/`: compiled Express API, cPanel startup file, runtime dependencies, and
  a PostgreSQL-to-MySQL data-copy runner.
- `mysql-schema/`: initial MySQL DDL generated from the project's current MySQL
  schema. Import it only into a new, empty staging database.
- `MIGRATION_CHECKLIST.md`: staged setup, checks, and cutover gates.

No credentials or `node_modules` are included.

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

## Important limitations to resolve before production

- **Database:** the API skips PostgreSQL-only startup migrations in MySQL mode.
  Create the MySQL schema before starting it. The included SQL is for an empty
  staging database only. The data-copy runner requires both source PostgreSQL
  and target MySQL to be reachable from where it runs.
- **Media:** Replit Object Storage is the default provider and cannot use
  Replit's local sidecar from Namecheap. Set up GCS mode and migrate the stored
  files while preserving object paths, or implement and verify a separate
  Namecheap file-storage provider.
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
