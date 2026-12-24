"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CircleHelp, Fingerprint, KeyRound } from "lucide-react";
import { authClient } from "./client";
import { authErrorMessage, isUnverifiedEmail } from "./auth-errors";
import { EmailField, SignInPasswordField } from "./fields";
import { GoogleSignIn } from "./google-sign-in";
import { isTwoFactorRedirect, rememberTwoFactorEmail } from "./totp.ts";
import { safeCallbackURL } from "./callback.ts";
import "./styles.css";

function cancelled(error: object | null | undefined) {
  const code = error && "code" in error && typeof error.code === "string" ? error.code : "";
  return code === "AUTH_CANCELLED" || code === "REGISTRATION_CANCELLED";
}

export function SignInForm({
  callbackURL,
  twoFactorURL = "/two-factor",
  verificationCallbackURL = "/verify-email?result=verified",
  google = false,
  passkeys = false,
  password = true,
  errorCallbackURL,
  forgotPasswordHref,
  title = "Sign in",
  notice,
  error: pageError,
}: {
  callbackURL: string;
  twoFactorURL?: string;
  verificationCallbackURL?: string;
  google?: boolean;
  passkeys?: boolean;
  password?: boolean;
  errorCallbackURL?: string;
  forgotPasswordHref?: string;
  title?: string;
  notice?: ReactNode;
  error?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [error, setError] = useState("");
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [resent, setResent] = useState(false);
  const nextURL = safeCallbackURL(callbackURL);
  const nextTwoFactorURL = safeCallbackURL(twoFactorURL, "/two-factor");
  const nextVerificationURL = safeCallbackURL(verificationCallbackURL, "/verify-email?result=verified");
  const googleErrorURL = safeCallbackURL(errorCallbackURL ?? callbackURL);
  const locked = busy || passkeyBusy;
  const alert = error || pageError;
  const passwordOnly = password && !google && !passkeys;
  const passwordVisible = password && (passwordOnly || passwordOpen);

  useEffect(() => {
    if (!passwordVisible) return;
    document.getElementById("username")?.focus();
  }, [passwordVisible]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim();
    const password = String(fields.get("password"));
    setBusy(true);
    setError("");
    setUnverifiedEmail("");
    setResent(false);

    try {
      const result = await authClient.signIn.email({ email, password });
      if (result.error) {
        if (isUnverifiedEmail(result.error)) setUnverifiedEmail(email);
        setError(authErrorMessage(result.error, "Could not sign in. Try again."));
        return;
      }
      if (isTwoFactorRedirect(result.data)) {
        rememberTwoFactorEmail(email);
        window.location.replace(nextTwoFactorURL);
        return;
      }
      window.location.replace(nextURL);
    } catch {
      setError("Could not sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!unverifiedEmail) return;
    setBusy(true);
    setError("");
    try {
      await authClient.sendVerificationEmail({
        email: unverifiedEmail,
        callbackURL: nextVerificationURL,
      });
      setResent(true);
    } catch {
      setError("Could not send a verification email. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function passkey() {
    setPasskeyBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.passkey();
      if (result.error) {
        setError(cancelled(result.error)
          ? "Passkey sign-in was cancelled."
          : "Could not sign in with a passkey. Try again.");
        return;
      }
      window.location.replace(nextURL);
    } catch {
      setError("Could not sign in with a passkey. Try again.");
    } finally {
      setPasskeyBusy(false);
    }
  }

  function togglePassword() {
    setPasswordOpen((open) => !open);
    setError("");
  }

  return (
    <div className="adAuthPage">
      <section className="adAuthCard">
        <h1 className="adAuthTitle">{title}</h1>
        {alert ? <p className="adAuthAlert" role="alert">{alert}</p> : null}
        {notice ? <p className="adAuthNotice" role="status">{notice}</p> : null}
        {resent ? <p className="adAuthNotice" role="status">Check your email for a verification link.</p> : null}
        <div className="adAuth">
          <div className="adAuthMethods">
            {passkeys ? (
              <button
                className="adAuthMethod"
                data-variant="method"
                data-active={passkeyBusy ? "true" : undefined}
                type="button"
                disabled={locked}
                onClick={() => void passkey()}
              >
                <Fingerprint size={18} aria-hidden="true" />
                <span>{passkeyBusy ? "Waiting…" : "Passkey"}</span>
              </button>
            ) : null}
            {google ? (
              <GoogleSignIn
                callbackURL={nextURL}
                errorCallbackURL={googleErrorURL}
                disabled={locked}
                onError={setError}
              />
            ) : null}
            {password ? (
              <div className="adAuthMethodBlock">
                {passwordOnly ? null : (
                  <button
                    className="adAuthMethod"
                    data-variant="method"
                    type="button"
                    aria-expanded={passwordOpen}
                    aria-controls="ad-auth-password-panel"
                    disabled={locked}
                    onClick={togglePassword}
                  >
                    <KeyRound size={18} aria-hidden="true" />
                    <span>Password</span>
                  </button>
                )}
                <div
                  id="ad-auth-password-panel"
                  className={passwordOnly ? undefined : "adAuthAccordion"}
                  data-open={passwordOnly ? undefined : passwordVisible ? "true" : "false"}
                  inert={passwordOnly || passwordVisible ? undefined : true}
                >
                  <div className={passwordOnly ? undefined : "adAuthAccordionInner"}>
                    <form className="adAuthForm" data-auth-form="" method="post" onSubmit={submit}>
                      <EmailField />
                      <SignInPasswordField />
                      {forgotPasswordHref ? (
                        <a className="adAuthForgot" href={forgotPasswordHref}>
                          <CircleHelp size={15} aria-hidden="true" />
                          Forgot password
                        </a>
                      ) : null}
                      <button className="adAuthSubmit" data-variant="primary" type="submit" disabled={locked || !passwordVisible}>
                        {busy ? "Signing in…" : "Sign in"}
                      </button>
                      {unverifiedEmail && !resent ? (
                        <button
                          className="adAuthMethod"
                          data-variant="method"
                          type="button"
                          disabled={locked}
                          onClick={() => void resend()}
                        >
                          Resend verification email
                        </button>
                      ) : null}
                    </form>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
