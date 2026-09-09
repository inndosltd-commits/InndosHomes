---
name: CMS styling boundary
description: The visual relationship between the developer CMS and public website chrome.
---

CMS styling should make the developer control room feel consistent with the front pages without changing the public header typography or its established navigation treatment.

**Why:** The CMS restyle was accidentally applied to the shared public Navbar, changing normal mixed-case navigation into small uppercase control-room labels. The public header is user-facing product chrome and must retain its original typography.

**How to apply:** Scope control-room font, tracking, and label styles to `DeveloperCMS` and CMS-only components. When updating shared layout components, preserve the public Navbar and mobile navigation font classes unless the user explicitly requests a public-header redesign.