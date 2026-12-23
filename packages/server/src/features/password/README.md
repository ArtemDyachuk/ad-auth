# Password authentication

Enable credentials with `emailAndPassword: true`. New passwords must be 8 to 64 characters, include a letter and a number, and must not match the account email. Better Auth handles password changes. Enable recovery with `email.passwordReset` and provide `email.deliver`. Reset links expire after 30 minutes and a successful reset revokes all active sessions. A Google-only account can add a password later with the server-side `setPassword` API.
