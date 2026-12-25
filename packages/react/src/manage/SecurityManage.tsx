import { CircleHelp } from "lucide-react";
import { GoogleAccountSettings } from "./GoogleAccountSettings";
import { PasskeyAccountSettings } from "./PasskeyAccountSettings";
import { PasswordAccountSettings } from "./PasswordAccountSettings";
import { SessionList, type SessionRow } from "./SessionList";
import { TotpSettings } from "./TotpSettings";
import "./manage-tokens.css";
import styles from "./SecurityManage.module.css";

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
}) {
  return (
    <div className={`adAuthManage ${styles.stack}`}>
      {banner ? <p className={styles.banner} role="alert">{banner}</p> : null}

      <section className={styles.group}>
        <div className={styles.groupLabelRow}>
          <h2 className={styles.groupLabel}>Sign-in methods</h2>
          <span className={styles.tooltipWrap}>
            <button
              className={styles.tooltipBtn}
              type="button"
              aria-label="About sign-in methods"
              aria-describedby="sign-in-methods-help"
            >
              <CircleHelp size={14} aria-hidden />
            </button>
            <span id="sign-in-methods-help" className={styles.tooltip} role="tooltip">
              Extra methods are a backup. If you lose one, you can still sign in with another.
            </span>
          </span>
        </div>
        <div className={styles.panel}>
          <PasswordAccountSettings hasPassword={hasPassword} email={email} passwordUrl={passwordUrl} />
          {googleEnabled ? (
            <GoogleAccountSettings
              linked={googleLinked}
              accountId={googleAccountId}
              canUnlink={hasPassword || passkeyCount > 0}
              email={email}
              hasPassword={hasPassword}
              returnTo={returnTo}
            />
          ) : null}
          <PasskeyAccountSettings
            otherMethods={hasPassword || googleLinked}
            hasPassword={hasPassword}
            email={email}
            googleLinked={googleLinked}
            returnTo={returnTo}
          />
        </div>
      </section>

      <section className={styles.group}>
        <div className={styles.groupLabelRow}>
          <h2 className={styles.groupLabel}>Two-step verification</h2>
          <span className={styles.tooltipWrap}>
            <button
              className={styles.tooltipBtn}
              type="button"
              aria-label="About two-step verification"
              aria-describedby="two-step-verification-help"
            >
              <CircleHelp size={14} aria-hidden />
            </button>
            <span id="two-step-verification-help" className={`${styles.tooltip} ${styles.tooltipAbove}`} role="tooltip">
              Ask for a code from your authenticator app when you sign in.
            </span>
          </span>
        </div>
        <div className={styles.panel}>
          <TotpSettings
            enabled={twoFactorEnabled}
            email={email}
            hasPassword={hasPassword}
            verifyPasswordUrl={verifyPasswordUrl}
            returnTo={returnTo}
          />
        </div>
      </section>

      <section className={styles.group}>
        <h2 className={styles.groupLabel}>Active sessions</h2>
        <div className={`${styles.panel} ${styles.sessionsPanel}`}>
          <section className={styles.sessionsSection}>
            <SessionList
              currentSessionId={currentSessionId}
              initialSessions={sessions}
              loadError={sessionsError}
              onRevokeSession={onRevokeSession}
              onRevokeOtherSessions={onRevokeOtherSessions}
            />
          </section>
        </div>
      </section>
    </div>
  );
}

export type { SessionRow };
