# Security review

Use isolated development credentials and test data. No independent security audit has been performed.

- Only use HTTPS outside localhost. Keep secrets out of source control and use a distinct random secret per deployment.
- The configured origin fixes the passkey relying party hostname. Passkeys require a signed-in account for enrollment and user verification for sign-in.
- Google creates the initial account. Implicit account linking is disabled. Keep access to Google while testing. There is no separate recovery flow yet.
- Sessions use a seven-day lifetime with daily refresh eligibility. Sign-out revokes the current database session. Review timeouts for each product.
- Before deployment, verify database indexes, OAuth callbacks, allowed users, trusted proxy IP handling and rate limits. Missing IP information can put all users in one rate-limit bucket.
- Treat redirect props as trusted app configuration. Enforce authorization inside every protected server operation.
- Stronger policies, recovery and tenant isolation require separate review before financial or multi-tenant use.

Report issues privately to the repository owner. Exclude secrets and real account data.
