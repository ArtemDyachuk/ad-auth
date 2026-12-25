"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, Copy } from "lucide-react";
import { TotpQrCode } from "../totp-fields";
import { ConfirmDialog } from "./ConfirmDialog";
import { HiddenUsername, PasswordField } from "./PasswordField";
import { TotpCodeField } from "./TotpCodeField";
import "./manage-tokens.css";
import styles from "./TotpSetupDialog.module.css";
import formStyles from "./AuthForm.module.css";

type Enrollment = {
  uri: string;
  secret: string;
  backupCodes: string[];
};

function subscribeToClient() {
  return () => {};
}

function formatSetupKey(secret: string) {
  return secret.replace(/\s+/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim();
}

export function TotpSetupDialog({
  email,
  enrollment,
  verified,
  busy,
  error,
  onEnable,
  onConfirm,
  onCopy,
  onCancel,
  onSave,
}: {
  email: string;
  enrollment: Enrollment | null;
  verified: boolean;
  busy: boolean;
  error: string;
  onEnable: (password: string) => Promise<void>;
  onConfirm: (code: string) => Promise<void>;
  onCopy: (value: string) => Promise<boolean>;
  onCancel: () => void;
  onSave: () => void;
}) {
  const mounted = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const [copied, setCopied] = useState({ verified, done: false });
  const [leaveOpen, setLeaveOpen] = useState(false);
  const copiedDone = copied.verified === verified && copied.done;
  const copyTimer = useRef(0);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || busy || leaveOpen) return;
      if (verified) setLeaveOpen(true);
      else onCancel();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, leaveOpen, onCancel, verified]);

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("currentPassword"));
    await onEnable(password);
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s+/g, "");
    await onConfirm(code);
  }

  async function copy(value: string) {
    if (!(await onCopy(value))) return;
    setCopied({ verified, done: true });
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => {
      setCopied({ verified, done: false });
    }, 1600);
  }

  if (!mounted) return null;

  const title = verified ? "Save backup codes" : "Set up authenticator";

  return createPortal(
    <div className={`adAuthManage ${styles.backdrop}`} role="presentation">
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="totp-setup-title"
      >
        {enrollment ? (
          <p className={styles.step}>{verified ? "Step 2 of 2" : "Step 1 of 2"}</p>
        ) : null}
        <h2 id="totp-setup-title" className={styles.title}>{title}</h2>
        {!enrollment ? (
          <p className={styles.message}>Enter your password to start.</p>
        ) : verified ? (
          <p className={styles.warning}>
            Save these codes. You need them to regain access if you lose the authenticator.
          </p>
        ) : null}
        {error ? <p className={`${formStyles.alert} ${styles.alert}`} role="alert">{error}</p> : null}

        {!enrollment ? (
          <form className={styles.body} data-auth-form="" method="post" autoComplete="off" onSubmit={(event) => void submitPassword(event)}>
            <HiddenUsername email={email} />
            <PasswordField
              id="totp-setup-password"
              name="currentPassword"
              label="Current password"
              autoComplete="current-password"
              autoFocus
            />
            <div className={styles.actions}>
              <button className={styles.cancel} type="button" disabled={busy} onClick={onCancel}>
                Cancel
              </button>
              <button className={styles.primary} type="submit" disabled={busy}>
                {busy ? "Working…" : "Continue"}
              </button>
            </div>
          </form>
        ) : null}

        {enrollment && !verified ? (
          <form className={styles.body} data-auth-form="" method="post" onSubmit={(event) => void submitCode(event)}>
            <HiddenUsername email={email} />
            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Scan QR code</h3>
              <div className={styles.qr}><TotpQrCode uri={enrollment.uri} /></div>
            </section>
            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>{"Can't scan? Copy code"}</h3>
              <div className={styles.keyRow}>
                <p className={styles.secret}>{formatSetupKey(enrollment.secret)}</p>
                <button
                  className={`${styles.iconBtn} ${copiedDone ? styles.iconBtnCopied : ""}`}
                  type="button"
                  aria-label={copiedDone ? "Setup key copied" : "Copy setup key"}
                  onClick={() => void copy(enrollment.secret)}
                >
                  {copiedDone ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                </button>
              </div>
            </section>
            <TotpCodeField label="Enter authenticator code" />
            <div className={styles.actions}>
              <button className={styles.cancel} type="button" disabled={busy} onClick={onCancel}>
                Cancel
              </button>
              <button className={styles.primary} type="submit" disabled={busy}>
                {busy ? "Working…" : "Confirm and continue"}
              </button>
            </div>
          </form>
        ) : null}

        {enrollment && verified ? (
          <div className={styles.body}>
            <ul className={`${styles.codes} ${copiedDone ? styles.codesCopied : ""}`}>
              {enrollment.backupCodes.map((code) => <li key={code}><code>{code}</code></li>)}
            </ul>
            <button
              className={`${styles.copyBtn} ${copiedDone ? styles.copyBtnCopied : ""}`}
              type="button"
              onClick={() => void copy(enrollment.backupCodes.join("\n"))}
            >
              {copiedDone ? <Check size={16} aria-hidden /> : null}
              Copy backup codes
            </button>
            <div className={styles.actions}>
              <button className={styles.cancel} type="button" onClick={() => setLeaveOpen(true)}>
                Cancel
              </button>
              <button className={styles.primary} type="button" onClick={onSave}>
                I saved these codes
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {leaveOpen ? (
        <ConfirmDialog
          title="Leave without saving?"
          message={verified
            ? "These codes will not be shown again."
            : "You will need to start from scratch."}
          confirmLabel="Leave"
          cancelLabel="Keep saving"
          onConfirm={onCancel}
          onCancel={() => setLeaveOpen(false)}
        />
      ) : null}
    </div>,
    document.body,
  );
}
