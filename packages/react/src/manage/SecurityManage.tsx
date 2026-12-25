import { CircleHelp, Smartphone } from "lucide-react";
import { GoogleAccountSettings } from "./GoogleAccountSettings";
import { PasskeyAccountSettings } from "./PasskeyAccountSettings";
import { PasswordAccountSettings } from "./PasswordAccountSettings";
import { SecurityIconAction } from "./SecurityIconAction";
import { SecuritySectionHeader } from "./SecuritySectionHeader";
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
          <h2 className={styles.groupLabel}>Additional authentication</h2>
          <span className={styles.tooltipWrap}>
            <button
              className={styles.tooltipBtn}
              type="button"
              aria-label="About additional authentication"
              aria-describedby="additional-authentication-help"
            >
              <CircleHelp size={14} aria-hidden />
            </button>
            <span id="additional-authentication-help" className={`${styles.tooltip} ${styles.tooltipAbove}`} role="tooltip">
              Ask for a code from your authenticator app when you sign in.
            </span>
          </span>
        </div>
        <div className={styles.panel}>
          {hasPassword ? (
            <TotpSettings
              enabled={twoFactorEnabled}
              email={email}
              hasPassword={hasPassword}
              verifyPasswordUrl={verifyPasswordUrl}
              returnTo={returnTo}
            />
          ) : (
            <section>
              <SecuritySectionHeader
                icon={<Smartphone size={18} />}
                title="Authenticator app"
                badge="Off"
                on={false}
                action={(
                  <SecurityIconAction
                    label="Cannot set up authenticator"
                    tooltip="Add a password first."
                    disabled
                  >
                    <Smartphone size={16} aria-hidden />
                  </SecurityIconAction>
                )}
              />
            </section>
          )}
        </div>
      </section>

      <section className={styles.group}>
        <h2 className={styles.groupLabel}>Sessions</h2>
        <div className={`${styles.panel} ${styles.sessionsPanel}`}>
          <section className={styles.sessionsSection}>
            <SessionList
              currentSessionId={currentSessionId}
              initialSessions={sessions}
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
