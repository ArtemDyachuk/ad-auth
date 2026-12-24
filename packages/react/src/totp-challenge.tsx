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
  const storedEmail = useSyncExternalStore(subscribeTwoFactorEmail, readTwoFactorEmail, () => "");
  const username = email || storedEmail;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const code = String(fields.get("code")).replace(/\s+/g, "");
    const trustDevice = fields.get("trustDevice") === "on";
    setBusy(true);
    setError("");
    try {
      const result = backup
        ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice })
        : await authClient.twoFactor.verifyTotp({ code, trustDevice });
      if (result.error) {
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
    <form className="adAuthForm" data-auth-form="" method="post" onSubmit={submit}>
      <HiddenUsername email={username} />
      {error ? <p className="adAuthAlert" role="alert">{error}</p> : null}
      {backup ? (
        <div className="adAuthField">
          <label className="adAuthLabel" htmlFor="backup-code">Backup code</label>
          <input
            id="backup-code"
            className="adAuthInput"
            name="code"
            type="text"
            autoComplete="off"
            autoFocus
            required
          />
        </div>
      ) : (
        <TotpCodeField autoFocus label="Verification code" />
      )}
      <label className="adAuthCheck">
        <input name="trustDevice" type="checkbox" />
        Trust this device for 30 days
      </label>
      <button className="adAuthSubmit" data-variant="primary" type="submit" disabled={busy}>
        {busy ? <span className="adAuthSpinner" aria-hidden="true" /> : null}
        {busy ? "Verifying…" : "Verify"}
      </button>
      <div className="adAuthLinks">
        <button
          className="adAuthTextButton"
          data-variant="text"
          type="button"
          disabled={busy}
          onClick={() => {
            setBackup(!backup);
            setError("");
          }}
        >
          {backup ? "Use an authenticator code" : "Lost your authenticator? Use a backup code"}
        </button>
      </div>
    </form>
  );
}
