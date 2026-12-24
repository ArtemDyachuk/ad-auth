"use client";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import "./styles.css";

type FormResult = { error?: { message?: string } | null };

export function AuthForm({
  label,
  run,
  success,
  onSuccess,
  resetOnSuccess = true,
  children,
}: {
  label: string;
  run: (fields: FormData) => Promise<FormResult>;
  success?: string;
  onSuccess?: () => void;
  resetOnSuccess?: boolean;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await run(fields);
      if (result.error) {
        setError(result.error.message || "The request failed. Please try again.");
        return;
      }
      if (resetOnSuccess) form.reset();
      setNotice(success ?? "");
      onSuccess?.();
    } catch {
      setError("The request failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error ? <p className="adAuthAlert" role="alert">{error}</p> : null}
      {notice ? <p className="adAuthNotice" role="status">{notice}</p> : null}
      <form className="adAuthForm" data-auth-form="" method="post" onSubmit={submit}>
        {children}
        <button className="adAuthSubmit" data-variant="primary" type="submit" disabled={busy}>
          {busy ? "Working…" : label}
        </button>
      </form>
    </>
  );
}

export function PasswordField({
  current = false,
  confirm = false,
}: {
  current?: boolean;
  confirm?: boolean;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const label = current ? "Current password" : confirm ? "Confirm password" : "New password";
  const name = current ? "currentPassword" : confirm ? "confirmPassword" : "newPassword";
  return (
    <div className="adAuthField">
      <label className="adAuthLabel" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="adAuthInput"
        name={name}
        type="password"
        autoComplete={current ? "current-password" : "new-password"}
        minLength={current ? undefined : 8}
        maxLength={current ? 128 : 64}
        aria-describedby={!current && !confirm ? hintId : undefined}
        required
      />
      {!current && !confirm ? (
        <span className="adAuthHint" id={hintId}>8 to 64 characters, with a letter and a number.</span>
      ) : null}
    </div>
  );
}
