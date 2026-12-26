"use client";

import { useState } from "react";
import { Smartphone } from "lucide-react";
import { authClient } from "../client";
import { useAdAuthI18n } from "../i18n/provider";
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
  const i18n = useAdAuthI18n();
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
        setError(authErrorMessage(result.error, i18n.t("couldNotStartAuthenticator"), i18n));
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
      setError(i18n.t("couldNotStartAuthenticator"));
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
        setError(authErrorMessage(result.error, i18n.t("codeDidNotMatchCurrent"), i18n));
        return;
      }
      setActive(true);
      setVerified(true);
    } catch {
      setError(i18n.t("couldNotVerifyCode"));
    } finally {
      setBusy(false);
    }
  }

  function finishSetup() {
    setEnrollment(null);
    setSetupOpen(false);
    setVerified(false);
    setBackupCodes(null);
    setNotice(i18n.t("authenticatorOn"));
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
        setError(authErrorMessage(result.error, i18n.t("couldNotTurnOffAuthenticator"), i18n));
        setManagePassword("");
        setConfirmOff(false);
        setReauthAction("disable");
        return;
      }
      setActive(false);
      setBackupCodes(null);
      setConfirmOff(false);
      setManagePassword("");
      setNotice(i18n.t("authenticatorOff"));
    } catch {
      setError(i18n.t("couldNotTurnOffAuthenticator"));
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
        setError(authErrorMessage(result.error, i18n.t("couldNotCreateBackupCodes"), i18n));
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
      setError(i18n.t("couldNotCreateBackupCodes"));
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
      if (!setupOpen && !backupCodes) setNotice(i18n.t("copied"));
      return true;
    } catch {
      setError(i18n.t("couldNotCopy"));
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
        ? i18n.t("authenticatorOnCodesNotSaved")
        : started
          ? i18n.t("setupCanceled")
          : "",
    );
  }

  return (
    <section>
      <SecuritySectionHeader
        icon={<Smartphone size={18} />}
        title={i18n.t("authenticatorApp")}
        description={active ? i18n.t("enabled") : setupOpen || enrollment ? i18n.t("settingUp") : i18n.t("notEnabled")}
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
            {i18n.t("backupCodes")}
          </button>
        ) : null}
        action={!hasPassword ? (
          <span className={styles.actionTooltip}>
            <button
              className={`${styles.secondary} ${styles.cardAction}`}
              data-variant="ghost"
              type="button"
              aria-disabled="true"
              aria-label={i18n.t("cannotSetUpAuthenticator")}
            >
              {i18n.t("setUp")}
            </button>
            <span className={styles.actionTooltipText} role="tooltip">{i18n.t("addPasswordFirst")}</span>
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
            {i18n.t("setUp")}
          </button>
        ) : active ? (
          <button
            className={`${styles.secondary} ${styles.cardAction}`}
            data-variant="ghost"
            type="button"
            disabled={busy}
            aria-label={i18n.t("turnOffAuthenticator")}
            onClick={() => {
              setReauthAction("disable");
              setConfirmOff(false);
              setManagePassword("");
              setError("");
              setNotice("");
            }}
          >
            {i18n.t("turnOff")}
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
            ? i18n.t("enterPasswordDisableAuthenticator")
            : i18n.t("enterPasswordReplaceBackupCodes")}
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
          title={i18n.t("turnOffAuthenticatorTitle")}
          message={i18n.t("turnOffAuthenticatorMessage")}
          confirmLabel={i18n.t("turnOff")}
          cancelLabel={i18n.t("keep")}
          onConfirm={() => void disable()}
          onCancel={() => {
            setConfirmOff(false);
            setManagePassword("");
          }}
        />
      ) : null}
      {confirmReplace ? (
        <ConfirmDialog
          title={i18n.t("replaceBackupCodesTitle")}
          message={i18n.t("replaceBackupCodesMessage")}
          confirmLabel={i18n.t("replace")}
          cancelLabel={i18n.t("keep")}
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
