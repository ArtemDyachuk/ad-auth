import { defaultAdAuthI18n, type AdAuthI18n } from "../i18n/create.ts";
import type { AdAuthMessageKey } from "../i18n/en-messages.ts";

type AuthError = {
  code?: string;
  message?: string;
  status?: number;
} | null | undefined;

const SAFE_MESSAGES: Record<string, AdAuthMessageKey> = {
  "Use 8 to 64 characters.": "passwordLength",
  "Use at least one letter and one number.": "passwordLetterNumber",
  "Choose a password that is not your email.": "passwordNotEmail",
  "Unable to create this account.": "unableToCreateAccount",
  "account not linked": "accountNotLinked",
  "Invalid two factor cookie": "signInStepExpired",
};

export function authErrorMessage(
  error: AuthError,
  fallback: string,
  i18n: AdAuthI18n = defaultAdAuthI18n,
) {
  if (error?.status === 429) return i18n.t("tooManyAttempts");
  if (error?.code === "INVALID_EMAIL_OR_PASSWORD") return i18n.t("emailOrPasswordIncorrect");
  if (error?.code === "INVALID_PASSWORD") return i18n.t("passwordIncorrect");
  if (error?.code === "EMAIL_NOT_VERIFIED") return i18n.t("confirmEmail");
  if (error?.code === "PASSWORD_TOO_SHORT") return i18n.t("passwordTooShort");
  if (error?.code === "PASSWORD_TOO_LONG") return i18n.t("passwordTooLong");
  if (error?.code === "INVALID_TOKEN" || error?.code === "TOKEN_EXPIRED") return i18n.t("linkInvalid");
  if (error?.code === "INVALID_CODE" || error?.code === "INVALID_BACKUP_CODE") return i18n.t("codeMismatch");
  if (error?.code === "ACCOUNT_TEMPORARILY_LOCKED") return i18n.t("tooManyAttemptsWait");
  if (error?.code === "INVALID_TWO_FACTOR_COOKIE") return i18n.t("signInStepExpired");
  if (error?.code === "TWO_FACTOR_UNREADABLE") return i18n.t("authenticatorUnreadable");
  if (error?.code === "account_not_linked") return i18n.t("accountNotLinked");
  const mapped = error?.message ? SAFE_MESSAGES[error.message] : undefined;
  if (mapped) return i18n.t(mapped);
  return fallback;
}

export function localizedPasswordIssue(
  issue: string | null,
  i18n: AdAuthI18n = defaultAdAuthI18n,
) {
  if (!issue) return null;
  const mapped = SAFE_MESSAGES[issue];
  return mapped ? i18n.t(mapped) : i18n.t("passwordHint");
}
