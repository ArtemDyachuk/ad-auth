import { AdAuthI18nProvider } from "../i18n/provider";
import type { AdAuthI18nOptions } from "../i18n/create";
import { SecurityManageBody } from "./SecurityManageBody";
import type { SessionRow } from "./SessionList";
import "./manage-tokens.css";

export function SecurityManage({
  email,
  twoFactorEnabled,
  hasPassword,
  googleLinked,
  googleAccountId,
  passkeyCount,
  googleEnabled = true,
  banner,
  currentSessionId,
  sessions,
  sessionsError = false,
  onRevokeSession,
  onRevokeOtherSessions,
  returnTo = "/account/security",
  passwordUrl = "/api/account/password",
  verifyPasswordUrl = "/api/account/verify-password",
  locale,
  messages,
}: {
  email: string;
  twoFactorEnabled: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
  googleAccountId: string | null;
  passkeyCount: number;
  googleEnabled?: boolean;
  banner?: string;
  currentSessionId: string;
  sessions: SessionRow[];
  sessionsError?: boolean;
  onRevokeSession: (id: string) => Promise<{ error?: boolean }>;
  onRevokeOtherSessions: () => Promise<{ error?: boolean }>;
  returnTo?: string;
  passwordUrl?: string;
  verifyPasswordUrl?: string;
} & AdAuthI18nOptions) {
  return (
    <AdAuthI18nProvider locale={locale} messages={messages}>
      <SecurityManageBody
        email={email}
        twoFactorEnabled={twoFactorEnabled}
        hasPassword={hasPassword}
        googleLinked={googleLinked}
        googleAccountId={googleAccountId}
        passkeyCount={passkeyCount}
        googleEnabled={googleEnabled}
        banner={banner}
        currentSessionId={currentSessionId}
        sessions={sessions}
        sessionsError={sessionsError}
        onRevokeSession={onRevokeSession}
        onRevokeOtherSessions={onRevokeOtherSessions}
        returnTo={returnTo}
        passwordUrl={passwordUrl}
        verifyPasswordUrl={verifyPasswordUrl}
      />
    </AdAuthI18nProvider>
  );
}

export type { SessionRow };
