export type AuthEmailContent =
  | { kind: "register-email" | "verify-email" | "reset-password" | "verify-email-change"; url: string }
  | { kind: "password-changed" | "email-changed"; url?: never };

export type AuthEmailMessage = AuthEmailContent & {
  to: string;
  appName: string;
};

export type AuthEmailDelivery = (message: AuthEmailMessage) => Promise<void>;

export interface AuthConfig {
  appName: string;
  origin: string;
  secret: string;
  emailAndPassword?: boolean;
  disablePasswordRegistration?: boolean;
  google?: { clientId: string; clientSecret: string };
  passkeys?: boolean;
  deleteAccount?: boolean;
  redactSessionTokens?: boolean;
  clientIp?: { ipAddressHeaders?: string[]; trustedProxies?: string[] };
  email?: {
    deliver: AuthEmailDelivery;
    registrationPath?: string;
    verification?: "optional" | "required";
    passwordReset?: boolean;
    changeEmail?: boolean;
    notifications?: boolean;
    waitUntil?: (task: Promise<void>) => void;
  };
}

export function validateConfig(config: AuthConfig) {
  const url = new URL(config.origin);
  const local = url.protocol === "http:" && url.hostname === "localhost";
  if (url.origin !== config.origin || (!local && url.protocol !== "https:")) {
    throw new Error(
      "Expected an HTTPS origin or http://localhost with optional port",
    );
  }
  if (config.secret.trim().length < 32)
    throw new Error("Use a random secret of at least 32 characters");
  if (!config.appName.trim()) throw new Error("App name is required");
  if (config.email && typeof config.email.deliver !== "function") {
    throw new Error("Email features require an email delivery function (email.deliver).");
  }
  if (
    config.google &&
    (!config.google.clientId.trim() || !config.google.clientSecret.trim())
  ) {
    throw new Error("Google requires both a client ID and a client secret");
  }
  return url;
}
