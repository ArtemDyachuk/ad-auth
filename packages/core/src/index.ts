export interface AuthEmailMessage {
  kind: "verify-email" | "reset-password" | "confirm-email-change";
  to: string;
  url: string;
  appName: string;
}

export type AuthEmailDelivery = (message: AuthEmailMessage) => Promise<void>;

export interface AuthConfig {
  appName: string;
  origin: string;
  secret: string;
  emailAndPassword?: boolean;
  google?: { clientId: string; clientSecret: string };
  passkeys?: boolean;
  deleteAccount?: boolean;
  clientIp?: { ipAddressHeaders?: string[]; trustedProxies?: string[] };
  email?: {
    deliver: AuthEmailDelivery;
    verification?: "optional" | "required";
    passwordReset?: boolean;
    changeEmail?: boolean;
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
  if (
    config.google &&
    (!config.google.clientId.trim() || !config.google.clientSecret.trim())
  ) {
    throw new Error("Google requires both a client ID and a client secret");
  }
  return url;
}
