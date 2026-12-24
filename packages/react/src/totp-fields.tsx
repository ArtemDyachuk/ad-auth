"use client";
import { totpQrSvg } from "./totp.ts";

export function HiddenUsername({ email }: { email: string }) {
  if (!email) return null;
  return (
    <input
      name="username"
      type="text"
      autoComplete="username"
      value={email}
      onChange={() => undefined}
      readOnly
      tabIndex={-1}
      aria-hidden="true"
      style={{ display: "none" }}
    />
  );
}

export function TotpCodeField({
  name = "code",
  label = "Authenticator code",
  autoFocus = false,
}: {
  name?: string;
  label?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="adAuthField">
      <label className="adAuthLabel" htmlFor={name}>{label}</label>
      <input
        id={name}
        className="adAuthInput"
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCorrect="off"
        spellCheck={false}
        pattern="[0-9]*"
        maxLength={8}
        autoFocus={autoFocus}
        required
      />
    </div>
  );
}

export function TotpQrCode({ uri }: { uri: string }) {
  return (
    <div
      role="img"
      aria-label="Authenticator QR code"
      dangerouslySetInnerHTML={{ __html: totpQrSvg(uri) }}
    />
  );
}
