# Roadmap

| Phase | Status | Scope |
| --- | --- | --- |
| 1. Classic authentication | Implemented | Email/password, verification and resend, password recovery/change, verified email changes, profiles, account deletion, and session management. Production deployments supply an email transport. |
| 2. Advanced authentication | Partial | Google, passkeys, and explicit Google linking already exist. Real-device review, TOTP, recovery codes, Apple, and expanded linking/unlinking remain open. |
| 3. Organizations and authorization | Planned | Organizations, membership, invitations, roles, permissions and tenant boundaries. Consumers own resource-level authorization. |
| 4. Native mobile | Planned | iOS and Android, secure token storage, local biometrics and offline considerations. |
| 5. Optional extensions | Planned | Provider-specific email adapters, alternative authentication engines and enterprise SSO when a consumer needs them. |

Before sharing versioned packages, define a publishing workflow and verify migrations on existing accounts. Review the consumer’s email delivery, database, proxy and logging configuration before deployment.
