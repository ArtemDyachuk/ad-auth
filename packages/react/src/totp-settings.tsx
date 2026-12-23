"use client";
import { useState, type FormEvent } from "react";
import { parseTotpUri } from "@ad-auth/core";
import { authClient } from "./client";
import { PasswordField } from "./auth-form";
import { HiddenUsername, TotpCodeField, TotpQrCode } from "./totp-fields";

type Enrollment = {
  uri: string;
  secret: string;
  issuer: string;
  account: string;
  backupCodes: string[];
};

export function TotpSettings({
  enabled,
  email,
}: {
  enabled: boolean;
  email: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [active, setActive] = useState(enabled);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);

  async function enable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("currentPassword"));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.enable({ password, method: "totp" });
      if (result.error || !result.data || !("totpURI" in result.data) || !result.data.totpURI) {
        setError(result.error?.message || "Could not start authenticator setup.");
        return;
      }
      const setup = parseTotpUri(result.data.totpURI);
      setEnrollment({
        ...setup,
        backupCodes: result.data.backupCodes ?? [],
      });
    } catch {
      setError("Could not start authenticator setup.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s+/g, "");
    setBusy(true);
    setError("");
    try {
      const result = await authClient.twoFactor.verifyTotp({ code });
      if (result.error) {
        setError(result.error.message || "That code did not match. Try the current code.");
        return;
      }
      setActive(true);
      setBackupCodes(enrollment?.backupCodes ?? []);
      setEnrollment(null);
      setSetupOpen(false);
      setNotice("Authenticator app is on. Store the backup codes somewhere safe.");
    } catch {
      setError("Could not verify that code.");
    } finally {
      setBusy(false);
    }
  }

  async function disable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("currentPassword"));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.disable({ password });
      if (result.error) {
        setError(result.error.message || "Could not turn off the authenticator app.");
        return;
      }
      setActive(false);
      setBackupCodes(null);
      setNotice("Authenticator app is off.");
    } catch {
      setError("Could not turn off the authenticator app.");
    } finally {
      setBusy(false);
    }
  }

  async function regenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("currentPassword"));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.generateBackupCodes({ password });
      if (result.error || !result.data?.backupCodes) {
        setError(result.error?.message || "Could not create new backup codes.");
        return;
      }
      setBackupCodes(result.data.backupCodes);
      setNotice("New backup codes are ready. Previous codes no longer work.");
    } catch {
      setError("Could not create new backup codes.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("Copied.");
    } catch {
      setError("Could not copy that value.");
    }
  }

  return (
    <section>
      <h2>Authenticator app</h2>
      <p>
        {active
          ? "Sign-in asks for a 6-digit code from your authenticator app or password manager."
          : "Add a 6-digit authenticator code as a second step after your password."}
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {notice ? <p role="status">{notice}</p> : null}

      {!active && !enrollment && !setupOpen ? (
        <p>
          <button type="button" onClick={() => { setSetupOpen(true); setError(""); setNotice(""); }}>
            Set up authenticator
          </button>
        </p>
      ) : null}

      {!active && !enrollment && setupOpen ? (
        <form method="post" autoComplete="off" onSubmit={enable}>
          <HiddenUsername email={email} />
          <PasswordField current />
          <button type="submit" disabled={busy}>{busy ? "Working…" : "Continue"}</button>
          <button type="button" disabled={busy} onClick={() => { setSetupOpen(false); setError(""); }}>
            Cancel
          </button>
        </form>
      ) : null}

      {enrollment ? (
        <>
          <p>Scan this QR code with 1Password or another authenticator app. You can also copy the setup key.</p>
          <TotpQrCode uri={enrollment.uri} />
          <p>
            Setup key: <code>{enrollment.secret}</code>{" "}
            <button type="button" onClick={() => void copy(enrollment.secret)}>Copy setup key</button>
          </p>
          <p>
            <button type="button" onClick={() => void copy(enrollment.uri)}>Copy setup URI</button>
          </p>
          <BackupCodeList codes={enrollment.backupCodes} onCopy={copy} />
          <form method="post" onSubmit={confirm}>
            <HiddenUsername email={email} />
            <TotpCodeField autoFocus />
            <button type="submit" disabled={busy}>{busy ? "Working…" : "Confirm code"}</button>
          </form>
        </>
      ) : null}

      {active ? (
        <>
          {backupCodes ? <BackupCodeList codes={backupCodes} onCopy={copy} /> : null}
          <form method="post" onSubmit={regenerate}>
            <HiddenUsername email={email} />
            <PasswordField current />
            <button type="submit" disabled={busy}>{busy ? "Working…" : "Create new backup codes"}</button>
          </form>
          <form method="post" onSubmit={disable}>
            <HiddenUsername email={email} />
            <PasswordField current />
            <button type="submit" disabled={busy}>{busy ? "Working…" : "Turn off authenticator"}</button>
          </form>
        </>
      ) : null}
    </section>
  );
}

function BackupCodeList({
  codes,
  onCopy,
}: {
  codes: string[];
  onCopy: (value: string) => Promise<void>;
}) {
  if (!codes.length) return null;
  return (
    <div>
      <p>Backup codes can each be used once if you lose the authenticator.</p>
      <ul>
        {codes.map((code) => <li key={code}><code>{code}</code></li>)}
      </ul>
      <button type="button" onClick={() => void onCopy(codes.join("\n"))}>Copy backup codes</button>
    </div>
  );
}
