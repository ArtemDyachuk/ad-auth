"use client";

import { useState } from "react";
import { Smartphone } from "lucide-react";
import { authClient } from "../client";
import { parseTotpUri } from "../totp.ts";
import { ConfirmDialog } from "./ConfirmDialog";
import { BackupCodesDialog } from "./BackupCodesDialog";
import { ReauthDialog } from "./ReauthDialog";
import { SecuritySectionHeader } from "./SecuritySectionHeader";
import { TotpSetupDialog } from "./TotpSetupDialog";
import { authErrorMessage } from "./manage-errors";
import styles from "./AuthForm.module.css";

type Enrollment = {
  uri: string;
  secret: string;
  backupCodes: string[];
};

type ManageAction = "replace" | "disable";

export function TotpSettings({
  enabled,
  email,
  hasPassword,
  verifyPasswordUrl = "/api/account/verify-password",
  returnTo = "/account/security",
}: {
  enabled: boolean;
  email: string;
  hasPassword: boolean;
  verifyPasswordUrl?: string;
  returnTo?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [active, setActive] = useState(enabled);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [reauthAction, setReauthAction] = useState<ManageAction | null>(null);
  const [managePassword, setManagePassword] = useState("");

  async function enable(password: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.enable({ password, method: "totp" });
      if (result.error || !result.data || !("totpURI" in result.data) || !result.data.totpURI) {
        setError(authErrorMessage(result.error, "Could not start authenticator setup."));
        return;
      }
      const setup = parseTotpUri(result.data.totpURI);
      setEnrollment({
        uri: setup.uri,
        secret: setup.secret,
        backupCodes: result.data.backupCodes ?? [],
      });
      setBackupCodes(null);
    } catch {
      setError("Could not start authenticator setup.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(code: string) {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.twoFactor.verifyTotp({ code });
      if (result.error) {
        setError(authErrorMessage(result.error, "That code did not match. Try the current code."));
        return;
      }
      setActive(true);
      setVerified(true);
    } catch {
      setError("Could not verify that code.");
    } finally {
      setBusy(false);
    }
  }

  function finishSetup() {
    setEnrollment(null);
    setSetupOpen(false);
    setVerified(false);
    setBackupCodes(null);
    setNotice("Authenticator app is on.");
  }

  async function disable() {
    if (!managePassword) {
      setConfirmOff(false);
      setReauthAction("disable");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.disable({ password: managePassword });
      if (result.error) {
        setError(authErrorMessage(result.error, "Could not turn off the authenticator app."));
        setManagePassword("");
        setConfirmOff(false);
        setReauthAction("disable");
        return;
      }
      setActive(false);
      setBackupCodes(null);
      setConfirmOff(false);
      setManagePassword("");
      setNotice("Authenticator app is off.");
    } catch {
      setError("Could not turn off the authenticator app.");
      setManagePassword("");
      setConfirmOff(false);
      setReauthAction("disable");
    } finally {
      setBusy(false);
    }
  }

  async function regenerate() {
    if (!managePassword) {
      setConfirmReplace(false);
      setReauthAction("replace");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.generateBackupCodes({ password: managePassword });
      if (result.error || !result.data?.backupCodes) {
        setError(authErrorMessage(result.error, "Could not create new backup codes."));
        setManagePassword("");
        setConfirmReplace(false);
        setReauthAction("replace");
        return;
      }
      setBackupCodes(result.data.backupCodes);
      setConfirmReplace(false);
      setManagePassword("");
      setNotice("");
    } catch {
      setError("Could not create new backup codes.");
      setManagePassword("");
      setConfirmReplace(false);
      setReauthAction("replace");
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      if (!setupOpen && !backupCodes) setNotice("Copied.");
      return true;
    } catch {
      setError("Could not copy that value.");
      return false;
    }
  }

  function closeSetup() {
    const leftUnsaved = verified;
    const started = Boolean(enrollment) && !verified;
    setEnrollment(null);
    setSetupOpen(false);
    setVerified(false);
    setError("");
    setNotice(
      leftUnsaved
        ? "Authenticator app is on. Backup codes were not saved."
        : started
          ? "Setup canceled. Start again with your password if you still want an authenticator."
          : "",
    );
  }

  return (
    <section>
      <SecuritySectionHeader
        icon={<Smartphone size={18} />}
        title="Authenticator app"
        description={active ? "Enabled" : setupOpen || enrollment ? "Setting up" : "Not enabled"}
        beforeAction={active ? (
          <button
            className={`${styles.secondary} ${styles.cardAction}`}
            data-variant="ghost"
            type="button"
            disabled={busy}
            onClick={() => {
              setReauthAction("replace");
              setConfirmReplace(false);
              setManagePassword("");
              setError("");
              setNotice("");
            }}
          >
            Backup codes
          </button>
        ) : null}
        action={!hasPassword ? (
          <span className={styles.actionTooltip}>
            <button
              className={`${styles.secondary} ${styles.cardAction}`}
              data-variant="ghost"
              type="button"
              aria-disabled="true"
              aria-label="Cannot set up authenticator"
            >
              Set up
            </button>
            <span className={styles.actionTooltipText} role="tooltip">Add a password first.</span>
          </span>
        ) : !active && !setupOpen ? (
          <button
            className={`${styles.secondary} ${styles.cardAction}`}
            data-variant="ghost"
            type="button"
            onClick={() => {
              setSetupOpen(true);
              setVerified(false);
              setError("");
              setNotice("");
            }}
          >
            Set up
          </button>
        ) : active ? (
          <button
            className={`${styles.secondary} ${styles.cardAction}`}
            data-variant="ghost"
            type="button"
            disabled={busy}
            aria-label="Turn off authenticator"
            onClick={() => {
              setReauthAction("disable");
              setConfirmOff(false);
              setManagePassword("");
              setError("");
              setNotice("");
            }}
          >
            Turn off
          </button>
        ) : null}
      />
      {error && !setupOpen ? <p className={styles.alert} role="alert">{error}</p> : null}
      {notice && !setupOpen ? <p className={styles.notice} role="status">{notice}</p> : null}

      {setupOpen ? (
        <TotpSetupDialog
          email={email}
          enrollment={enrollment}
          verified={verified}
          busy={busy}
          error={error}
          onEnable={enable}
          onConfirm={confirm}
          onCopy={copy}
          onCancel={closeSetup}
          onSave={finishSetup}
        />
      ) : null}

      {active ? (
        <>
          {backupCodes ? (
            <BackupCodesDialog
              codes={backupCodes}
              onCopy={copy}
              onSave={() => {
                setBackupCodes(null);
                setNotice("");
              }}
            />
          ) : null}
        </>
      ) : null}
      {reauthAction ? (
        <ReauthDialog
          email={email}
          hasPassword={hasPassword}
          googleLinked={false}
          hasPasskey={false}
          message={reauthAction === "disable"
            ? "Enter your password to turn off the authenticator."
            : "Enter your password to replace backup codes."}
          collectPassword
          verifyPasswordUrl={verifyPasswordUrl}
          returnTo={returnTo}
          onConfirmed={(password) => {
            if (!password) {
              setReauthAction(reauthAction);
              return;
            }
            setManagePassword(password);
            setReauthAction(null);
            if (reauthAction === "disable") setConfirmOff(true);
            else setConfirmReplace(true);
          }}
          onGoogleStart={() => undefined}
          onGoogleFail={() => undefined}
          onCancel={() => {
            setReauthAction(null);
            setManagePassword("");
          }}
        />
      ) : null}
      {confirmOff ? (
        <ConfirmDialog
          title="Turn off authenticator?"
          message="Sign-in will no longer ask for a code."
          confirmLabel="Turn off"
          cancelLabel="Keep"
          onConfirm={() => void disable()}
          onCancel={() => {
            setConfirmOff(false);
            setManagePassword("");
          }}
        />
      ) : null}
      {confirmReplace ? (
        <ConfirmDialog
          title="Replace backup codes?"
          message="Current codes will stop working."
          confirmLabel="Replace"
          cancelLabel="Keep"
          onConfirm={() => void regenerate()}
          onCancel={() => {
            setConfirmReplace(false);
            setManagePassword("");
          }}
        />
      ) : null}
    </section>
  );
}
