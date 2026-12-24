"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function EmailField({
  id = "username",
  name = "email",
  label = "Email",
  autoComplete = "username",
  autoFocus = false,
}: {
  id?: string;
  name?: string;
  label?: string;
  autoComplete?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="adAuthField">
      <label className="adAuthLabel" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="adAuthInput"
        name={name}
        type="email"
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        required
      />
    </div>
  );
}

export function SignInPasswordField({
  id = "current-password",
  name = "password",
  label = "Password",
  autoComplete = "current-password",
}: {
  id?: string;
  name?: string;
  label?: string;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="adAuthField">
      <label className="adAuthLabel" htmlFor={id}>{label}</label>
      <div className="adAuthPasswordWrap">
        <input
          id={id}
          className="adAuthInput adAuthPasswordInput"
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={128}
          required
        />
        <button
          type="button"
          data-variant="icon"
          data-1p-ignore=""
          className="adAuthEye"
          aria-controls={id}
          aria-pressed={visible}
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
