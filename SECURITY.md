# Security

Use isolated test accounts and credentials. This library has not had an independent security audit.

## Deployment

- Use HTTPS outside localhost.
- Give each deployment its own random `BETTER_AUTH_SECRET` and a fixed application origin.
- Use same-origin browser callbacks.
- Enable MongoDB transactions in production. Standalone MongoDB is for development.
- Verify the unique user email index.
- Keep database-backed rate limits enabled.
- On Vercel, set `clientIp: "vercel"`. Other hosts must configure the trusted proxy headers or addresses.

## Auth behavior

Better Auth owns passwords, cookies, origin checks, verification links, and sessions.

- Verification links expire after one hour.
- Password reset links expire after 30 minutes, work once, and revoke all sessions.
- Changing a password always revokes other sessions. Adding a first password uses the same password rules as sign-up.
- Changing email or listing sessions requires a sign-in within 15 minutes.
- Browser callbacks must be same-origin paths.
- Password accounts reauthenticate to delete the account. Google-only accounts delete with a fresh session.
- Google linking stays explicit.
- Email changes verify the new address first, then notify the previous inbox.
- Reset links are bound to the address that requested them. An email change invalidates outstanding links sent to the old address.
- Adapters with a fixed schema need the optional `resetEmail` field on Better Auth’s verification model.

## Optional methods

- TOTP requires the current password to enable, disable, or replace backup codes. Enrollment stays inactive until a current code is verified. Email and SMS one-time codes stay off. `mongoDatabase` connects, then keeps a unique `twoFactor.userId` index. Account deletion removes the TOTP row.
- Unreadable authenticator secrets fail closed. Backup codes remain available when they can still be decrypted. If both secrets are unreadable, password reset is the recovery path and disables MFA only after that email check succeeds.
- A Google sign-in for an account with TOTP continues at the authenticator challenge. The temporary Google session is removed until that check succeeds.
- Passkeys require a signed-in session to register or delete, and user verification to sign in. Keep at least one sign-in method. Passkeys are bound to the application hostname. Account deletion removes leftover passkey rows.

## Logs and secrets

Keep credentials, cookies, verification links, reset links, TOTP secrets, and backup codes out of production logs, analytics, and source control. Keep mail credentials on the server.

## Reporting

Report issues privately to the repository owner. Leave out secrets and real account data. Review recovery, deployment settings, and tenant isolation before using the library for sensitive or multi-tenant apps.
