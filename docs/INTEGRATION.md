# Integration and manual review

1. Follow [the playground configuration](../apps/playground/app/auth.ts) to create a lazy auth instance and reuse a MongoDB connection pool.
2. Mount the exported GET and POST handlers at `/api/auth/[...all]` in a Next.js Node runtime. Use `requireUser()` or `requireSession()` in protected pages and `getSession()` in APIs. Scope application data to the authenticated user's internal ID.
3. Configure the optional lifecycle features you need. The email delivery function receives a message kind, recipient, application name, and Better Auth's link. Supply your own templates, sender, provider, and background handling. Use fixed same-origin paths for callbacks.
4. If enabling deletion, keep application-data cleanup in the consuming app. The built-in deletion flow handles the Better Auth user and account/session records after password confirmation.

## Manual checks

Run `npm run dev` and use test accounts. Open links from lines marked `[Playground mail]` in the terminal.

- [ ] Sign up, try to sign in before verification, resend the link, follow it, and sign in. Try a wrong password and confirm the sign-in error.
- [ ] Reload the dashboard. Sign out, then open `/account` and confirm the redirect. `/api/me` should return HTTP 401.
- [ ] Sign in from multiple browser profiles. Revoke one other session, then sign out the rest from **Active sessions**. Reload the other profiles to confirm they were signed out.
- [ ] Update the profile and reload. Request a new email address. Follow the confirmation link at the current address and the verification link at the new address. Verify the email on the dashboard.
- [ ] Change the password in **Security settings**. Confirm the current session stays active, the old password fails, and the other sessions are revoked.
- [ ] Request a password reset, complete it from the terminal link, then try the same link again. Check that previous sessions require sign-in.
- [ ] Delete a test account from **Account settings**. Confirm a wrong password fails, then confirm deletion with the current password. Check that the deleted credentials can no longer sign in.
