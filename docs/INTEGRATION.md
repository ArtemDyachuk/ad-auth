# Integration and manual review

The packages export TypeScript source inside this workspace. Use the playground as the integration example. External distribution and migration of existing accounts are deferred.

1. Follow [auth.ts](../apps/playground/app/auth.ts) to create a lazy auth instance with a shared MongoDB connection pool. The URL is an origin without a trailing slash.
2. Mount the exported GET and POST handlers at `/api/auth/[...all]` in a Next.js Node runtime. See [Next configuration](../apps/playground/next.config.mjs).
3. Check `requireUser()` in pages and `getSession()` in APIs. Scope data to the authenticated user's internal ID. Use the React components or the exported client.
4. Pass fixed, same-origin paths to login and sign-out components.

## Manual checks

- [ ] Signed out, visit /account and confirm redirection. /api/me should return 401.
- [ ] Sign in with Google. Confirm the profile and provider. Record the ID from /api/me.
- [ ] Add a passkey, sign out, then sign in with it. Confirm the same ID.
- [ ] Sign in via another browser profile. Revoke other sessions and reload both profiles. Only the initiating session should remain.
- [ ] Cancel Google and passkey prompts. Verify that retrying works.
