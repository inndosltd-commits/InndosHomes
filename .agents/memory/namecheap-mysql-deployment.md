---
name: Namecheap MySQL hosting
description: The hosting constraint and deployment boundary for the Namecheap MySQL move.
---

Namecheap's MySQL `localhost` is local to the Namecheap hosting account. The API and the PostgreSQL-to-MySQL migration runner must run on that same account, or the database must be exposed through an explicitly allowed remote connection; a Replit workflow cannot reach it by using `MYSQL_HOST=localhost`.

**Why:** The database connection details are valid only from the Namecheap runtime, so schema creation and PostgreSQL-to-MySQL data transfer cannot be completed from the Replit development container.

**How to apply:** Keep the MySQL dialect support and migration runner in the app, but run the schema push/import and data migration from Namecheap or another host that is explicitly allowed to connect to the Namecheap database. Outside Replit, use the GCS storage provider with service-account secrets instead of the Replit object-storage sidecar. Keep all credentials in the host's secret/environment manager.