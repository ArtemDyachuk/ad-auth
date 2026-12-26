type AuthError = {
  code?: string;
  message?: string;
  status?: number;
} | null | undefined;

export function isUnverifiedEmail(error: AuthError) {
  return error?.code === "EMAIL_NOT_VERIFIED";
}

export function authErrorMessage(error: AuthError, fallback: string) {
  if (error?.status === 429) return "Too many attempts. Wait a minute and try again.";
  if (error?.code === "INVALID_EMAIL_OR_PASSWORD") return "Email or password is incorrect.";
  if (error?.code === "EMAIL_NOT_VERIFIED") return "Confirm this email before signing in.";
  if (error?.code === "PASSWORD_TOO_SHORT") return "Use at least 8 characters.";
  if (error?.code === "PASSWORD_TOO_LONG") return "Use 64 characters or fewer.";
  if (error?.code === "INVALID_TOKEN" || error?.code === "TOKEN_EXPIRED") {
    return "This link is invalid or expired. Request a new one.";
  }
  if (error?.code === "INVALID_CODE" || error?.code === "INVALID_BACKUP_CODE") {
    return "That code did not match. Try again.";
  }
  if (error?.code === "ACCOUNT_TEMPORARILY_LOCKED") {
    return "Too many attempts. Wait a few minutes and try again.";
  }
  if (error?.code === "INVALID_TWO_FACTOR_COOKIE" || error?.message === "Invalid two factor cookie") {
    return "This sign-in step expired. Sign in again.";
  }
  if (error?.code === "TWO_FACTOR_UNREADABLE") {
    return error.message || "This authenticator can no longer be read. Reset your password to recover this account.";
  }
  if (error?.code === "account_not_linked" || error?.message === "account not linked") {
    return "This email already has an account. Sign in with your password, then link Google in security settings.";
  }
  if (error?.message === "Unable to create this account.") {
    return "Unable to create this account.";
  }
  return fallback;
}

type GoogleCallbackI18n = {
  t: (key: "accountNotLinked" | "googleCancelled" | "googleEmailNotVerified" | "unableToCreateAccount" | "couldNotContinueGoogle") => string;
};

export function googleCallbackError(code: string | undefined, i18n?: GoogleCallbackI18n) {
  if (!code) return "";
  if (code === "account_not_linked") {
    return i18n?.t("accountNotLinked") ?? "This email already has an account. Sign in with your password, then link Google in security settings.";
  }
  if (code === "access_denied") return i18n?.t("googleCancelled") ?? "Google sign-in was cancelled.";
  if (code === "email_not_verified") return i18n?.t("googleEmailNotVerified") ?? "Confirm this Google email before signing in.";
  if (code === "FORBIDDEN" || code === "unable_to_create_user" || code === "signup_disabled") {
    return i18n?.t("unableToCreateAccount") ?? "Unable to create this account.";
  }
  return i18n?.t("couldNotContinueGoogle") ?? "Could not continue with Google. Try again.";
}
