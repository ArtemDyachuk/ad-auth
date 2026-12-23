# Architecture

- `@ad-auth/core` validates server configuration and defines its TypeScript contract.
- `@ad-auth/server` configures Better Auth, the MongoDB adapter helper, and authentication email templates. `createAuth` accepts any Better Auth database adapter. Better Auth owns passwords, tokens, provider links, WebAuthn, TOTP and sessions.
- `@ad-auth/email` delivers HTML and plain-text messages through Resend. It has no dependency on authentication or framework code.
- `@ad-auth/nextjs` exposes route handlers and server-side session helpers. The playground lists session summaries and revokes by ID through a Server Action.
- `@ad-auth/react` provides optional client components and a same-origin client. Keep server configuration out of client imports.

The playground is the reference consumer. Each product deploys its own backend. Apps share code through version updates. Business permissions and data isolation belong in each product.
