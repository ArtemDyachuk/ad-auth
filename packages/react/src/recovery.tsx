"use client";
import { useState } from "react";
import { AuthForm, PasswordField } from "./auth-form";
import { authClient } from "./client";
import { EmailField } from "./fields";
import { safeCallbackURL } from "./callback.ts";
import "./styles.css";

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
      success="Check your email for a link."
      resetOnSuccess={false}
      run={async (fields) => {
        const address = email ?? String(fields.get("email")).trim();
        const nextURL = safeCallbackURL(callbackURL);
        const result = reset
          ? await authClient.requestPasswordReset({ email: address, redirectTo: nextURL })
          : await authClient.sendVerificationEmail({ email: address, callbackURL: nextURL });
        if (result.error) {
          return { error: { message: "The request could not be processed. Try again shortly." } };
        }
        return result;
      }}
    >
      {email === undefined && (
        <EmailField id="email" autoComplete="email" autoFocus />
      )}
    </AuthForm>
  );
}

export function ResetPasswordForm({ token, loginURL }: { token?: string; loginURL: string }) {
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <>
        <p className="adAuthNotice" role="status">Password reset. Your previous sessions have been signed out.</p>
        <div className="adAuthFooter">
          <a href={safeCallbackURL(loginURL)}>Sign in</a>
        </div>
      </>
    );
  }

  return (
    <AuthForm
      label="Reset password"
      onSuccess={() => {
        window.history.replaceState(null, "", window.location.pathname);
        setDone(true);
      }}
      run={async (fields) => {
        const resetToken = token ?? new URLSearchParams(window.location.search).get("token");
        if (!resetToken) return { error: { message: "Request a new password reset link." } };
        const newPassword = String(fields.get("newPassword"));
        if (newPassword !== String(fields.get("confirmPassword"))) {
          return { error: { message: "Passwords do not match." } };
        }
        const result = await authClient.resetPassword({
          token: resetToken,
          newPassword,
        });
        if (result.error) {
          const invalid = result.error.code === "INVALID_TOKEN" || result.error.message === "Invalid token";
          return {
            error: {
              message: invalid
                ? "This reset link is missing, invalid, or expired."
                : result.error.message || "The request failed. Please try again.",
            },
          };
        }
        return result;
      }}
    >
      <PasswordField />
      <PasswordField confirm />
    </AuthForm>
  );
}
