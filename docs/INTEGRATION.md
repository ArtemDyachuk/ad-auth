# Integration and manual review

1. Follow [the playground configuration](../apps/playground/app/auth.ts) to create a lazy auth instance, reuse a MongoDB connection pool, and configure Resend with a server-side key, verified sender, application name, and origin.
2. Mount the exported GET and POST handlers at `/api/auth/[...all]` in a Next.js Node runtime. Use `requireUser()` or `requireSession()` in protected pages and `getSession()` in APIs. Scope application data to the authenticated user's internal ID.
3. Compose `createAuthEmailDelivery` with `createResendDelivery`. Configure optional branding on the auth template renderer. Use fixed same-origin paths in email callbacks. Keep credentials, destinations, and email contents out of public mail-sending APIs.
4. Browser session token redaction is enabled by default. In Next.js, use `revokeSessionById` from a Server Action to revoke a session without sending its token to browser code.
5. Keep application-data cleanup in the consuming app. The built-in deletion flow handles the Better Auth user and account/session records after password confirmation.

## Manual checks

Set `RESEND_API_KEY` and `EMAIL_FROM` in `apps/playground/.env.local`. Restart `npm run dev` and use inboxes you control.

- [ ] Sign up and check the verification email. Try signing in before verification, resend the link, follow it, and sign in. Try an incorrect password.
- [ ] Reload the dashboard. Sign out, then open `/account` and confirm the redirect. `/api/me` should return HTTP 401.
- [ ] Sign in from several browser profiles. Revoke one other session, then sign out the rest from **Active sessions**. Reload those profiles to confirm they were signed out.
- [ ] Update your profile. Request a new email address from **Account settings**. Confirm the old address stays active until you verify the new one. Check the completion notice in the previous inbox and the updated address on the dashboard.
- [ ] Change the password in **Security settings**. Check the notice in your inbox, verify the current session stays active, and verify other sessions have been revoked.
- [ ] Request a password reset and complete it from the email link. Attempt to use that link again and confirm previous sessions require sign-in.
- [ ] Delete a test account from **Account settings**. Confirm a wrong password fails, then delete with the current password. Confirm the deleted credentials fail, then register the same email again. Expect no deletion email.
