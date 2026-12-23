# MFA

Optional TOTP with recovery codes. Enable it with `totp: true`. The issuer in the authenticator URI is the application name. Enrollment stays inactive until the user verifies a current code. Email or SMS one-time codes stay off.

Sign-in with a verified authenticator returns `twoFactorRedirect` and does not create a session until `/two-factor/verify-totp` or `/two-factor/verify-backup-code` succeeds. Render the QR code in the browser from the `otpauth` URI. Keep secrets, backup codes, and TOTP URIs out of logs.

Account deletion removes the user's `twoFactor` row. `mongoDatabase` replaces a non-unique `twoFactor.userId` index with a unique one and removes that non-unique index if the Mongo adapter creates it again. Google and passkey sign-in still need a matching second-factor policy when those methods are offered.
