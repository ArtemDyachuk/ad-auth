"use client";
import { authClient } from "./client";
import { Action } from "./action";
import { PasskeySignIn } from "./passkey-sign-in";
import { safeCallbackURL } from "./callback.ts";

export function Login({
  callbackURL,
  google = false,
  passkeys = false,
}: {
  callbackURL: string;
  google?: boolean;
  passkeys?: boolean;
}) {
  const nextURL = safeCallbackURL(callbackURL);
  return (
    <>
      {google && (
        <Action
          label="Continue with Google"
          run={() =>
            authClient.signIn.social({
              provider: "google",
              callbackURL: nextURL,
              errorCallbackURL: nextURL,
            })
          }
        />
      )}
      {passkeys && <PasskeySignIn callbackURL={nextURL} />}
    </>
  );
}
