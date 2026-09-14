---
name: Namecheap MySQL hosting
description: The hosting constraint and deployment boundary for the Namecheap MySQL move.
---

Namecheap's MySQL `localhost` is local to the Namecheap hosting account. The API must run on that same account; a Replit workflow cannot reach the database by using `MYSQL_HOST=localhost`.

**Why:** The database connection details are valid only from the Namecheap runtime, so schema creation and PostgreSQL-to-MySQL data transfer cannot be completed from the Replit development container.

**How to apply:** Keep the MySQL dialect support in the app, but run the schema push/import and data migration from Namecheap or another host that is explicitly allowed to connect to the Namecheap database. Keep credentials in the host's secret/environment manager.