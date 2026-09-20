---
name: Expo Launch frozen lockfiles
description: Expo Launch installs pnpm workspaces with frozen lockfiles, so duplicate or drifted mobile manifest entries stop publishing before prebuild.
---

Keep each mobile package dependency declared once and regenerate the workspace lockfile whenever its manifest changes.

**Why:** Expo Launch runs `pnpm install --frozen-lockfile`; a manifest/lockfile specifier mismatch fails before native prebuild or App Store submission.

**How to apply:** When an Expo Launch install fails with `ERR_PNPM_OUTDATED_LOCKFILE`, compare the mobile manifest importer with `package.json`, remove duplicate dependency declarations, regenerate the lockfile, and verify with a frozen install.