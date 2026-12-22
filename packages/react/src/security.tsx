"use client";
import { useState } from "react";
import { authClient } from "./client";
import { Action } from "./action";

export function SecuritySettings({
  signOutURL,
  providers,
  sessionCount,
}: {
  signOutURL: string;
  providers: string[];
  sessionCount: number;
}) {
  const keys = authClient.useListPasskeys();
  const [message, setMessage] = useState("");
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
            })
          }
        />
      )}
      <h2>Passkeys</h2>
      {keys.isPending ? (
        <p>Loading…</p>
      ) : keys.error ? (
        <p role="alert">Couldn’t load passkeys.</p>
      ) : keys.data?.length ? (
        <ul>
          {keys.data.map((key) => (
            <li key={key.id}>
              {key.name || "Passkey"} ·{" "}
              {new Date(key.createdAt).toLocaleDateString()}
            </li>
          ))}
        </ul>
      ) : (
        <p>No passkeys registered.</p>
      )}
      <Action
        label="Add a passkey"
        run={() => authClient.passkey.addPasskey()}
        onSuccess={() => {
          void keys.refetch();
          setMessage("Passkey added.");
        }}
      />
      <h2>Sessions ({sessionCount})</h2>
      <Action
        label="Sign out other sessions"
        run={() => authClient.revokeOtherSessions()}
        onSuccess={() => window.location.reload()}
      />
      <Action
        label="Sign out"
        run={() => authClient.signOut()}
        onSuccess={() => window.location.replace(signOutURL)}
      />
      <p role="status">{message}</p>
    </>
  );
}
