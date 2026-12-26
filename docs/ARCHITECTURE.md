# Architecture

- `@ad-auth/core` validates server configuration and defines the TypeScript contract.
- `@ad-auth/server` configures Better Auth, the MongoDB helper, and auth email templates. Better Auth owns passwords, tokens, provider links, WebAuthn, TOTP, and sessions. Consumers import from the package root; the implementation lives in focused modules.
- `@ad-auth/email` sends HTML and plain-text mail through Resend. It does not import auth or framework code.
- `@ad-auth/nextjs` exposes route handlers and server session helpers.
- `@ad-auth/react` provides optional client components and a same-origin client. Browser redirects stay on same-origin paths. `SecurityManage`, `EmailManage`, and `DeleteAccountManage` are the shared account-management UI. Apps still own page chrome, tabs, session listing, password verification, password add, and account deletion routes.

The playground is the reference consumer, including the shared `SecurityManage` page at `/account/security`. Each product deploys its own backend and owns business permissions.

Optional authentication administration lives in `@ad-auth/server` under `features/admin`. Consumers mount it explicitly with a server-side service credential. See [administration](ADMIN.md).
