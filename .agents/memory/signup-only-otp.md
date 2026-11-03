---
name: Signup-only OTP
description: Product rule for when INNDOS requires phone verification.
---

Require phone OTP during new account registration only. Existing users sign in with email and password without an OTP challenge; the registration setting controls signup verification, not login.

**Why:** the user explicitly requested OTP only for signup or new registration.

**How to apply:** keep this behavior consistent across web, mobile, and API authentication flows; do not tie password sign-in to the signup OTP setting.
