"use client";
import { authClient } from "./client";
import { Action } from "./action";
import { PasskeySignIn } from "./passkey-sign-in";

export function Login({
  callbackURL,
  google = false,
  passkeys = false,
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
      {passkeys && <PasskeySignIn callbackURL={callbackURL} />}
    </>
  );
}
