"use client";
import { useState } from "react";
import { AuthForm, PasswordField } from "./auth-form";
import { authClient } from "./client";

export function RequestAuthEmail({
  purpose,
  callbackURL,
  email,
}: {
  purpose: "reset" | "verify";
  callbackURL: string;
  email?: string;
}) {
  const reset = purpose === "reset";
  return (
    <AuthForm
      label={reset ? "Send reset link" : "Send verification link"}
      success="If a link can be sent to that address, check your inbox."
      run={async (fields) => {
        const address = email ?? String(fields.get("email")).trim();
        const result = reset
          ? await authClient.requestPasswordReset({ email: address, redirectTo: callbackURL })
          : await authClient.sendVerificationEmail({ email: address, callbackURL });
        if (result.error) {
          return { error: { message: "The request could not be processed. Try again shortly." } };
        }
        return result;
      }}
    >
      {email === undefined && (
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
      )}
    </AuthForm>
  );
}

export function ResetPasswordForm({ token, loginURL }: { token?: string; loginURL: string }) {
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <>
        <p role="status">Password reset. Your previous sessions have been signed out.</p>
        <a href={loginURL}>Sign in</a>
      </>
    );
  }

  return (
    <AuthForm
      label="Reset password"
      run={async (fields) => {
        const resetToken = token ?? new URLSearchParams(window.location.search).get("token");
        if (!resetToken) return { error: { message: "Request a new password reset link." } };
        return authClient.resetPassword({
          token: resetToken,
          newPassword: String(fields.get("newPassword")),
        });
      }}
      onSuccess={() => {
        window.history.replaceState(null, "", window.location.pathname);
        setDone(true);
      }}
    >
      <PasswordField />
    </AuthForm>
  );
}
