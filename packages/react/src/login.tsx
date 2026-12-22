"use client";
import { authClient } from "./client";
import { Action } from "./action";

export function Login({ callbackURL }: { callbackURL: string }) {
  return (
    <>
      <Action
        label="Continue with Google"
        run={() =>
          authClient.signIn.social({ provider: "google", callbackURL })
        }
      />
      <Action
        label="Sign in with a passkey"
        run={() => authClient.signIn.passkey()}
        onSuccess={() => window.location.assign(callbackURL)}
      />
    </>
  );
}
