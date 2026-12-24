# Roadmap

| Phase | Status | Scope |
| --- | --- | --- |
| 1. Classic authentication | Implemented | Email/password, verification, recovery, email change, profiles, deletion, sessions, and Resend mail |
| 2. Advanced authentication | Partial | Google, explicit linking, TOTP, backup codes, and passkeys exist. Real-device review, Apple, and broader linking remain open |
| 3. Organizations and authorization | Planned | Organizations, membership, invitations, roles, and tenant boundaries |
| 4. Native mobile | Planned | iOS and Android, secure token storage, and local biometrics |
| 5. Optional extensions | Planned | Other mail providers, other auth engines, and enterprise SSO when a consumer needs them |
| 6. Audit log | Planned | Record security events without tokens, credentials, or unnecessary personal data |
| 7. Browser e2e | Implemented | Playground checklist with a local mailbox, MongoDB fixtures, and a virtual authenticator |

## Before a consumer deploy

Tests mock Resend. Check real delivery, the unique email index, MongoDB transactions, trusted proxy headers, HTTPS, and log redaction. App-data cleanup on deletion belongs to the consumer. See [security](../SECURITY.md).
