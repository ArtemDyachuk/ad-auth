"use client";
import { authClient } from "./client";
import { Action } from "./action";
import { PasskeySettings } from "./passkey-settings";
import { SignOut } from "./sign-out";

export function SecuritySettings({
  signOutURL,
  providers,
  sessionCount,
}: {
  signOutURL: string;
  providers: string[];
  sessionCount: number;
}) {
  return (
    <>
      <h2>Linked accounts</h2>
      <p>{providers.join(", ") || "None"}</p>
      {!providers.includes("google") && (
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
      <PasskeySettings />
      <h2>Sessions ({sessionCount})</h2>
      <Action
        label="Sign out other sessions"
        run={() => authClient.revokeOtherSessions()}
        onSuccess={() => window.location.reload()}
      />
      <SignOut callbackURL={signOutURL} />
    </>
  );
}
