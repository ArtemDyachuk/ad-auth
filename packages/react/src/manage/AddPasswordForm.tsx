"use client";

import { useState, type FormEvent } from "react";
import { HiddenUsername, PasswordField } from "./PasswordField";
import { authErrorMessage } from "./manage-errors";
import { PASSWORD_HINT, PASSWORD_MAX_LENGTH, PASSWORD_RULES, passwordIssue } from "./password-policy";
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password"));
    const confirm = String(fields.get("confirmPassword"));
    const issue = passwordIssue(password, email);
    if (issue) {
      setError(issue);
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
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
        setError(authErrorMessage({ message: data?.error, status: response.status }, "Could not add a password. Try again."));
        return;
      }
      form.reset();
      setNotice("Password added. You can sign in with email and password.");
      window.location.reload();
    } catch {
      setError("Could not add a password. Try again.");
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
        label="New password"
        autoComplete="new-password"
        minLength={8}
        maxLength={PASSWORD_MAX_LENGTH}
        passwordRules={PASSWORD_RULES}
        hint={PASSWORD_HINT}
        autoFocus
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
        {onCancel ? (
          <button className={styles.passwordCancel} type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        ) : null}
        <button className={styles.passwordSubmit} type="submit" disabled={busy}>
          {busy ? "Saving…" : "Add a password"}
        </button>
      </div>
    </form>
  );
}
