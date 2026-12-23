# Security review

Use isolated test accounts and credentials. This library has not had an independent security audit.

- Use HTTPS outside localhost and a distinct random secret for each deployment. Keep the fixed application origin and use same-origin browser callbacks.
- Better Auth owns passwords, cookies, origin checks, verification links, and sessions. Verification links expire after one hour. Password reset links expire after 30 minutes, are single-use, and revoke all sessions on success. The playground's password-change form revokes other sessions. Email providers never receive passwords or session credentials.
- Enable database transactions in production. Standalone MongoDB is supported for development. Verify database indexes and use a replica set or Atlas where atomic recovery operations are required.
- Require password reauthentication for account deletion. Set the email verification policy per application. Changing email or listing sessions requires a sign-in within 15 minutes. Verify the new address before activation and notify the previous inbox afterward. Enforce a unique user email index, including during concurrent registrations and address changes. Review application-side cleanup and authorization separately.
- When email changes and password recovery are both enabled, reset links are tied to the address that requested them. Completing an address change invalidates outstanding links sent to the previous address. After upgrading, request a fresh link if an older link fails. Adapters with a fixed schema need the optional `resetEmail` field on Better Auth’s verification model.
- Keep database-backed rate limits enabled. On Vercel, set `clientIp: "vercel"` so auth trusts only `x-vercel-forwarded-for`. On other hosts, configure `clientIp` for the headers and IPs of your actual trusted proxies, and prevent clients from reaching the origin directly or supplying those headers. Requests with no resolved client IP can share a rate-limit bucket.
- Exclude auth request bodies, cookies, and token-bearing URLs from production application, proxy and analytics logs. Disable Resend debug logging, keep credentials server-side and exclude auth links from analytics and link tracking. The playground disables Next.js request logging and strips raw session tokens from its browser session responses.
- Optional TOTP requires the current password to enable, disable, or replace backup codes. Enrollment is inactive until a current authenticator code is verified. Render QR codes locally from the `otpauth` URI. Keep TOTP secrets, backup codes, and setup URIs out of logs. `mongoDatabase` enforces a unique `twoFactor.userId` index and removes a later non-unique copy of that index.
- Review account recovery, deployment settings, and tenant isolation before using the library for sensitive or multi-tenant applications.

Report issues privately to the repository owner. Exclude secrets and real account data.
