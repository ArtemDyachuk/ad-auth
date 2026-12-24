"use client";
import { useState } from "react";
import { authClient } from "./client";
import { safeCallbackURL } from "./callback.ts";

function cancelled(error: object | null | undefined) {
  const code = error && "code" in error && typeof error.code === "string" ? error.code : "";
  return code === "AUTH_CANCELLED" || code === "REGISTRATION_CANCELLED";
}

export function PasskeySignIn({ callbackURL }: { callbackURL: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.passkey();
      if (result.error) {
        setError(cancelled(result.error)
          ? "Passkey sign-in was cancelled."
          : "Could not sign in with a passkey. Try again.");
        return;
      }
      window.location.assign(safeCallbackURL(callbackURL));
    } catch {
      setError("Could not sign in with a passkey. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button disabled={busy} type="button" onClick={() => void start()}>
        {busy ? "Waiting…" : "Sign in with a passkey"}
      </button>
      {error ? <p role="alert">{error}</p> : null}
    </>
  );
}
