"use client";
import { useEffect, useState } from "react";
import { AuthForm, PasswordField } from "./auth-form";
import { authClient } from "./client";
import { EmailField } from "./fields";
import { safeCallbackURL } from "./callback.ts";
import "./styles.css";

export function RegistrationEmailForm() {
  return (
    <AuthForm
      label="Send verification link"
      success="Check your inbox for a link to verify your email and set a password."
      resetOnSuccess={false}
      run={(fields) => authClient.$fetch("/registration/request", {
        method: "POST",
        body: { email: String(fields.get("email")).trim() },
      })}
    >
      <EmailField id="email" autoComplete="email" autoFocus />
    </AuthForm>
  );
}

export function RegistrationPasswordForm({ loginURL }: { loginURL: string }) {
  const [verified, setVerified] = useState<{ email: string; token: string } | null>();
  useEffect(() => {
    let active = true;
    const token = new URLSearchParams(window.location.search).get("token");
    void authClient.$fetch<{ email: string }>("/registration/verify", {
      method: "POST",
      body: { token },
    }).then(({ data }) => {
      if (active) setVerified(data && token ? { email: data.email, token } : null);
    }).catch(() => {
      if (active) setVerified(null);
    });
    return () => { active = false; };
  }, []);

  if (verified === undefined) return <p className="adAuthNotice" role="status">Checking your link…</p>;
  if (!verified) return <p className="adAuthAlert" role="alert">This link is invalid or expired. Request another link.</p>;

  return (
    <>
      <p className="adAuthNotice" role="status">Email verified. Choose a password for {verified.email}.</p>
      <AuthForm
        label="Set password"
        onSuccess={() => window.location.replace(safeCallbackURL(loginURL))}
        run={(fields) => authClient.signUp.email({
          email: verified.email,
          name: String(fields.get("name")).trim(),
          password: String(fields.get("newPassword")),
          fetchOptions: { headers: { "x-registration-token": verified.token } },
        })}
      >
        <div className="adAuthField">
          <label className="adAuthLabel" htmlFor="name">Name</label>
          <input
            id="name"
            className="adAuthInput"
            name="name"
            autoComplete="name"
            maxLength={128}
            required
          />
        </div>
        <PasswordField />
      </AuthForm>
    </>
  );
}
