"use client";
import { useEffect, useState } from "react";
import { AuthForm, PasswordField } from "./auth-form";
import { authClient } from "./client";

export function RegistrationEmailForm() {
  return (
    <AuthForm
      label="Send verification link"
      success="Check your inbox for a link to verify your email and set a password."
      run={(fields) => authClient.$fetch("/registration/request", {
        method: "POST",
        body: { email: String(fields.get("email")).trim() },
      })}
    >
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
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

  if (verified === undefined) return <p role="status">Checking your link…</p>;
  if (!verified) return <p role="alert">This link is invalid or expired. Request another link.</p>;

  return (
    <>
      <p role="status">Email verified. Choose a password for {verified.email}.</p>
      <AuthForm
        label="Set password"
        onSuccess={() => window.location.replace(loginURL)}
        run={(fields) => authClient.signUp.email({
          email: verified.email,
          name: String(fields.get("name")).trim(),
          password: String(fields.get("newPassword")),
          fetchOptions: { headers: { "x-registration-token": verified.token } },
        })}
      >
        <label>
          Name
          <input name="name" autoComplete="name" maxLength={128} required />
        </label>
        <PasswordField />
      </AuthForm>
    </>
  );
}
