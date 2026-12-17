#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUTPUT="$ROOT/generated-artifacts/namecheap-cpanel"
PACKAGE="$OUTPUT/package"
API_DIR="$PACKAGE/api"

rm -rf "$OUTPUT"
mkdir -p "$PACKAGE/public_html" "$API_DIR/dist" "$PACKAGE/mysql-schema" "$PACKAGE/source-tools"

echo "Building the static website without Replit-provided browser keys or URLs..."
env -u REPLIT_INTERNAL_APP_DOMAIN -u REPLIT_DEV_DOMAIN \
GOOGLE_API_KEY="${CPANEL_GOOGLE_API_KEY:-}" \
GOOGLE_CLIENT_ID="${CPANEL_GOOGLE_CLIENT_ID:-}" \
FACEBOOK_APP_ID="${CPANEL_FACEBOOK_APP_ID:-}" \
LINKEDIN_CLIENT_ID="${CPANEL_LINKEDIN_CLIENT_ID:-}" \
NODE_ENV=production \
PORT=21995 \
BASE_PATH=/ \
pnpm --filter @workspace/inndos run build

echo "Building the API..."
pnpm --filter @workspace/api-server run build

cp -a "$ROOT/artifacts/inndos/dist/public/." "$PACKAGE/public_html/"
cp "$ROOT/deploy/namecheap-cpanel/web/.htaccess" "$PACKAGE/public_html/.htaccess"
printf 'User-agent: *\nDisallow: /\n' > "$PACKAGE/public_html/robots.txt"
cp "$ROOT/deploy/namecheap-cpanel/api/app.js" "$API_DIR/app.js"
cp "$ROOT/deploy/namecheap-cpanel/api/package.json" "$API_DIR/package.json"
cp "$ROOT/deploy/namecheap-cpanel/api/.env.example" "$API_DIR/.env.example"
cp "$ROOT/deploy/namecheap-cpanel/api/import-json-export.mjs" "$API_DIR/import-json-export.mjs"
cp "$ROOT/artifacts/api-server/dist/"*.mjs "$API_DIR/dist/"
cp "$ROOT/artifacts/api-server/copy-replit-storage-to-gcs.mjs" "$PACKAGE/source-tools/"

echo "Generating an initial MySQL schema snapshot..."
DB_DIALECT=mysql \
pnpm --filter @workspace/db exec drizzle-kit generate \
  --dialect mysql \
  --schema "$ROOT/lib/db/src/schema/mysql.ts" \
  --out "$PACKAGE/mysql-schema" \
  --name initial

echo "Preparing the PostgreSQL-to-MySQL data-copy runner..."
pnpm --filter @workspace/api-server exec esbuild \
  "$ROOT/scripts/src/migrate-postgres-to-mysql.ts" \
  --bundle \
  --platform=node \
  --format=esm \
  --packages=external \
  --outfile="$API_DIR/migrate-postgres-to-mysql.mjs"

cp "$ROOT/deploy/namecheap-cpanel/README.md" "$PACKAGE/README.md"
cp "$ROOT/deploy/namecheap-cpanel/MIGRATION_CHECKLIST.md" "$PACKAGE/MIGRATION_CHECKLIST.md"

cd "$OUTPUT"
rm -f "$ROOT/generated-artifacts/namecheap-cpanel-staging.zip"
zip -qr "$ROOT/generated-artifacts/namecheap-cpanel-staging.zip" package
echo "Created generated-artifacts/namecheap-cpanel-staging.zip"
