# Integration

Each consuming app owns its users, database, origin, secret, allowlist, and authorization. Copy the [playground wiring](../apps/playground/app/auth.ts), then change the app-owned values.

## Install

```sh
npm install --save-exact @ad-auth/server@0.1.23 @ad-auth/nextjs@0.1.23 @ad-auth/react@0.1.23 @ad-auth/email@0.1.23
```

Use Node 24 and Next.js 16.2 or later. The packages ship TypeScript source, so transpile `@ad-auth/*` and copy the playground [`transpilePackages`](../apps/playground/next.config.mjs) list. Set `moduleResolution` to `"bundler"`, with `allowImportingTsExtensions` and `noEmit`.

## Server setup

1. Create a lazy `createAuth` instance and reuse one MongoDB client. Use `mongoDatabase` unless the app has its own Better Auth adapter.
2. Mount the Next.js handlers at `/api/auth/[...all]`.
3. Protect pages with `requireUser()` or `requireSession()`, and APIs with `getSession()`. Key app data by the Better Auth user ID.
4. Give each app its own `BETTER_AUTH_SECRET` and set `BETTER_AUTH_URL` to the exact browser origin.
5. On Vercel, pass `clientIp: "vercel"`. Other hosts must name the trusted proxy header or addresses.

Optional methods stay off until the app enables them:

- Email: `createAuthEmailDelivery` with `createResendDelivery`, plus `RESEND_API_KEY` and `EMAIL_FROM`
- Google: `google: { clientId, clientSecret }` from `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
- TOTP: `totp: true` (requires email and password)
- Passkeys: `passkeys: true`

Keep business rules in the app: `allowSignUp`, `beforeDeleteAccount`, protected routes, and resource authorization. `@ad-auth/react` is optional. `SignInForm` is the default sign-in card.

For the shared account-management UI, render `SecurityManage` on the security page and `EmailManage` plus `DeleteAccountManage` on the account page. Keep tabs and app-specific profile fields in the consumer. `SecurityManage` needs session rows plus `onRevokeSession` and `onRevokeOtherSessions` callbacks, because Better Auth revoke needs a server-side session token. TOTP manage reauth posts to `/api/account/verify-password` by default. Adding a first password posts to `/api/account/password`. Deletion posts to `/api/account/delete`. Override those URLs when the app uses different routes. The manage styles read app tokens such as `--foreground`, `--muted`, `--card-border`, and `--danger`, and fall back when a token is missing.

`SecurityManage` uses English by default:

```tsx
<SecurityManage
  email={user.email}
  twoFactorEnabled={twoFactorEnabled}
  hasPassword={hasPassword}
  googleLinked={googleLinked}
  googleAccountId={googleAccountId}
  passkeyCount={passkeyCount}
  currentSessionId={session.id}
  sessions={sessions}
  onRevokeSession={revokeSession}
  onRevokeOtherSessions={revokeOtherSessions}
/>
```

Pass a serializable `locale` and a full or partial `messages` dictionary when the app has its own interface language. Missing keys fall back to `adAuthEnMessages`. Dates use `Intl` for the supplied locale. The same types can later cover other AD Auth screens.

```tsx
import { SecurityManage, adAuthEnMessages, createAdAuthI18n, googleCallbackError } from "@ad-auth/react";

const i18n = createAdAuthI18n({
  locale: "ru",
  messages: {
    signInMethods: "Способы входа",
    password: "Пароль",
    change: "Изменить",
  },
});

<SecurityManage
  locale="ru"
  messages={{
    ...adAuthEnMessages,
    signInMethods: "Способы входа",
    password: "Пароль",
    change: "Изменить",
  }}
  banner={googleCallbackError(error, i18n)}
  {/* existing security props */}
/>
```

The shared forms use plain CSS and `--ad-auth-*` tokens. Override those tokens in the app stylesheet to change colors, card width, title size, radius, or glass blur. Import `@ad-auth/react/styles.css` only when a page needs the tokens without rendering a shared form.

```css
:root {
  --ad-auth-accent: #2563eb;
  --ad-auth-accent-strong: #1d4ed8;
  --ad-auth-accent-fg: #ffffff;
  --ad-auth-card-width: 36rem;
  --ad-auth-title-size: 1.6rem;
  --ad-auth-card-filter: blur(22px) saturate(1.35);
}
```

Dark mode follows `prefers-color-scheme`, or `html.dark` / `html[data-theme="dark"]`.

Passwords must be 8 to 64 characters, include a letter and a number, and must not match the account email. Those rules apply to sign-up, change, reset, and adding a first password. A Google-only account can add a password later. Changing a password revokes other sessions. When TOTP is enabled, a password or Google sign-in for an account with an authenticator continues at `/two-factor`. Pass same-origin paths such as `/account` for browser callbacks.

## Google callback

The default callback is `/api/auth/callback/google`. To keep an existing callback such as `/api/auth/google/callback`, pass `google.callbackPath: "/google/callback"` and forward that path to the default handler. See the [playground callback route](../apps/playground/app/api/auth/google/callback/route.ts).

Google linking stays explicit. A new allowed Google user gets a Google-only account. Password accounts link Google from security settings.

## Browser checks

`npm run test:e2e` automates the playground checklist with a local mailbox, MongoDB, and a virtual authenticator. Integration tests cover a mocked Google callback, including the TOTP challenge. A live Google client is still needed to check real account linking.

## Manual checks

Set mail in `apps/playground/.env.local`, restart `npm run dev`, and use inboxes you control.

- [ ] Register with email, open the verification link, set a password, and sign in. Reusing the link should fail.
- [ ] Sign out, open `/account`, and confirm the redirect. `/api/me` should return 401.
- [ ] Open `/account/security`, sign out one other session, then sign out the rest.
- [ ] Change email and confirm the old address stays active until the new one is verified.
- [ ] Change the password and confirm other sessions are revoked.
- [ ] Reset the password from email, then confirm the old link fails.
- [ ] Delete a test account with the current password. Expect no deletion email.
- [ ] Enable TOTP, sign in with a code and a backup code, then turn TOTP off.
- [ ] Sign in with Google. Confirm linking stays explicit on a password account.
- [ ] Add a passkey, sign out, and sign in with the passkey.

## Before production

Use a MongoDB replica set or Atlas, verify the unique email index, and check real Resend delivery. Plan identity migration separately: old Firebase or Google numeric IDs will not match Better Auth user IDs.

To verify a local package build, run `npm run check:packages`. Tarballs go to `dist/release`.
