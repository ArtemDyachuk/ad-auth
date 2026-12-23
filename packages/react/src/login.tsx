"use client";
import { authClient } from "./client";
import { Action } from "./action";

export function Login({
  callbackURL,
  google = true,
  passkeys = true,
}: {
  callbackURL: string;
  google?: boolean;
  passkeys?: boolean;
}) {
  return (
    <>
      {google && (
        <Action
          label="Continue with Google"
          run={() =>
            authClient.signIn.social({
              provider: "google",
              callbackURL,
              errorCallbackURL: callbackURL,
            })
          }
        />
      )}
      {passkeys && (
        <Action
          label="Sign in with a passkey"
          run={() => authClient.signIn.passkey()}
          onSuccess={() => window.location.assign(callbackURL)}
        />
      )}
    </>
  );
}
