"use client";
import { useState } from "react";
import { authClient } from "./client";
import { GoogleMark } from "./google-mark";
import { safeCallbackURL } from "./callback.ts";

export function GoogleSignIn({
  callbackURL,
  errorCallbackURL,
  disabled = false,
  onError,
}: {
  callbackURL: string;
  errorCallbackURL: string;
  disabled?: boolean;
  onError?: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    onError?.("");
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: safeCallbackURL(callbackURL),
        errorCallbackURL: safeCallbackURL(errorCallbackURL),
        newUserCallbackURL: safeCallbackURL(callbackURL),
      });
      if (result.error) {
        onError?.("Could not start Google sign-in. Try again.");
        setBusy(false);
      }
    } catch {
      onError?.("Could not start Google sign-in. Try again.");
      setBusy(false);
    }
  }

  return (
    <button
      className="adAuthMethod"
      data-variant="method"
      data-active={busy ? "true" : undefined}
      type="button"
      disabled={disabled || busy}
      onClick={() => void start()}
    >
      <GoogleMark />
      <span>{busy ? "Continuing…" : "Google"}</span>
    </button>
  );
}
