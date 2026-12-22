# Architecture

- `@ad-auth/core` validates server configuration and defines its TypeScript contract.
- `@ad-auth/server` configures Better Auth and the MongoDB adapter. Better Auth owns user IDs, provider links, WebAuthn and session storage.
- `@ad-auth/nextjs` exposes route handlers and server-side session helpers. Only summaries of linked providers and sessions reach the account UI.
- `@ad-auth/react` provides optional client components and a same-origin client. Keep server configuration out of client imports.

The playground is the reference consumer. Each product deploys its own backend. Apps share code through version updates. Business permissions and data isolation belong in each product.
