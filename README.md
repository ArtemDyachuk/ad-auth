# ad-auth

Reusable Better Auth workspaces. Each application owns its users, database, sessions, origin, credentials, deployment and business authorization.

| Workspace | Responsibility |
| --- | --- |
| `@ad-auth/core` | Auth configuration and message types |
| `@ad-auth/server` | Better Auth configuration, MongoDB adapter, and authentication email templates |
| `@ad-auth/nextjs` | Next.js handlers and server-side session helpers |
| `@ad-auth/react` | Same-origin auth client and reusable forms |
| `@ad-auth/email` | Generic HTML and plain-text delivery through the official Resend SDK |
| `apps/playground` | Next.js reference implementation |

## Run the playground

Use Node 24, npm, and MongoDB on port 27017. From the repository root run

```sh
npm ci
test -f apps/playground/.env.local || cp apps/playground/.env.example apps/playground/.env.local
openssl rand -base64 32
```

Set `BETTER_AUTH_SECRET` to the generated value if you haven't configured it yet. Set `MONGODB_URI` to a dedicated database and match `BETTER_AUTH_URL` to the browser origin. Next.js reads `apps/playground/.env.local` at startup.

To exercise email flows, set `RESEND_API_KEY` to your sending key, and `EMAIL_FROM` to a sender on your verified domain, such as `"My App <auth@example.org>"`. Remove any legacy `AUTH_EMAIL_ENABLED=false` override. The same setup applies locally and in production. Sign-in requires a verified address when mail is enabled unless you set `AUTH_REQUIRE_VERIFIED_EMAIL=false`. Playground registration requires mail. Without mail enabled, sign-in, password changes, profile changes, deletion and session controls still work.

Run `npm run dev` and open http://localhost:3000. Use an inbox you control to verify the account and test recovery. A link sent by the local server opens the local playground on the machine running it. Follow the [manual checklist](docs/INTEGRATION.md#manual-checks) for settings and session flows. Standalone MongoDB works in development. Use a replica set or Atlas for the production build.

Run `npm run check` for lint, type checking, integration tests, and the production build. Automated tests use an in-memory database and mock Resend.

## Consume the library

Configure auth and compose the template renderer with your transport on the server.

```ts
import { createResendDelivery } from "@ad-auth/email";
import { createAuth, createAuthEmailDelivery, isEmailListed, mongoDatabase } from "@ad-auth/server";

const send = createResendDelivery({ apiKey: resendApiKey, from: emailFrom });

const auth = createAuth({
  appName: "US Civics",
  origin: appOrigin,
  secret: authSecret,
  emailAndPassword: true,
  passkeys: false,
  totp: true,
  deleteAccount: true,
  clientIp: process.env.VERCEL ? "vercel" : undefined,
  allowSignUp: (email) => isEmailListed(email, process.env.ALLOWED_EMAILS),
  email: {
    deliver: createAuthEmailDelivery(send, { accentColor: "#24558A" }),
    verification: "required",
    passwordReset: true,
    changeEmail: true,
    notifications: true,
    waitUntil: scheduleBackgroundTask,
  },
}, mongoDatabase(mongoClient));
```

Omit `allowSignUp` to let any address create an account. When it is set, the consuming app supplies the rule and ad-auth applies it only when an account is created or an email is changed. Existing users can still sign in. Email-first registration keeps a generic success response and does not send mail to a rejected address. An empty `ALLOWED_EMAILS` list rejects every new account.

Omit `email` to disable email-dependent features. The `notifications` flag enables password-change notices after changes and resets. Email changes require a recent sign-in and verification at the new address. Completion sends a security notice to the previous address. Use your host’s background task function for `waitUntil`, such as Next.js `after`. Auth responses stay generic if delivery fails. Monitor Resend for delivery and bounces. The generic `EmailDelivery` function can be replaced without changing the auth templates.

Google remains optional. Read `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the consuming application and pass both as `google: { clientId, clientSecret }`. Register that application's `/api/auth/callback/google` with Google. A first Google sign-in creates an account when `allowSignUp` accepts the address. Linking Google to an existing account stays explicit: the user signs in, then links Google from security settings. Google-only accounts can add a password later.

Passkeys remain optional. Pass `passkeys: true` to offer them. Omit the flag to leave them off. New accounts still start with email or Google. After sign-in, the user can add a passkey and later sign in with it. Passkey sign-in requires user verification and does not start a TOTP challenge.

ad-auth is available on npm under the `@ad-auth` scope. See the [pinned install and integration guide](docs/INTEGRATION.md), [security](SECURITY.md), and the [roadmap](docs/ROADMAP.md).
