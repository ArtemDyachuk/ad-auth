"use client";

import { useEffect, useState, type AnimationEvent } from "react";
import { KeyRound } from "lucide-react";
import { useAdAuthI18n } from "../i18n/provider";
import { AddPasswordForm } from "./AddPasswordForm";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { SecuritySectionHeader } from "./SecuritySectionHeader";
import styles from "./AuthForm.module.css";

export function PasswordAccountSettings({
  hasPassword,
  email,
  passwordUrl = "/api/account/password",
}: {
  hasPassword: boolean;
  email: string;
  passwordUrl?: string;
}) {
  const i18n = useAdAuthI18n();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!closing) return;
    const id = window.setTimeout(() => {
      setClosing(false);
      setOpen(false);
    }, 500);
    return () => window.clearTimeout(id);
  }, [closing]);

  function openForm() {
    setClosing(false);
    setOpen(true);
  }

  function closeForm() {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOpen(false);
      return;
    }
    setClosing(true);
  }

  function finishClose(event: AnimationEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !closing) return;
    setClosing(false);
    setOpen(false);
  }

  return (
    <section>
      <SecuritySectionHeader
        icon={<KeyRound size={18} />}
        title={i18n.t("password")}
        description={hasPassword ? i18n.t("passwordConfigured") : i18n.t("passwordNotConfigured")}
        action={(
          <button
            className={`${styles.secondary} ${styles.cardAction}${open ? ` ${styles.cardActionActive}` : ""}`}
            data-variant="ghost"
            type="button"
            aria-expanded={open}
            onClick={open ? closeForm : openForm}
          >
            {hasPassword ? i18n.t("change") : i18n.t("add")}
          </button>
        )}
      />
      {open ? (
        <div
          className={`${styles.sectionSlide} ${closing ? styles.sectionSlideClosing : ""}`}
          onAnimationEnd={finishClose}
        >
          <div className={styles.passwordPanel}>
            {hasPassword ? (
              <ChangePasswordForm email={email} onCancel={closeForm} />
            ) : (
              <AddPasswordForm email={email} onCancel={closeForm} passwordUrl={passwordUrl} />
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
