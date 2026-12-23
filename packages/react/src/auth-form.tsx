"use client";
import { useState, type FormEvent, type ReactNode } from "react";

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
    <form method="post" onSubmit={submit}>
      {children}
      <button type="submit" disabled={busy}>{busy ? "Working…" : label}</button>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}

export function PasswordField({ current = false }: { current?: boolean }) {
  return (
    <label>
      {current ? "Current password" : "New password"}
      <input
        name={current ? "currentPassword" : "newPassword"}
        type="password"
        autoComplete={current ? "current-password" : "new-password"}
        minLength={current ? undefined : 8}
        maxLength={current ? 128 : 64}
        required
      />
      {!current ? <span>8 to 64 characters, with a letter and a number.</span> : null}
    </label>
  );
}
