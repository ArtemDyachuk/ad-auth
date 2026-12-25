"use client";

import { useEffect, useState, useSyncExternalStore, type AnimationEvent, type FormEvent } from "react";
import { sameOriginPath } from "@ad-auth/core";
import { authClient } from "../client";
import { RequestAuthEmail } from "../recovery";
import { ReauthDialog } from "./ReauthDialog";
import "./manage-tokens.css";
import styles from "./AccountManage.module.css";

const REAUTH_KEY = "ad-auth.email-reauth";

function readPending() {
  try {
    return sessionStorage.getItem(REAUTH_KEY) ?? "";
  } catch {
    return "";
  }
}

function writePending(email: string) {
  try {
    if (email) sessionStorage.setItem(REAUTH_KEY, email);
    else sessionStorage.removeItem(REAUTH_KEY);
  } catch {
    // Ignore storage failures; the user can start the action again.
  }
}

function subscribeToClient() {
  return () => {};
}

function pendingEmailSnapshot() {
  return Boolean(readPending());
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
      writePending("");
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
    const pending = readPending();
    if (!pending) return;
    writePending("");
    window.setTimeout(() => {
      void changeEmail(pending);
    }, 0);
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
          onGoogleStart={() => writePending(pendingEmail)}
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
  const resumeEmail = useSyncExternalStore(subscribeToClient, pendingEmailSnapshot, pendingEmailServerSnapshot);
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
