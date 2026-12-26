import type { AdminSignInMethod } from "@ad-auth/core";

const METHODS: Record<string, AdminSignInMethod> = {
  "/sign-in/email": "password",
  "/callback/google": "google",
  "/callback/:id": "google",
  "/passkey/verify-authentication": "passkey",
};

export function signInMethodFromPath(path: string, providerId?: string): AdminSignInMethod | null {
  if (path === "/callback/:id" && providerId === "apple") return "apple";
  if (path === "/callback/apple") return "apple";
  return METHODS[path] ?? null;
}

export function isCompletedSignInPath(path: string) {
  return path in METHODS
    || path === "/callback/apple"
    || path === "/two-factor/verify-totp"
    || path === "/two-factor/verify-backup-code";
}
