"use client";
import { authClient } from "./client";
import { Action } from "./action";
import { PasskeySettings } from "./passkey-settings";
import { SignOut } from "./sign-out";
import { safeCallbackURL } from "./callback.ts";

export function SecuritySettings({
  signOutURL,
  providers,
  sessionCount,
  google = false,
  passkeys = false,
}: {
  signOutURL: string;
  providers: string[];
  sessionCount: number;
  google?: boolean;
  passkeys?: boolean;
}) {
  return (
    <>
      <h2>Linked accounts</h2>
      <p>{providers.join(", ") || "None"}</p>
      {google && !providers.includes("google") && (
        <Action
          label="Link Google"
          run={() =>
            authClient.linkSocial({
              provider: "google",
              callbackURL: window.location.pathname,
              errorCallbackURL: window.location.pathname,
            })
          }
        />
      )}
      {passkeys && <PasskeySettings />}
      <h2>Sessions ({sessionCount})</h2>
      <Action
        label="Sign out other sessions"
        run={() => authClient.revokeOtherSessions()}
        onSuccess={() => window.location.reload()}
      />
      <SignOut callbackURL={safeCallbackURL(signOutURL)} />
    </>
  );
}
