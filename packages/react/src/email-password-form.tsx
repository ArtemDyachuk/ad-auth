"use client";
import { useState, type FormEvent } from "react";
import { authClient } from "./client";
import { isTwoFactorRedirect, rememberTwoFactorEmail } from "./totp.ts";
import { safeCallbackURL } from "./callback.ts";

export function EmailPasswordForm({
  callbackURL,
  twoFactorURL = "/two-factor",
  verificationURL,
  allowRegistration = true,
  requireVerifiedEmail = false,
}: {
  callbackURL: string;
  twoFactorURL?: string;
  verificationURL?: string;
  allowRegistration?: boolean;
  requireVerifiedEmail?: boolean;
}) {
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const label = registering ? "Create account" : "Sign in";
  const nextURL = safeCallbackURL(callbackURL);
  const nextTwoFactorURL = safeCallbackURL(twoFactorURL, "/two-factor");
  const nextVerificationURL = verificationURL ? safeCallbackURL(verificationURL) : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email")).trim();
    const name = registering ? String(fields.get("name")).trim() : "";
    const password = String(fields.get("password"));
    setError("");
    setNotice("");
    if (registering && !name) {
      setError("Enter your name.");
      return;
    }
    setBusy(true);

    try {
      const result = registering
        ? await authClient.signUp.email({
            name,
            email,
            password,
            callbackURL: nextVerificationURL,
          })
        : await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(result.error.message || `${label} failed. Please try again.`);
      } else if (registering) {
        form.reset();
        setRegistering(false);
        setNotice(requireVerifiedEmail
          ? "Check your inbox to verify your email before signing in."
          : "You can now try signing in with your email and password.");
      } else if (isTwoFactorRedirect(result.data)) {
        rememberTwoFactorEmail(email);
        window.location.replace(nextTwoFactorURL);
      } else {
        window.location.replace(nextURL);
      }
    } catch {
      setError(`${label} failed. Please try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{label}</h1>
      <form method="post" onSubmit={submit}>
        {registering && (
          <label>
            Name
            <input name="name" autoComplete="name" required />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={registering ? "new-password" : "current-password"}
            minLength={registering ? 8 : undefined}
            maxLength={registering ? 64 : 128}
            required
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? "Working…" : label}
        </button>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </form>
      {allowRegistration && <button
        type="button"
        disabled={busy}
        onClick={() => {
          setRegistering(!registering);
          setError("");
          setNotice("");
        }}
      >
        {registering ? "Back to sign in" : "Create an account"}
      </button>}
    </>
  );
}
