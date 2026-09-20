---
name: Native Google Maps release setup
description: Native map provider behavior when Expo Launch does or does not supply the Google Maps key.
---

When a valid Google Maps key is available during prebuild, native screens use Google Maps. If Expo Launch does not supply it, iOS uses the native Apple Maps provider and Android shows an explicit unavailable state.

**Why:** Expo Launch repeatedly reached prebuild without the publishing secret even though the project secret existed. A hard build failure blocked App Store publishing, while iOS has a functional native map provider that does not require the Google key.

**How to apply:** Keep the key-based Google configuration as an enhancement, not a release prerequisite. Never embed the key in source or public config.