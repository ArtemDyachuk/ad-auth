"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import { ConfirmDialog } from "./ConfirmDialog";
import "./manage-tokens.css";
import styles from "./TotpSetupDialog.module.css";

function subscribeToClient() {
  return () => {};
}

export function BackupCodesDialog({
  codes,
  onCopy,
  onSave,
}: {
  codes: string[];
  onCopy: (value: string) => Promise<boolean>;
  onSave: () => void;
}) {
  const mounted = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const [copied, setCopied] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const copyTimer = useRef(0);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !leaveOpen) setLeaveOpen(true);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [leaveOpen]);

  async function copy() {
    if (!(await onCopy(codes.join("\n")))) return;
    setCopied(true);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
  }

  if (!mounted) return null;

  return createPortal(
    <div className={`adAuthManage ${styles.backdrop}`} role="presentation">
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-codes-title"
      >
        <h2 id="backup-codes-title" className={styles.title}>Save backup codes</h2>
        <p className={styles.warning}>
          Save these codes. You need them to regain access if you lose the authenticator.
        </p>
        <div className={styles.body}>
          <ul className={`${styles.codes} ${copied ? styles.codesCopied : ""}`}>
            {codes.map((code) => <li key={code}><code>{code}</code></li>)}
          </ul>
          <button
            className={`${styles.copyBtn} ${copied ? styles.copyBtnCopied : ""}`}
            type="button"
            onClick={() => void copy()}
          >
            {copied ? <Check size={16} aria-hidden /> : null}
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
      </div>
      {leaveOpen ? (
        <ConfirmDialog
          title="Leave without saving?"
          message="These codes will not be shown again."
          confirmLabel="Leave"
          cancelLabel="Keep saving"
          onConfirm={onSave}
          onCancel={() => setLeaveOpen(false)}
        />
      ) : null}
    </div>,
    document.body,
  );
}
