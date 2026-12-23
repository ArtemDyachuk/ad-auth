# MFA

Optional TOTP with recovery codes. Enable it with `totp: true`. The issuer in the authenticator URI is the application name. Enrollment stays inactive until the user verifies a current code. Email or SMS one-time codes stay off.

Sign-in with a verified authenticator returns `twoFactorRedirect` and does not create a session until `/two-factor/verify-totp` or `/two-factor/verify-backup-code` succeeds. Render the QR code in the browser from the `otpauth` URI. Keep secrets, backup codes, and TOTP URIs out of logs.

Account deletion removes the user's `twoFactor` row. `mongoDatabase` replaces a non-unique `twoFactor.userId` index with a unique one and removes that non-unique index if the Mongo adapter creates it again. When TOTP is enabled, Google sign-in for an account with an authenticator continues at `/two-factor`, or at `twoFactorPath` when that same-origin path is set, and does not leave a session in place. Passkey sign-in requires user verification and does not start a TOTP challenge.
