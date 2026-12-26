# ad-auth

Reusable Better Auth library. Each app owns its users, database, sessions, origin, secrets, deployment, and authorization.

| Workspace | Responsibility |
| --- | --- |
| `@ad-auth/core` | Auth configuration and message types |
| `@ad-auth/server` | Better Auth, MongoDB helper, and auth email templates |
| `@ad-auth/nextjs` | Next.js handlers and server session helpers |
| `@ad-auth/react` | Same-origin auth client and reusable forms |
| `@ad-auth/email` | HTML and plain-text delivery through Resend |
| `apps/playground` | Next.js reference app |

## Run the playground

Use Node 24, npm, and MongoDB on port 27017.

```sh
npm ci
test -f apps/playground/.env.local || cp apps/playground/.env.example apps/playground/.env.local
openssl rand -base64 32
```

Put the generated secret in `BETTER_AUTH_SECRET`. Fill the other values from [`.env.example`](apps/playground/.env.example). Then:

```sh
npm run dev
npm run check
```

Open http://localhost:3000. `npm run check` runs lint, types, integration tests, the playground build, and browser tests. Tests mock Resend. Browser tests need MongoDB on port 27017.

## Consume the library

```ts
import { createResendDelivery } from "@ad-auth/email";
import { createAuth, createAuthEmailDelivery, isEmailListed, mongoDatabase } from "@ad-auth/server";

const send = createResendDelivery({ apiKey: resendApiKey, from: emailFrom });

const auth = createAuth({
  appName: "US Civics",
  origin: appOrigin,
  secret: authSecret,
  emailAndPassword: true,
  totp: true,
  deleteAccount: true,
  clientIp: process.env.VERCEL ? "vercel" : undefined,
  allowSignUp: (email) => isEmailListed(email, process.env.ALLOWED_EMAILS),
  email: {
    deliver: createAuthEmailDelivery(send),
    verification: "required",
    passwordReset: true,
    changeEmail: true,
    notifications: true,
    waitUntil: scheduleBackgroundTask,
  },
}, mongoDatabase(mongoClient));
```

Give each app its own secret and origin. Optional methods stay off until enabled: email, Google, TOTP, and passkeys. Keep allowlists, account cleanup, and business authorization in the consuming app.

See [architecture](docs/ARCHITECTURE.md), [integration](docs/INTEGRATION.md), [administration](docs/ADMIN.md), [security](SECURITY.md), and the [roadmap](docs/ROADMAP.md). Packages are published on npm under `@ad-auth`.
