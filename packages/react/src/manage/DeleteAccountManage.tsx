"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ReauthDialog } from "./ReauthDialog";
import { pendingFlag, resumePendingReauth, writePendingReauth } from "./pending-reauth";
import "./manage-tokens.css";
import styles from "./AccountManage.module.css";

const REAUTH_KEY = "ad-auth.delete-reauth";

function writePending(userId: string) {
  writePendingReauth(REAUTH_KEY, userId ? { userId, action: true } : null);
}

function subscribeToClient() {
  return () => {};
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
  const mounted = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reauth, setReauth] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");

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
      writePending("");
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

  function closeModal() {
    if (busy) return;
    setOpen(false);
    setError("");
    setReauth(false);
    setConfirmText("");
    setPassword("");
    writePending("");
  }

  useEffect(() => {
    let active = true;
    void resumePendingReauth(REAUTH_KEY, pendingFlag).then((pending) => {
      if (!active || pending == null) return;
      if (pending === "mismatch") {
        setError("Sign in with the same account to delete it.");
        return;
      }
      setConfirmText("");
      setPassword("");
      setOpen(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open || !mounted) return;
    confirmRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeModal();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // closeModal depends on busy; rebind when the modal or busy state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mounted, busy]);

  return (
    <>
      <section className={`adAuthManage ${styles.dangerZone}`}>
        <button className={styles.deleteLink} type="button" onClick={() => setOpen(true)}>
          Delete account
        </button>
        {error && !open ? <p className={styles.errorMsg} role="alert">{error}</p> : null}
      </section>
      {open && mounted ? createPortal(
        <div
          className={`adAuthManage ${styles.deleteBackdrop}`}
          role="presentation"
          onClick={closeModal}
        >
          <div
            className={styles.deleteModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            onClick={(event) => event.stopPropagation()}
          >
            <p id="delete-account-title" className={`${styles.actionTitle} ${styles.dangerTitle}`}>Delete account</p>
            <p className={styles.dangerBanner} role="alert">
              {warning}
            </p>
            <form
              id="delete-account-form"
              className={styles.deleteForm}
              data-auth-form=""
              method="post"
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
                  ref={confirmRef}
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
                  onClick={closeModal}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      ) : null}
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
          onGoogleStart={(userId) => writePending(userId)}
          onGoogleFail={() => writePending("")}
          onCancel={() => {
            writePending("");
            setReauth(false);
          }}
        />
      ) : null}
    </>
  );
}
