"use client";

import { useAdAuthI18n } from "../i18n/provider";
import styles from "./AuthForm.module.css";

export function TotpCodeField({
  id = "totp-code",
  name = "code",
  label,
  autoFocus = false,
}: {
  id?: string;
  name?: string;
  label?: string;
  autoFocus?: boolean;
}) {
  const i18n = useAdAuthI18n();
  const fieldLabel = label ?? i18n.t("enterAuthenticatorCode");
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{fieldLabel}</label>
      <input
        id={id}
        className={`${styles.input} ${styles.totpInput}`}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCorrect="off"
        spellCheck={false}
        pattern="[0-9]{6}"
        minLength={6}
        maxLength={6}
        autoFocus={autoFocus}
        required
        onChange={(event) => {
          event.currentTarget.value = event.currentTarget.value.replace(/\D/g, "").slice(0, 6);
        }}
      />
    </div>
  );
}
