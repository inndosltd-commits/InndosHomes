---
name: CMS publish restore snapshots
description: CMS publishing keeps one reversible snapshot of the page version that was live immediately before the latest publish.
---

CMS page publishing should preserve the previous published document and timestamp as a one-step restore snapshot. Restoring swaps the current published document into the snapshot slot, so the last two published versions remain reversible. When no prior CMS snapshot exists but a CMS page is currently published, the editor's Restore to default design action should unpublish the CMS page and return the public route to its default design while keeping the CMS draft available.

**Why:** Developers need a safe way to undo a newly published design without deleting the draft. Before a second CMS publication exists, the only meaningful previous public version is the built-in page, and the user explicitly chose Restore to provide that rollback.

**How to apply:** If `publishedBackup` exists, Restore replaces the public page with the previous CMS version. If it does not exist and the CMS page is published, Restore to default design should use the unpublish behavior, preserve the draft, and report that the default design is live again. Keep version-to-version restore reversible.