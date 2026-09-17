---
name: RevenueCat store catalog setup
description: RevenueCat project and testing constraints for native INNDOS subscriptions
---

RevenueCat's current project API accepts App Store and Play Store app types but rejects a `test_store` app type. Native subscription testing therefore uses App Store sandbox/TestFlight and Google Play license testers rather than a RevenueCat test-store app.

**Why:** Attempting to create a test-store app was rejected by the live RevenueCat API even though platform app creation and catalog setup succeeded.

**How to apply:** Keep mobile products and offerings in RevenueCat, and complete the store-side product, credential, and tester setup before relying on purchase or restore behavior in release builds.