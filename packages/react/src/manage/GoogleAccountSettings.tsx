"use client";

import { useEffect, useState } from "react";
import { authClient } from "../client";
import { ConfirmDialog } from "./ConfirmDialog";
import { GoogleMark } from "./GoogleMark";
import { ReauthDialog } from "./ReauthDialog";
import { SecuritySectionHeader } from "./SecuritySectionHeader";
import { authErrorMessage } from "./manage-errors";
import { pendingFlag, resumePendingReauth, writePendingReauth } from "./pending-reauth";
import styles from "./AuthForm.module.css";

const REAUTH_KEY = "ad-auth.google-unlink-reauth";

function stale(error: { code?: string } | null | undefined) {
  return error?.code === "SESSION_NOT_FRESH";
}

function writePending(userId: string) {
  writePendingReauth(REAUTH_KEY, userId ? { userId, action: true } : null);
}

export function GoogleAccountSettings({
  linked,
  accountId,
  canUnlink,
  email,
  hasPassword,
  returnTo = "/account/security",
}: {
  linked: boolean;
  accountId: string | null;
  canUnlink: boolean;
  email: string;
  hasPassword: boolean;
  returnTo?: string;
}) {
  const keys = authClient.useListPasskeys();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [reauth, setReauth] = useState(false);

  async function link() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.linkSocial({
        provider: "google",
        callbackURL: returnTo,
        errorCallbackURL: returnTo,
      });
      if (result.error) {
        setError(authErrorMessage(result.error, "Could not link Google. Try again."));
        setBusy(false);
      }
    } catch {
      setError("Could not link Google. Try again.");
      setBusy(false);
    }
  }

  async function unlink() {
    if (!accountId) return;
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmUnlink(false);
    try {
      const result = await authClient.unlinkAccount({ accountId });
      if (result.error) {
        if (stale(result.error)) {
          setReauth(true);
          return;
        }
        setError(authErrorMessage(result.error, "Could not unlink Google. Try again."));
        return;
      }
      writePending("");
      window.location.reload();
    } catch {
      setError("Could not unlink Google. Try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let active = true;
    void resumePendingReauth(REAUTH_KEY, pendingFlag).then((pending) => {
      if (!active || pending == null) return;
      if (pending === "mismatch") {
        setError("Sign in with the same account to disconnect Google.");
        return;
      }
      void unlink();
    });
    return () => {
      active = false;
    };
    // Resume only after Google returns from the reauth redirect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section>
      <SecuritySectionHeader
        icon={<GoogleMark />}
        title="Google"
        description={linked ? "Connected" : "Not connected"}
        action={linked ? (
          <span className={canUnlink ? undefined : styles.actionTooltip}>
            <button
              className={`${styles.secondary} ${styles.cardAction}`}
              data-variant="ghost"
              type="button"
              disabled={busy && canUnlink}
              aria-disabled={!canUnlink || undefined}
              aria-label={canUnlink ? "Disconnect" : "Cannot disconnect Google"}
              onClick={canUnlink && !busy ? () => {
                setConfirmUnlink(true);
                setError("");
                setNotice("");
              } : undefined}
            >
              Disconnect
            </button>
            {canUnlink ? null : (
              <span className={styles.actionTooltipText} role="tooltip">Keep a password or passkey to disconnect Google.</span>
            )}
          </span>
        ) : (
          <button className={`${styles.google} ${styles.cardAction}`} data-variant="google" type="button" disabled={busy} onClick={() => void link()}>
            <GoogleMark />
            {busy ? "Continuing…" : "Link"}
          </button>
        )}
      />
      {error ? <p className={styles.alert} role="alert">{error}</p> : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      {confirmUnlink ? (
        <ConfirmDialog
          title="Disconnect Google?"
          message="You will no longer be able to sign in with Google."
          confirmLabel="Disconnect"
          cancelLabel="Keep"
          onConfirm={() => void unlink()}
          onCancel={() => setConfirmUnlink(false)}
        />
      ) : null}
      {reauth ? (
        <ReauthDialog
          email={email}
          hasPassword={hasPassword}
          googleLinked={linked}
          hasPasskey={(keys.data ?? []).length > 0}
          message="Sign in again to unlink Google."
          returnTo={returnTo}
          onConfirmed={() => {
            setReauth(false);
            void unlink();
          }}
          onGoogleStart={(userId) => writePending(userId)}
          onGoogleFail={() => writePending("")}
          onCancel={() => {
            writePending("");
            setReauth(false);
          }}
        />
      ) : null}
    </section>
  );
}
