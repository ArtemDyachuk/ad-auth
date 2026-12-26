"use client";

import { useState, type FormEvent } from "react";
import { useAdAuthI18n } from "../i18n/provider";
import { HiddenUsername, PasswordField } from "./PasswordField";
import { authErrorMessage, localizedPasswordIssue } from "./manage-errors";
import { PASSWORD_MAX_LENGTH, PASSWORD_RULES, passwordIssue } from "./password-policy";
import styles from "./AuthForm.module.css";

export function AddPasswordForm({
  email,
  onCancel,
  passwordUrl = "/api/account/password",
}: {
  email: string;
  onCancel?: () => void;
  passwordUrl?: string;
}) {
  const i18n = useAdAuthI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password"));
    const confirm = String(fields.get("confirmPassword"));
    const issue = localizedPasswordIssue(passwordIssue(password, email), i18n);
    if (issue) {
      setError(issue);
      return;
    }
    if (password !== confirm) {
      setError(i18n.t("passwordsDoNotMatch"));
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(passwordUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setError(authErrorMessage({ message: data?.error, status: response.status }, i18n.t("couldNotAddPassword"), i18n));
        return;
      }
      form.reset();
      setNotice(i18n.t("passwordAdded"));
      window.location.reload();
    } catch {
      setError(i18n.t("couldNotAddPassword"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="add-password-form" className={styles.passwordForm} data-auth-form="" method="post" onSubmit={submit}>
      <HiddenUsername email={email} />
      <PasswordField
        id="new-password"
        name="password"
        label={i18n.t("newPassword")}
        autoComplete="new-password"
        minLength={8}
        maxLength={PASSWORD_MAX_LENGTH}
        passwordRules={PASSWORD_RULES}
        hint={i18n.t("passwordHint")}
        autoFocus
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
        {onCancel ? (
          <button className={styles.passwordCancel} type="button" disabled={busy} onClick={onCancel}>
            {i18n.t("cancel")}
          </button>
        ) : null}
        <button className={styles.passwordSubmit} type="submit" disabled={busy}>
          {busy ? i18n.t("saving") : i18n.t("addPassword")}
        </button>
      </div>
    </form>
  );
}
