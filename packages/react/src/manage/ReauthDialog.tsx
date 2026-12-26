"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Fingerprint } from "lucide-react";
import { authClient } from "../client";
import { useAdAuthI18n } from "../i18n/provider";
import { isTwoFactorRedirect, rememberTwoFactorEmail } from "../totp.ts";
import { GoogleMark } from "./GoogleMark";
import { HiddenUsername, PasswordField } from "./PasswordField";
import { authErrorMessage } from "./manage-errors";
import { currentUserId } from "./pending-reauth";
import { googleReauthCallback } from "./pending-reauth-state";
import "./manage-tokens.css";
import styles from "./ReauthDialog.module.css";
import formStyles from "./AuthForm.module.css";

function subscribeToClient() {
  return () => {};
}

function cancelled(error: object | null | undefined) {
  const code = error && "code" in error && typeof error.code === "string" ? error.code : "";
  return code === "AUTH_CANCELLED" || code === "REGISTRATION_CANCELLED";
}

export function ReauthDialog({
  email,
  hasPassword,
  googleLinked,
  hasPasskey,
  message,
  returnTo = "/account/security",
  collectPassword = false,
  verifyPasswordUrl = "/api/account/verify-password",
  onConfirmed,
  onGoogleStart,
  onGoogleFail,
  onCancel,
}: {
  email: string;
  hasPassword: boolean;
  googleLinked: boolean;
  hasPasskey: boolean;
  message?: string;
  returnTo?: string;
  collectPassword?: boolean;
  verifyPasswordUrl?: string;
  onConfirmed: (password?: string) => void;
  onGoogleStart: (userId: string) => void;
  onGoogleFail: () => void;
  onCancel: () => void;
}) {
  const i18n = useAdAuthI18n();
  const mounted = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialogMessage = message ?? i18n.t("signInAgainPasskeys");

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  async function confirmPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("currentPassword"));
    setBusy(true);
    setError("");
    try {
      if (collectPassword) {
        const response = await fetch(verifyPasswordUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const data = await response.json().catch(() => null) as { error?: string } | null;
        if (!response.ok) {
          setError(authErrorMessage({ message: data?.error, status: response.status }, i18n.t("couldNotConfirmPassword"), i18n));
          return;
        }
        onConfirmed(password);
        return;
      }
      const result = await authClient.signIn.email({ email, password });
      if (result.error) {
        setError(authErrorMessage(result.error, i18n.t("couldNotConfirmPassword"), i18n));
        return;
      }
      if (isTwoFactorRedirect(result.data)) {
        rememberTwoFactorEmail(email);
        window.location.replace(`/two-factor?next=${encodeURIComponent(returnTo)}`);
        return;
      }
      onConfirmed();
    } catch {
      setError(i18n.t("couldNotConfirmPassword"));
    } finally {
      setBusy(false);
    }
  }

  async function confirmGoogle() {
    setBusy(true);
    setError("");
    try {
      const userId = await currentUserId();
      if (!userId) {
        setError(i18n.t("couldNotConfirmGoogle"));
        setBusy(false);
        return;
      }
      onGoogleStart(userId);
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: googleReauthCallback(returnTo),
        errorCallbackURL: returnTo,
        loginHint: email,
      });
      if (result.error) {
        onGoogleFail();
        setError(authErrorMessage(result.error, i18n.t("couldNotConfirmGoogle"), i18n));
        setBusy(false);
      }
    } catch {
      onGoogleFail();
      setError(i18n.t("couldNotConfirmGoogle"));
      setBusy(false);
    }
  }

  async function confirmPasskey() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.passkey();
      if (result.error) {
        setError(cancelled(result.error)
          ? i18n.t("passkeyConfirmCancelled")
          : i18n.t("couldNotConfirmPasskey"));
        return;
      }
      onConfirmed();
    } catch {
      setError(i18n.t("couldNotConfirmPasskey"));
    } finally {
      setBusy(false);
    }
  }

  if (!mounted) return null;

  const showMethods = !collectPassword && (googleLinked || hasPasskey);

  return createPortal(
    <div className={`adAuthManage ${styles.backdrop}`} role="presentation" onClick={onCancel}>
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reauth-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="reauth-dialog-title" className={styles.title}>{i18n.t("signInAgain")}</h2>
        <p className={styles.message}>{dialogMessage}</p>
        {error ? <p className={formStyles.alert} role="alert">{error}</p> : null}
        {showMethods ? (
          <div className={styles.methods}>
            {googleLinked ? (
              <button className={styles.google} type="button" disabled={busy} onClick={() => void confirmGoogle()}>
                <GoogleMark />
                {busy ? i18n.t("continuing") : i18n.t("continueWithGoogle")}
              </button>
            ) : null}
            {hasPasskey ? (
              <button className={styles.passkey} type="button" disabled={busy} onClick={() => void confirmPasskey()}>
                <Fingerprint size={16} aria-hidden />
                {busy ? i18n.t("waiting") : i18n.t("continueWithPasskey")}
              </button>
            ) : null}
          </div>
        ) : null}
        {hasPassword && showMethods ? <div className={styles.divider}>{i18n.t("or")}</div> : null}
        {hasPassword ? (
          <form className={styles.form} data-auth-form="" method="post" onSubmit={(event) => void confirmPassword(event)}>
            <HiddenUsername email={email} />
            <PasswordField
              id="passkey-reauth-password"
              name="currentPassword"
              label={i18n.t("currentPassword")}
              autoComplete="current-password"
              autoFocus={!showMethods}
            />
            <button className={styles.submit} type="submit" disabled={busy}>
              {busy ? i18n.t("checking") : i18n.t("continue")}
            </button>
          </form>
        ) : null}
        <div className={styles.actions}>
          <button className={styles.cancel} type="button" disabled={busy} onClick={onCancel}>
            {i18n.t("cancel")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
