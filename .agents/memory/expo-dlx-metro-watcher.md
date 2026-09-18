---
name: Expo dlx Metro watcher interaction
description: Running pnpm dlx from the workspace can expose its temporary cache to Metro and trigger an ENOENT watcher crash.
---

Avoid running temporary pnpm dlx commands while the Expo Metro workflow is actively watching the monorepo when possible.

**Why:** Metro can discover pnpm dlx temporary directories under the workspace cache and fail when pnpm removes a transient directory during dependency installation.

**How to apply:** If the mobile workflow fails with an ENOENT path under `.cache/pnpm/dlx`, wait for the one-off command to finish and restart the managed Expo workflow; do not treat it as an application-code failure.