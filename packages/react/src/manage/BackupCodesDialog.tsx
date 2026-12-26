"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import { useAdAuthI18n } from "../i18n/provider";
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
  const i18n = useAdAuthI18n();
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
        <h2 id="backup-codes-title" className={styles.title}>{i18n.t("saveBackupCodes")}</h2>
        <p className={styles.warning}>
          {i18n.t("saveBackupCodesWarning")}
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
            {i18n.t("copyBackupCodes")}
          </button>
          <div className={styles.actions}>
            <button className={styles.cancel} type="button" onClick={() => setLeaveOpen(true)}>
              {i18n.t("cancel")}
            </button>
            <button className={styles.primary} type="button" onClick={onSave}>
              {i18n.t("iSavedCodes")}
            </button>
          </div>
        </div>
      </div>
      {leaveOpen ? (
        <ConfirmDialog
          title={i18n.t("leaveWithoutSaving")}
          message={i18n.t("codesNotShownAgain")}
          confirmLabel={i18n.t("leave")}
          cancelLabel={i18n.t("keepSaving")}
          onConfirm={onSave}
          onCancel={() => setLeaveOpen(false)}
        />
      ) : null}
    </div>,
    document.body,
  );
}
