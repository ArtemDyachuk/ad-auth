"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { ReauthDialog } from "./ReauthDialog";
import "./manage-tokens.css";
import styles from "./AccountManage.module.css";

const REAUTH_KEY = "ad-auth.delete-reauth";

function readPending() {
  try {
    return sessionStorage.getItem(REAUTH_KEY) === "1";
  } catch {
    return false;
  }
}

function writePending(pending: boolean) {
  try {
    if (pending) sessionStorage.setItem(REAUTH_KEY, "1");
    else sessionStorage.removeItem(REAUTH_KEY);
  } catch {
    // Ignore storage failures; the user can start the action again.
  }
}

function subscribeToClient() {
  return () => {};
}

function pendingDeleteSnapshot() {
  return readPending();
}

function pendingDeleteServerSnapshot() {
  return false;
}

export function DeleteAccountManage({
  email,
  hasPassword = true,
  googleLinked = false,
  hasPasskey = false,
  deleteUrl = "/api/account/delete",
  returnTo = "/account",
  afterDeletePath = "/login",
  warning = "This cannot be undone. Your sign-in and account data will be removed.",
}: {
  email: string;
  hasPassword?: boolean;
  googleLinked?: boolean;
  hasPasskey?: boolean;
  deleteUrl?: string;
  returnTo?: string;
  afterDeletePath?: string;
  warning?: string;
}) {
  const resumeDelete = useSyncExternalStore(subscribeToClient, pendingDeleteSnapshot, pendingDeleteServerSnapshot);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reauth, setReauth] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const formOpen = open || resumeDelete;

  async function deleteAccount(confirm: string, currentPassword: string) {
    if (confirm !== "DELETE") {
      setError("Type DELETE to confirm.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const response = await fetch(deleteUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: hasPassword ? currentPassword : undefined, confirm }),
      });
      const data = await response.json().catch(() => null) as { error?: string; code?: string } | null;
      if (!response.ok) {
        if (!hasPassword && data?.code === "SESSION_NOT_FRESH") {
          setReauth(true);
          return;
        }
        setError(data?.error || "Could not delete the account. Try again.");
        return;
      }
      writePending(false);
      window.location.replace(afterDeletePath);
    } catch {
      setError("Could not delete the account. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const confirm = String(fields.get("confirm")).trim();
    const currentPassword = String(fields.get("password") ?? "");
    setConfirmText(confirm);
    setPassword(currentPassword);
    await deleteAccount(confirm, currentPassword);
  }

  useEffect(() => {
    if (!resumeDelete) return;
    writePending(false);
    window.setTimeout(() => {
      void deleteAccount("DELETE", "");
    }, 0);
    // Resume only after Google returns from the reauth redirect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeDelete]);

  return (
    <section className={`adAuthManage ${styles.dangerZone} ${formOpen ? styles.dangerZoneOpen : ""}`}>
      {formOpen ? (
        <>
          <p className={`${styles.actionTitle} ${styles.dangerTitle}`}>Delete account</p>
          <p className={styles.dangerBanner} role="alert">
            {warning}
          </p>
        </>
      ) : (
        <button className={styles.deleteLink} type="button" onClick={() => setOpen(true)}>
          Delete account
        </button>
      )}
      <form
        id="delete-account-form"
        className={styles.deleteForm}
        data-auth-form=""
        method="post"
        hidden={!formOpen}
        onSubmit={submit}
      >
        <input
          className={styles.usernameAnchor}
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          value={email}
          onChange={() => undefined}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
        />
        <label htmlFor="delete-confirm">
          Type DELETE to confirm
          <input
            id="delete-confirm"
            name="confirm"
            autoComplete="off"
            data-1p-ignore=""
            required
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
          />
        </label>
        {hasPassword ? (
          <label htmlFor="current-password">
            Current password
            <input
              id="current-password"
              name="password"
              type="password"
              autoComplete="current-password"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
        ) : (
          <p className={styles.hint}>This account has no password. Confirm with DELETE after a recent sign-in.</p>
        )}
        {error ? <p className={styles.errorMsg} role="alert">{error}</p> : null}
        <div className={styles.deleteActions}>
          <button className={styles.deleteBtn} data-variant="danger" type="submit" disabled={busy}>
            {busy ? "Deleting…" : "Permanently delete account"}
          </button>
          <button
            className={styles.cancelDeleteBtn}
            data-variant="ghost"
            type="button"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              setError("");
              setReauth(false);
              writePending(false);
            }}
          >
            Cancel
          </button>
        </div>
      </form>
      {reauth ? (
        <ReauthDialog
          email={email}
          hasPassword={hasPassword}
          googleLinked={googleLinked}
          hasPasskey={hasPasskey}
          message="Sign in again to delete this account."
          returnTo={returnTo}
          onConfirmed={() => {
            setReauth(false);
            void deleteAccount(confirmText || "DELETE", password);
          }}
          onGoogleStart={() => writePending(true)}
          onGoogleFail={() => writePending(false)}
          onCancel={() => {
            writePending(false);
            setReauth(false);
          }}
        />
      ) : null}
    </section>
  );
}
