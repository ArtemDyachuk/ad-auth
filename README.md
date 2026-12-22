# ad-auth

Private npm workspaces for Google sign-in, passkeys and database sessions. Each application runs its own copy with its own origin, credentials and database.

## Local review

Use Node 24 and npm. From the repository root run

```sh
npm ci
npm run check
cp apps/playground/.env.example apps/playground/.env.local
npm run dev
```

Open http://localhost:3000. The home page shows setup instructions until the environment is configured. Tests use an in-memory adapter and need no credentials.

For live sign-in, edit `apps/playground/.env.local` and restart the server.

- Set a dedicated database name in the MongoDB URI. Use Atlas or a replica set for transactions.
- Generate a private secret with `openssl rand -base64 32`.
- Create Google web OAuth credentials. Register `http://localhost:3000/api/auth/callback/google` as the exact redirect URI.
- Keep the same hostname when testing passkeys.

## Review order

1. Read [architecture](docs/ARCHITECTURE.md) and [security](SECURITY.md).
2. Review [server defaults](packages/server/src/index.ts) and [integration tests](tests/integration/auth.test.ts).
3. Follow [integration and manual checks](docs/INTEGRATION.md). See the [roadmap](docs/ROADMAP.md) for deferred features.

This is a review build. No packages have been published.
