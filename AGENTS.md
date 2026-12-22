# ad-auth project instructions

ad-auth is a reusable library. Each consumer owns its database, users, sessions, secrets, deployment and authorization. Respect existing changes and keep the playground a small reference app. See [the roadmap](docs/ROADMAP.md) before expanding scope.

- Keep configuration in `@ad-auth/core`, Better Auth and auth email templates in `@ad-auth/server`, framework integration in its adapter, and browser UI in `@ad-auth/react`. Keep `@ad-auth/email` server-side and independent of auth flows.
- Prefer Better Auth APIs and official plugins. Check the installed version when changing security-sensitive behavior. Keep optional methods independently configurable and leave business rules in consuming apps.
- Use Better Auth for hashing, tokens, session storage, cookie policy, and origin checks. Require server-side authentication and password reauthentication for destructive credential operations. Keep account recovery and verification responses generic.
- Keep credentials, cookies, verification links and reset links out of production logs and source control. Use Resend for playground mail in every environment and mock all delivery in automated tests. Consumers own sender configuration, proxy trust, and deployment logging.
- Keep changes small and readable. Add integration coverage for auth behavior changes and run `npm run check` before completing a change.
- Limit auth mail to verification, password recovery, password changes and email changes. Notify the old address only after the new address is verified. Keep profile changes, sessions and deletion silent.
