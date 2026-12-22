# ad-auth

Reusable Better Auth workspaces. Each consuming application owns its users, database, sessions, origin, secrets, deployment and business authorization.

| Workspace | Responsibility |
| --- | --- |
| `@ad-auth/core` | Configuration and email delivery types |
| `@ad-auth/server` | Better Auth configuration and MongoDB adapter |
| `@ad-auth/nextjs` | Route handlers and server-side session helpers |
| `@ad-auth/react` | Same-origin auth client and reusable forms |
| `apps/playground` | Next.js reference implementation |

## Run the playground

Use Node 24, npm, and MongoDB on port 27017. From the repository root run

```sh
npm ci
test -f apps/playground/.env.local || cp apps/playground/.env.example apps/playground/.env.local
openssl rand -base64 32
```

Set `BETTER_AUTH_SECRET` to the generated value if you haven't configured it yet. Keep the file at `apps/playground/.env.local`, use a dedicated database in `MONGODB_URI`, and match `BETTER_AUTH_URL` to the browser origin. Restart the dev server after editing the file.

Run `npm run dev` and open http://localhost:3000. Create an account, open its verification link from the dev terminal, and sign in. Open **Account settings** to edit your profile or request an email change, **Security settings** to change your password, and **Active sessions** to revoke other sessions. Use **Forgot password** on the sign-in page to test recovery. Set `AUTH_REQUIRE_VERIFIED_EMAIL=false` to allow sign-in before verification. See the [manual checklist](docs/INTEGRATION.md#manual-checks).

Development supports standalone MongoDB and logs auth links for local use. Use a replica set or Atlas for transactions with a production build. The playground production build omits the development mail flows. Applications configure their own production delivery.

Run `npm run check` for linting, type checking, integration tests, and the production build. The integration tests use an in-memory adapter and need no credentials.

## Consume the library

Pass `emailAndPassword: true` to `createAuth`. Opt into `email.verification` with `"optional"` or `"required"`, and set `email.passwordReset` or `email.changeEmail` to enable those flows. Provide an `email.deliver` function that sends the package's typed message through your provider with your application's sender and branding. On a production host use a durable mail queue or configure `email.waitUntil` to keep provider latency out of public responses. Use `deleteAccount: true` to enable password-confirmed account deletion.

Google remains optional. A consumer can read `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and pass both as `google: { clientId, clientSecret }`. Register that application's `/api/auth/callback/google` with Google. To disable passkeys, set `passkeys: false`.

See [integration](docs/INTEGRATION.md), [security](SECURITY.md), and the [roadmap](docs/ROADMAP.md). The workspace packages are currently private and unpublished.
