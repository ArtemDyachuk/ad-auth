# Passkeys

Optional WebAuthn passkeys. Enable them with `passkeys: true`. Omit the flag to leave them off. New accounts still start with email or Google. A signed-in user can add a passkey from security settings, then use it to sign in.

Registration and deletion require a recent session. Keep at least one sign-in method: a password, a linked provider, or another passkey. Passkey sign-in requires user verification and does not start a TOTP challenge. Account deletion removes leftover passkey rows.

Passkeys are bound to the application hostname. A localhost credential does not work in production, and a production credential does not work on localhost.
