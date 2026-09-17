---
name: Admin account viewing
description: Security and UX rules for letting administrators operate a client account temporarily.
---

Admin account switching must be server-authorized, limited to non-privileged client roles, short-lived, and reversible without replacing or losing the original admin session. The active client view must clearly identify itself and provide a direct return-to-admin action.

**Why:** This feature gives an admin the client's permissions to reproduce account issues, so an unbounded token or hidden exit path could create privilege escalation or leave the admin in the wrong account.

**How to apply:** Issue a separate expiring impersonation token, reject admin/developer targets, preserve the original admin token separately, return impersonation metadata from the session endpoint, and keep the banner visible across routes.