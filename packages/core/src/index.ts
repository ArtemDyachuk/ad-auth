export type AuthEmailContent =
  | { kind: "register-email" | "verify-email" | "reset-password" | "verify-email-change"; url: string }
  | { kind: "password-changed" | "email-changed"; url?: never };

export type AuthEmailMessage = AuthEmailContent & {
  to: string;
  appName: string;
};

export type AuthEmailDelivery = (message: AuthEmailMessage) => Promise<void>;

export type AllowSignUp = (email: string) => boolean | Promise<boolean>;

export function parseEmailList(value: string | readonly string[] | undefined): string[] {
  const raw = typeof value === "string" ? value.split(",") : [...(value ?? [])];
  return raw.map((email) => email.trim().toLowerCase()).filter(Boolean);
}

export function isEmailListed(
  email: string | null | undefined,
  list: string | readonly string[] | undefined,
): boolean {
  const normalized = (email ?? "").trim().toLowerCase();
  return Boolean(normalized) && parseEmailList(list).includes(normalized);
}

/** Same-origin path, including an optional query or hash. Rejects protocol-relative URLs. */
export function sameOriginPath(value: string): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  try {
    const url = new URL(trimmed, "https://ad-auth.invalid");
    if (url.origin !== "https://ad-auth.invalid" || url.username || url.password) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export function passwordIssue(password: string, email?: string | null): string | null {
  if (password.length < 8 || password.length > 64) return "Use 8 to 64 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Use at least one letter and one number.";
  }
  const normalized = password.trim().toLowerCase();
  const address = (email ?? "").trim().toLowerCase();
  if (address && (normalized === address || normalized === address.split("@")[0])) {
    return "Choose a password that is not your email.";
  }
  return null;
}

export type ClientIpHeaders = {
  ipAddressHeaders?: string[];
  trustedProxies?: string[];
};

/** `"vercel"` trusts only the client IP header Vercel overwrites on every request. */
export type ClientIpConfig = "vercel" | ClientIpHeaders;

export function resolveClientIp(
  clientIp?: ClientIpConfig,
  vercel = process.env.VERCEL,
): ClientIpHeaders | undefined {
  const selected = clientIp ?? (vercel ? "vercel" : undefined);
  if (selected === "vercel") return { ipAddressHeaders: ["x-vercel-forwarded-for"] };
  return selected;
}

export interface AuthConfig {
  appName: string;
  origin: string;
  secret: string;
  emailAndPassword?: boolean;
  disablePasswordRegistration?: boolean;
  allowSignUp?: AllowSignUp;
  google?: { clientId: string; clientSecret: string; callbackPath?: string };
  passkeys?: boolean;
  totp?: boolean;
  twoFactorPath?: string;
  deleteAccount?: boolean;
  beforeDeleteAccount?: (user: { id: string; email: string }) => Promise<void>;
  redactSessionTokens?: boolean;
  clientIp?: ClientIpConfig;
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
  if (config.allowSignUp !== undefined && typeof config.allowSignUp !== "function") {
    throw new Error("allowSignUp must be a function");
  }
  if (typeof config.clientIp === "string" && config.clientIp !== "vercel") {
    throw new Error('clientIp must be "vercel" or a proxy header configuration');
  }
  if (config.beforeDeleteAccount !== undefined && typeof config.beforeDeleteAccount !== "function") {
    throw new Error("beforeDeleteAccount must be a function");
  }
  if (
    config.google &&
    (!config.google.clientId.trim() || !config.google.clientSecret.trim())
  ) {
    throw new Error("Google requires both a client ID and a client secret");
  }
  if (config.google?.callbackPath && !sameOriginPath(config.google.callbackPath)) {
    throw new Error("Google callbackPath must be a same-origin path");
  }
  if (config.twoFactorPath && !sameOriginPath(config.twoFactorPath)) {
    throw new Error("twoFactorPath must be a same-origin path");
  }
  if (config.totp && !config.emailAndPassword) {
    throw new Error("TOTP currently requires email and password.");
  }
  return url;
}

export const ADMIN_API_VERSION = "v1";

export type AdminSignInMethod = "password" | "google" | "apple" | "passkey";

export type AdminAuthMethod = {
  id: "password" | "google" | "apple" | "passkey" | "totp";
  linked: boolean;
  count?: number;
};

export type AdminUserSummary = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  emailVerified: boolean;
  methods: AdminAuthMethod[];
  lastSignInAt: string | null;
  lastSignInMethod: AdminSignInMethod | null;
  activeSessionCount: number;
};

export type AdminUserDetail = AdminUserSummary & {
  twoFactorEnabled: boolean;
  passkeyCount: number;
  hasPassword: boolean;
};

export type AdminRegistrationPoint = {
  date: string;
  count: number;
};

export type AdminAuthOverview = {
  totalUsers: number;
  registrationsToday: number;
  registrationsThisWeek: number;
  registrationsThisMonth: number;
  history: AdminRegistrationPoint[];
  recentUsers: AdminUserSummary[];
};

export type AdminUsersPage = {
  users: AdminUserSummary[];
  page: number;
  pageSize: number;
  total: number;
};

export type AdminActionResult = {
  ok: true;
};

export type TotpSetup = {
  uri: string;
  secret: string;
  issuer: string;
  account: string;
};

export function parseTotpUri(uri: string): TotpSetup {
  const url = new URL(uri);
  if (url.protocol !== "otpauth:" || url.hostname !== "totp") {
    throw new Error("Expected an otpauth TOTP URI.");
  }
  const secret = url.searchParams.get("secret")?.replace(/\s+/g, "") ?? "";
  if (!secret) throw new Error("TOTP URI is missing a secret.");
  const label = decodeURIComponent(url.pathname.replace(/^\//, ""));
  const separator = label.indexOf(":");
  const issuer = url.searchParams.get("issuer") || (separator === -1 ? "" : label.slice(0, separator));
  const account = separator === -1 ? label : label.slice(separator + 1);
  return { uri, secret, issuer, account };
}
