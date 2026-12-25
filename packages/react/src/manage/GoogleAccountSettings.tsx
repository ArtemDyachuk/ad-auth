"use client";

import { useEffect, useState } from "react";
import { Unlink } from "lucide-react";
import { authClient } from "../client";
import { ConfirmDialog } from "./ConfirmDialog";
import { GoogleMark } from "./GoogleMark";
import { ReauthDialog } from "./ReauthDialog";
import { SecurityIconAction } from "./SecurityIconAction";
import { SecuritySectionHeader } from "./SecuritySectionHeader";
import { authErrorMessage } from "./manage-errors";
import styles from "./AuthForm.module.css";

const REAUTH_KEY = "ad-auth.google-unlink-reauth";

function stale(error: { code?: string } | null | undefined) {
  return error?.code === "SESSION_NOT_FRESH";
}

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
      writePending(false);
      window.location.reload();
    } catch {
      setError("Could not unlink Google. Try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!readPending()) return;
    writePending(false);
    window.setTimeout(() => {
      void unlink();
    }, 0);
    // Resume only after Google returns from the reauth redirect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section>
      <SecuritySectionHeader
        icon={<GoogleMark />}
        title="Google"
        badge={linked ? undefined : "Off"}
        checked={linked}
        on={linked}
        action={linked ? (
          <SecurityIconAction
            label={canUnlink ? "Unlink Google" : "Cannot unlink Google"}
            tooltip={canUnlink ? undefined : "Keep a password or passkey to unlink Google."}
            disabled={busy || !canUnlink}
            danger
            onClick={canUnlink ? () => {
              setConfirmUnlink(true);
              setError("");
              setNotice("");
            } : undefined}
          >
            <Unlink size={16} aria-hidden />
          </SecurityIconAction>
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
          title="Unlink Google?"
          message="You will no longer be able to sign in with Google."
          confirmLabel="Unlink"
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
