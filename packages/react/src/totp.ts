import { parseTotpUri } from "@ad-auth/core";
import { renderSVG } from "uqr";

export const TWO_FACTOR_EMAIL_KEY = "ad-auth.two-factor-email";

export function isTwoFactorRedirect(data: unknown): boolean {
  return Boolean(
    data
    && typeof data === "object"
    && "twoFactorRedirect" in data
    && (data as { twoFactorRedirect?: unknown }).twoFactorRedirect,
  );
}

export function rememberTwoFactorEmail(email: string) {
  try {
    sessionStorage.setItem(TWO_FACTOR_EMAIL_KEY, email);
  } catch {
    // Ignore storage failures; the challenge form still works without a username hint.
  }
}

export function readTwoFactorEmail() {
  try {
    return sessionStorage.getItem(TWO_FACTOR_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function subscribeTwoFactorEmail(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

export function totpQrSvg(uri: string) {
  parseTotpUri(uri);
  return renderSVG(uri, { pixelSize: 6, border: 2, ecc: "M" });
}

export { parseTotpUri };
