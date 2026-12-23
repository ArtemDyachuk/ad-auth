# Integration and manual review

1. Follow [the playground configuration](../apps/playground/app/auth.ts) to create a lazy auth instance, reuse a MongoDB connection pool, and configure Resend with a server-side key, verified sender, application name, and origin.
2. Mount the exported GET and POST handlers at `/api/auth/[...all]` in a Next.js Node runtime. Use `requireUser()` or `requireSession()` in protected pages and `getSession()` in APIs. Scope application data to the authenticated user's internal ID.
3. Compose `createAuthEmailDelivery` with `createResendDelivery`. Configure optional branding on the auth template renderer. Use fixed same-origin paths in email callbacks. Keep credentials, destinations, and email contents out of public mail-sending APIs.
4. Browser session token redaction is enabled by default. In Next.js, use `revokeSessionById` from a Server Action to revoke a session without sending its token to browser code.
5. Keep application-data cleanup in the consuming app. Pass `beforeDeleteAccount` to remove consumer records after password confirmation and before the Better Auth user is deleted.
6. To close signup, pass `allowSignUp` from the consuming app. Keep the address list in that app. Omit the callback to leave signup open.
7. On Vercel, pass `clientIp: "vercel"`. The library also selects that setting when `VERCEL` is set and `clientIp` is omitted. Other hosts must name the proxy header they overwrite, or list the trusted proxy addresses that append to `X-Forwarded-For`.
8. Pass `totp: true` to offer authenticator-app sign-in. After a password sign-in, send `twoFactorRedirect` responses to a public challenge page. Render the QR code in the browser and keep a single `autocomplete="one-time-code"` field. `mongoDatabase` creates a unique `twoFactor.userId` index and removes a later non-unique copy of that index.
9. Pass `google: { clientId, clientSecret }` to offer Google sign-in. Keep account linking explicit. A new allowed Google user gets a Google-only account. Password accounts link Google from a signed-in security page. Google-only deletion uses a fresh session; password accounts still reauthenticate with the current password. Register `/api/auth/callback/google`. If an existing Google client already uses another callback path, pass `google.callbackPath` and forward that path to `/api/auth/callback/google`. When TOTP is enabled, a Google sign-in for an account with an authenticator continues at `/two-factor`, or at `twoFactorPath` when that same-origin path is set.
10. Pass `passkeys: true` to offer WebAuthn passkeys. Omit the flag or pass `passkeys: false` to leave them off. New accounts still start with email or Google. After sign-in, add a passkey from security settings. Registration and deletion require a recent session. Keep at least one sign-in method. Passkey sign-in requires user verification and does not start a TOTP challenge.

## Use ad-auth in another app

Each consumer keeps its own users, database, secrets, origin, allowlist, and authorization. Copy the playground wiring, then change only the app-owned values.

- Enable only the methods that app needs. Password, Google, TOTP, and passkeys are independent except that TOTP currently requires email and password.
- Keep business rules in the app: `allowSignUp`, `beforeDeleteAccount`, protected routes, and data keyed by the Better Auth user ID.
- Use `@ad-auth/react` only when the default forms fit. Otherwise call the same-origin `authClient` from the app UI.
- `createAuth` accepts any Better Auth database adapter. `mongoDatabase` is the supported helper and the one covered by the MongoDB index and transaction notes. A Firestore or other store needs its own adapter and migration plan.
- Point `BETTER_AUTH_URL` at the exact browser origin. Preview deployments need their own origin or a later trusted-origin design.
- Plan identity migration separately. Existing Firebase, Google numeric, or other user IDs will not match new Better Auth IDs, so application records keyed by the old ID need a mapping before cutover.
- Use Node 24 and Next.js 16.2 or later. The packages ship TypeScript source, so the consumer must transpile `@ad-auth/*`.

## Manual checks

Set `RESEND_API_KEY` and `EMAIL_FROM` in `apps/playground/.env.local`. Restart `npm run dev` and use inboxes you control.

- [ ] Start registration with just your email. Open the link, confirm the page shows the verified address, set your password, then confirm the app returns you to sign-in with a success message. Try reusing the link and signing in with an incorrect password.
- [ ] Reload the dashboard. Sign out, then open `/account` and confirm the redirect. `/api/me` should return HTTP 401.
- [ ] Sign in from several browser profiles. Revoke one other session, then sign out the rest from **Active sessions**. Reload those profiles to confirm they were signed out.
- [ ] Update your profile. Request a new email address from **Account settings**. Confirm the old address stays active until you verify the new one. Check the completion notice in the previous inbox and the updated address on the dashboard.
- [ ] Change the password in **Security settings**. Check the notice in your inbox, verify the current session stays active, and verify other sessions have been revoked.
- [ ] Request a password reset and complete it from the email link. Attempt to use that link again and confirm previous sessions require sign-in.
- [ ] Delete a test account from **Account settings**. Confirm a wrong password fails, then delete with the current password. Confirm the deleted credentials fail, then register the same email again. Expect no deletion email.
- [ ] In **Security settings**, enable the authenticator with the current password. Scan the QR code or copy the setup key into 1Password, confirm a current code, and save the backup codes. Sign out, sign in, and confirm 1Password can fill the authenticator code. Try a backup code on a later sign-in. Turn the authenticator off with the current password.
- [ ] Continue with Google using an allowed address. Confirm a new Google-only account lands signed in. Sign out, sign in with a password account, and confirm Google does not attach until **Link Google**.
- [ ] Sign in, open **Security settings**, and add a passkey with Touch ID, Face ID, or 1Password. Sign out and confirm **Sign in with a passkey** works. Confirm a new user still cannot create an account with only a passkey.

## Install a pinned build

Install the published packages from npm and commit the consuming app’s lockfile.

```sh
npm install --save-exact @ad-auth/server@0.1.10 @ad-auth/nextjs@0.1.10 @ad-auth/react@0.1.10 @ad-auth/email@0.1.10
```

The packages ship TypeScript source. Set `moduleResolution: "bundler"`, `allowImportingTsExtensions: true`, and `noEmit: true` in TypeScript, then copy the `transpilePackages` list from the [playground Next.js config](../apps/playground/next.config.mjs). The Next.js adapter accepts Next.js 16.2 or later within major version 16. Use a supported patch release for deployment.

To generate and verify the tarballs locally, run `node scripts/check-package-release.mjs` from the ad-auth root. It installs them into an isolated Next.js app and builds the app. The tarballs are placed in `dist/release`.

Set `email.registrationPath` to your own same-origin password setup page to enable email-first registration. Then mount the Better Auth handlers and use the shared registration forms or the equivalent flows in your UI. Use a MongoDB replica set for production transactions, verify the unique email index, and use controlled inboxes to check actual Resend delivery before cutover.
