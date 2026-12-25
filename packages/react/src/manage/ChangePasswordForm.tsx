"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "../client";
import { HiddenUsername, PasswordField } from "./PasswordField";
import { authErrorMessage } from "./manage-errors";
import { PASSWORD_HINT, PASSWORD_MAX_LENGTH, PASSWORD_RULES, passwordIssue } from "./password-policy";
import styles from "./AuthForm.module.css";

export function ChangePasswordForm({
  email,
  onCancel,
}: {
  email: string;
  onCancel: () => void;
}) {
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
    const issue = passwordIssue(newPassword, email);
    if (issue) {
      setError(issue);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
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
        setError(authErrorMessage(result.error, "Could not change your password. Try again."));
        return;
      }
      form.reset();
      setNotice("Password changed. Your other sessions have been signed out.");
    } catch {
      setError("Could not change your password. Try again.");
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
        label="Current password"
        autoComplete="current-password"
        autoFocus
      />
      <PasswordField
        id="new-password"
        name="newPassword"
        label="New password"
        autoComplete="new-password"
        minLength={8}
        maxLength={PASSWORD_MAX_LENGTH}
        passwordRules={PASSWORD_RULES}
        hint={PASSWORD_HINT}
      />
      <PasswordField
        id="confirm-password"
        name="confirmPassword"
        label="Confirm password"
        autoComplete="new-password"
        minLength={8}
        maxLength={PASSWORD_MAX_LENGTH}
        passwordRules={PASSWORD_RULES}
      />
      {error ? <p className={styles.alert} role="alert">{error}</p> : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      <div className={styles.passwordActions}>
        <button className={styles.passwordCancel} type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button className={styles.passwordSubmit} type="submit" disabled={busy}>
          {busy ? "Saving…" : "Change password"}
        </button>
      </div>
    </form>
  );
}
