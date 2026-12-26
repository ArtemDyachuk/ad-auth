"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useSyncExternalStore } from "react";
import { useAdAuthI18n } from "../i18n/provider";
import "./manage-tokens.css";
import styles from "./ConfirmDialog.module.css";

function subscribeToClient() {
  return () => {};
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const i18n = useAdAuthI18n();
  const mounted = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const resolvedConfirm = confirmLabel ?? i18n.t("discard");
  const resolvedCancel = cancelLabel ?? i18n.t("keepEditing");

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  if (!mounted) return null;

  return createPortal(
    <div className={`adAuthManage ${styles.backdrop}`} role="presentation" onClick={onCancel}>
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="confirm-dialog-title" className={styles.title}>{title}</h2>
        <p className={styles.message}>{message}</p>
        <div className={styles.actions}>
          <button className={styles.keepBtn} type="button" onClick={onCancel}>
            {resolvedCancel}
          </button>
          <button className={styles.discardBtn} type="button" onClick={onConfirm}>
            {resolvedConfirm}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
