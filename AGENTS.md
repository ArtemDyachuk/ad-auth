# ad-auth project instructions

ad-auth is a reusable library. Each consumer owns its database, users, sessions, secrets, deployment and authorization. Respect existing changes and keep the playground a small reference app. See [the roadmap](docs/ROADMAP.md) before expanding scope.

- Keep configuration in `@ad-auth/core`, Better Auth setup in `@ad-auth/server`, framework integration in its adapter, and reusable browser UI in `@ad-auth/react`.
- Prefer Better Auth APIs and official plugins. Check the installed version when changing security-sensitive behavior. Keep optional methods independently configurable and leave business rules in consuming apps.
- Use Better Auth for hashing, tokens, session storage, cookie policy, and origin checks. Require server-side authentication and password reauthentication for destructive credential operations. Keep account recovery and verification responses generic.
- Keep credentials, cookies, verification links and reset links out of production logs and source control. A development mail transport must be runtime-gated. Consumers own delivery, proxy trust, and deployment logging.
- Keep changes small and readable. Add integration coverage for auth behavior changes and run `npm run check` before completing a change.
