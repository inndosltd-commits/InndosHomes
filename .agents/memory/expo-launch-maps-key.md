---
name: Expo Launch Maps key
description: Preferred publishing secret for enabling Google Maps without making iOS publishing depend on secret injection.
---

Use an `EXPO_PUBLIC_`-prefixed Publishing Deployment Secret, with `GOOGLE_API_KEY` as a compatibility fallback, when Google Maps is desired. The native build must remain valid when neither variable reaches Expo Launch.

**Why:** Expo Launch can omit publishing secrets from its remote prebuild environment even when the names exist in Replit settings.

**How to apply:** Treat the key as optional for iOS because the app falls back to Apple Maps. Keep Android's no-key state explicit and never hardcode the secret.