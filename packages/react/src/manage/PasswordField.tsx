"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import styles from "./AuthForm.module.css";

export function PasswordField({
  id,
  name = "password",
  label = "Password",
  autoComplete,
  minLength,
  maxLength = 128,
  autoFocus,
  hint,
  passwordRules,
}: {
  id: string;
  name?: string;
  label?: string;
  autoComplete: string;
  minLength?: number;
  maxLength?: number;
  autoFocus?: boolean;
  hint?: string;
  passwordRules?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      <div className={styles.passwordInput}>
        <input
          id={id}
          className={styles.input}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          minLength={minLength}
          maxLength={maxLength}
          {...(passwordRules ? { passwordrules: passwordRules } : {})}
          required
          autoFocus={autoFocus}
        />
        <button
          type="button"
          data-variant="ghost"
          data-1p-ignore=""
          className={styles.passwordToggle}
          aria-controls={id}
          aria-pressed={visible}
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
        </button>
      </div>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </div>
  );
}

export function HiddenUsername({ email }: { email: string }) {
  return (
    <input
      className={styles.usernameAnchor}
      id="username"
      name="username"
      type="text"
      autoComplete="username"
      value={email}
      onChange={() => undefined}
      readOnly
      tabIndex={-1}
      aria-hidden="true"
    />
  );
}
