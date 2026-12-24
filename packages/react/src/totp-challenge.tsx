"use client";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { authClient } from "./client";
import { authErrorMessage } from "./auth-errors";
import { HiddenUsername, TotpCodeField } from "./totp-fields";
import { readTwoFactorEmail, subscribeTwoFactorEmail } from "./totp.ts";
import { safeCallbackURL } from "./callback.ts";
import "./styles.css";

export function TotpChallengeForm({
  callbackURL,
  email,
}: {
  callbackURL: string;
  email?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [backup, setBackup] = useState(false);
  const [canReset, setCanReset] = useState(false);
  const storedEmail = useSyncExternalStore(subscribeTwoFactorEmail, readTwoFactorEmail, () => "");
  const username = email || storedEmail;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const code = String(fields.get("code")).replace(/\s+/g, "");
    const trustDevice = fields.get("trustDevice") === "on";
    setBusy(true);
    setError("");
    setCanReset(false);
    try {
      const result = backup
        ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice })
        : await authClient.twoFactor.verifyTotp({ code, trustDevice });
      if (result.error) {
        setCanReset(result.error.code === "TWO_FACTOR_UNREADABLE" && /reset it to continue/i.test(result.error.message ?? ""));
        setError(authErrorMessage(
          result.error,
          backup ? "That backup code did not match. Try again." : "That code did not match. Try again.",
        ));
        return;
      }
      window.location.replace(safeCallbackURL(callbackURL));
    } catch {
      setError("Could not verify that code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form method="post" onSubmit={submit}>
      <HiddenUsername email={username} />
      {backup ? (
        <label>
          Backup code
          <input
            name="code"
            type="text"
            autoComplete="off"
            autoFocus
            required
          />
        </label>
      ) : (
        <TotpCodeField autoFocus />
      )}
      <label>
        <input name="trustDevice" type="checkbox" />
        Trust this device for 30 days
      </label>
      <button type="submit" disabled={busy}>{busy ? "Working…" : "Continue"}</button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBackup(!backup);
          setError("");
        }}
      >
        {backup ? "Use an authenticator code" : "Use a backup code"}
      </button>
      {error ? <p className="adAuthAlert" role="alert">{error}</p> : null}
      {canReset ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError("");
            void fetch("/api/auth/two-factor/recover-unreadable", {
              method: "POST",
              credentials: "include",
            }).then(async (response) => {
              if (!response.ok) {
                setError("Could not reset the authenticator. Sign in again.");
                setCanReset(true);
                return;
              }
              window.location.replace(safeCallbackURL(callbackURL));
            }).catch(() => {
              setError("Could not reset the authenticator. Sign in again.");
              setCanReset(true);
            }).finally(() => setBusy(false));
          }}
        >
          Reset authenticator and continue
        </button>
      ) : null}
    </form>
  );
}
