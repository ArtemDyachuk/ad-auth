# Optional administration

`@ad-auth/server` can expose a small, versioned authentication administration API. Consuming apps must enable it explicitly. Existing integrations stay unchanged until they mount the handler and configure a service credential.

This is not an identity-management product. It does not add roles, impersonation, password overrides, or account deletion.

## Enable in a consumer

```ts
import { createAdminAuthHandler, parseAdminTokens } from "@ad-auth/server";

const handleAdminAuth = createAdminAuthHandler({
  getAuth,
  getDb: () => mongoClient.db(),
  tokens: () => parseAdminTokens(process.env.ADMIN_API_TOKEN, process.env.ADMIN_API_TOKEN_PREVIOUS),
  enabled: () => process.env.ADMIN_API_ENABLED === "true",
  origin: () => appOrigin,
});
```

Mount the handler at `/api/admin/v1/auth/*`. The handler stays closed unless `enabled()` returns true. Keep `ADMIN_API_TOKEN` on the server. Do not put it in browser bundles, URLs, or logs.

`ADMIN_API_TOKEN_PREVIOUS` is optional and exists only for rotation. Tokens must be at least 32 characters.

## Endpoints

All endpoints require `Authorization: Bearer <token>` and HTTPS outside localhost.

- `GET /api/admin/v1/auth/overview`
- `GET /api/admin/v1/auth/users?q=&page=&pageSize=`
- `GET /api/admin/v1/auth/users/:id`
- `POST /api/admin/v1/auth/users/:id/revoke-sessions`
- `POST /api/admin/v1/auth/users/:id/password-reset`
- `POST /api/admin/v1/auth/users/:id/resend-verification`

Responses include registration data, verification status, linked sign-in methods, passkey count, TOTP status, last successful sign-in when recorded, and active session counts. They never include passwords, hashes, session tokens, MFA secrets, recovery codes, or OAuth tokens.

Linked methods and the most recently used sign-in method are separate fields. Last sign-in is recorded after a completed password, Google, Apple, passkey, or two-factor sign-in. Older accounts show `null` until the next successful sign-in.

Password reset and verification resend reuse the existing Better Auth mail flows, generic responses, and rate limits.

Administrative requests are limited to 60 per minute per service credential. Password-reset and verification resend are limited to 5 per minute per target user. The limiter stores hashed counters in the application MongoDB database with a TTL index, which is suitable for Vercel serverless deployments.

## Release

Publish `@ad-auth/core`, `@ad-auth/email`, `@ad-auth/server`, `@ad-auth/react`, and `@ad-auth/nextjs` together as `0.1.21` after `npm run check`. Do not publish from an unreviewed tree.
