"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "../client";
import { useAdAuthI18n } from "../i18n/provider";
import { HiddenUsername, PasswordField } from "./PasswordField";
import { authErrorMessage, localizedPasswordIssue } from "./manage-errors";
import { PASSWORD_MAX_LENGTH, PASSWORD_RULES, passwordIssue } from "./password-policy";
import styles from "./AuthForm.module.css";

export function ChangePasswordForm({
  email,
  onCancel,
}: {
  email: string;
  onCancel: () => void;
}) {
  const i18n = useAdAuthI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const currentPassword = String(fields.get("currentPassword"));
    const newPassword = String(fields.get("newPassword"));
    const confirmPassword = String(fields.get("confirmPassword"));
    const issue = localizedPasswordIssue(passwordIssue(newPassword, email), i18n);
    if (issue) {
      setError(issue);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(i18n.t("passwordsDoNotMatch"));
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (result.error) {
        setError(authErrorMessage(result.error, i18n.t("couldNotChangePassword"), i18n));
        return;
      }
      form.reset();
      setNotice(i18n.t("passwordChanged"));
    } catch {
      setError(i18n.t("couldNotChangePassword"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="change-password-form" className={styles.passwordForm} data-auth-form="" method="post" autoComplete="off" onSubmit={submit}>
      <HiddenUsername email={email} />
      <PasswordField
        id="current-password"
        name="currentPassword"
        label={i18n.t("currentPassword")}
        autoComplete="current-password"
        autoFocus
      />
      <PasswordField
        id="new-password"
        name="newPassword"
        label={i18n.t("newPassword")}
        autoComplete="new-password"
        minLength={8}
        maxLength={PASSWORD_MAX_LENGTH}
        passwordRules={PASSWORD_RULES}
        hint={i18n.t("passwordHint")}
      />
      <PasswordField
        id="confirm-password"
        name="confirmPassword"
        label={i18n.t("confirmPassword")}
        autoComplete="new-password"
        minLength={8}
        maxLength={PASSWORD_MAX_LENGTH}
        passwordRules={PASSWORD_RULES}
      />
      {error ? <p className={styles.alert} role="alert">{error}</p> : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      <div className={styles.passwordActions}>
        <button className={styles.passwordCancel} type="button" disabled={busy} onClick={onCancel}>
          {i18n.t("cancel")}
        </button>
        <button className={styles.passwordSubmit} type="submit" disabled={busy}>
          {busy ? i18n.t("saving") : i18n.t("changePassword")}
        </button>
      </div>
    </form>
  );
}
