# Security review

Use isolated test accounts and credentials. This library has not had an independent security audit.

- Use HTTPS outside localhost and a distinct random secret for each deployment. Keep the fixed application origin and use same-origin browser callbacks.
- Better Auth owns passwords, cookies, origin checks, verification links, and sessions. Verification links expire after one hour. Password reset links expire after 30 minutes, are single-use, and revoke all sessions on success. The playground's password-change form revokes other sessions.
- Enable database transactions in production. Standalone MongoDB is supported for development. Verify database indexes and use a replica set or Atlas where atomic recovery operations are required.
- Require password reauthentication for account deletion. Set the email verification policy per application. A verified email change confirms at the current inbox before verifying the new address. Review application-side cleanup and authorization separately.
- Keep database-backed rate limits enabled. Configure `clientIp` for the headers and IPs of your actual trusted proxies, and prevent clients from reaching the origin directly or supplying those headers. Requests with no resolved client IP can share a rate-limit bucket.
- Exclude auth request bodies, cookies, and token-bearing URLs from production application, proxy and analytics logs. Treat email-provider credentials and links as sensitive. The playground's development mail transport is disabled in production.
- Review account recovery, deployment settings, and tenant isolation before using the library for sensitive or multi-tenant applications.

Report issues privately to the repository owner. Exclude secrets and real account data.
