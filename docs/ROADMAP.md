# Roadmap

| Phase | Status | Scope |
| --- | --- | --- |
| 1. Classic authentication | Implemented | Email/password, verification and resend, password recovery/change, verified email changes, profiles, account deletion, and session management. Shared Resend delivery and branded templates cover verification, recovery, password changes and address changes. |
| 2. Advanced authentication | Partial | Google, explicit Google linking, optional TOTP, and recovery codes exist. Passkeys, real-device review, Apple, and expanded linking/unlinking remain open. |
| 3. Organizations and authorization | Planned | Organizations, membership, invitations, roles, permissions and tenant boundaries. Consumers own resource-level authorization. |
| 4. Native mobile | Planned | iOS and Android, secure token storage, local biometrics and offline considerations. |
| 5. Optional extensions | Planned | Additional email providers such as Amazon SES, alternative authentication engines, and enterprise SSO when a consumer needs them. |

## v0.1 deployment checks

Tests mock Resend. Verify delivery and sender configuration with controlled inboxes. Background delivery is best-effort and has no durable retries. Confirm a unique email index, MongoDB transaction support, trusted proxy headers, HTTPS and log redaction. Application data cleanup on deletion belongs to the consumer.

The package verification script builds a clean Next.js consumer from versioned tarballs. Review the consumer’s email delivery, database, proxy and logging configuration before deployment. Plan account migration separately if a future consumer needs to retain existing identities.
