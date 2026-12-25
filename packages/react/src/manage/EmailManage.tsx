"use client";

import { useEffect, useState, useSyncExternalStore, type AnimationEvent, type FormEvent } from "react";
import { sameOriginPath } from "@ad-auth/core";
import { authClient } from "../client";
import { RequestAuthEmail } from "../recovery";
import { ReauthDialog } from "./ReauthDialog";
import { hasPendingReauth, resumePendingReauth, writePendingReauth } from "./pending-reauth";
import "./manage-tokens.css";
import styles from "./AccountManage.module.css";

const REAUTH_KEY = "ad-auth.email-reauth";

function parsePendingEmail(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

function writePending(userId: string, email: string) {
  writePendingReauth(REAUTH_KEY, userId && email ? { userId, action: email } : null);
}

function subscribeToClient() {
  return () => {};
}

function pendingEmailSnapshot() {
  return hasPendingReauth(REAUTH_KEY);
}

function pendingEmailServerSnapshot() {
  return false;
}

function EmailChangeForm({
  email,
  hasPassword,
  googleLinked,
  hasPasskey,
  returnTo,
  changeEmailCallback,
  onCancel,
}: {
  email: string;
  hasPassword: boolean;
  googleLinked: boolean;
  hasPasskey: boolean;
  returnTo: string;
  changeEmailCallback: string;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [reauth, setReauth] = useState(false);

  async function changeEmail(newEmail: string, form?: HTMLFormElement) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.changeEmail({
        newEmail,
        callbackURL: changeEmailCallback,
      });
      if (result.error?.code === "SESSION_NOT_FRESH") {
        setPendingEmail(newEmail);
        setReauth(true);
        return;
      }
      if (result.error) {
        setError(result.error.message || "Could not change your email. Try again.");
        return;
      }
      writePending("", "");
      form?.reset();
      setPendingEmail("");
      setNotice("Check the new address for a verification link.");
    } catch {
      setError("Could not change your email. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const newEmail = String(new FormData(form).get("email") ?? "").trim();
    await changeEmail(newEmail, form);
  }

  useEffect(() => {
    let active = true;
    void resumePendingReauth(REAUTH_KEY, parsePendingEmail).then((pending) => {
      if (!active || pending == null) return;
      if (pending === "mismatch") {
        setError("Sign in with the same account to change your email.");
        return;
      }
      void changeEmail(pending);
    });
    return () => {
      active = false;
    };
    // Resume only after Google returns from the reauth redirect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <form className={styles.emailChange} onSubmit={(event) => void submit(event)}>
        {error ? <p className={styles.errorMsg} role="alert">{error}</p> : null}
        {notice ? <p className={styles.emailNotice} role="status">{notice}</p> : null}
        <div className={styles.label}>
          <label htmlFor="change-email">New email address</label>
          <div className={styles.emailChangeRow}>
            <input
              id="change-email"
              className={styles.textInput}
              name="email"
              type="email"
              autoComplete="email"
              required
            />
            <button
              className={styles.emailCancel}
              type="button"
              onClick={onCancel}
              disabled={busy}
            >
              Cancel
            </button>
            <button className={styles.emailSubmit} type="submit" disabled={busy}>
              {busy ? "Sending…" : "Change Email"}
            </button>
          </div>
        </div>
      </form>
      {reauth ? (
        <ReauthDialog
          email={email}
          hasPassword={hasPassword}
          googleLinked={googleLinked}
          hasPasskey={hasPasskey}
          message="Sign in again to change your email."
          returnTo={returnTo}
          onConfirmed={() => {
            setReauth(false);
            if (pendingEmail) void changeEmail(pendingEmail);
          }}
          onGoogleStart={(userId) => writePending(userId, pendingEmail)}
          onGoogleFail={() => writePending("", "")}
          onCancel={() => {
            writePending("", "");
            setReauth(false);
          }}
        />
      ) : null}
    </>
  );
}

export function EmailManage({
  email,
  emailVerified,
  hasPassword,
  googleLinked,
  hasPasskey,
  returnTo = "/account",
  changeEmailCallback = sameOriginPath("/verify-email?result=change") ?? "/account",
  verifyEmailCallback = "/verify-email?result=verified",
}: {
  email: string;
  emailVerified: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
  hasPasskey: boolean;
  returnTo?: string;
  changeEmailCallback?: string;
  verifyEmailCallback?: string;
}) {
  const pendingResume = useSyncExternalStore(subscribeToClient, pendingEmailSnapshot, pendingEmailServerSnapshot);
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const resumeEmail = pendingResume && !resumeDismissed;
  const [changingEmail, setChangingEmail] = useState(false);
  const [closingEmail, setClosingEmail] = useState(false);
  const emailFormOpen = changingEmail || resumeEmail;

  useEffect(() => {
    if (!closingEmail) return;
    const id = window.setTimeout(() => {
      setClosingEmail(false);
      setChangingEmail(false);
    }, 500);
    return () => window.clearTimeout(id);
  }, [closingEmail]);

  function openEmailChange() {
    setClosingEmail(false);
    setChangingEmail(true);
  }

  function closeEmailChange() {
    if (closingEmail) return;
    writePending("", "");
    setResumeDismissed(true);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setChangingEmail(false);
      return;
    }
    setClosingEmail(true);
  }

  function finishEmailClose(event: AnimationEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !closingEmail) return;
    setClosingEmail(false);
    setChangingEmail(false);
  }

  return (
    <div className={`adAuthManage ${styles.section} ${styles.authPanel}`}>
      <div className={styles.emailManage}>
        <div>
          <p className={styles.metaLabel}>Email</p>
          <div className={styles.emailLine}>
            <span>{email}</span>
            <span className={emailVerified ? styles.badgeOn : styles.badgeOff}>
              {emailVerified ? "Verified" : "Unverified"}
            </span>
          </div>
        </div>
        {!emailFormOpen ? (
          <button
            className={styles.ghostBtn}
            type="button"
            onClick={openEmailChange}
          >
            Change email
          </button>
        ) : null}
      </div>
      {!emailVerified ? (
        <RequestAuthEmail
          purpose="verify"
          callbackURL={verifyEmailCallback}
          email={email}
        />
      ) : null}
      {emailFormOpen ? (
        <div
          className={`${styles.emailChangeWrap} ${closingEmail ? styles.emailChangeClosing : ""}`}
          onAnimationEnd={finishEmailClose}
        >
          <EmailChangeForm
            email={email}
            hasPassword={hasPassword}
            googleLinked={googleLinked}
            hasPasskey={hasPasskey}
            returnTo={returnTo}
            changeEmailCallback={changeEmailCallback}
            onCancel={closeEmailChange}
          />
        </div>
      ) : null}
    </div>
  );
}
