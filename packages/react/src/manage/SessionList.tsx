"use client";

import { useState, type ReactNode } from "react";
import { Apple, LogOut, Monitor, Smartphone } from "lucide-react";
import { useAdAuthI18n } from "../i18n/provider";
import { ConfirmDialog } from "./ConfirmDialog";
import { deviceLabel, isAppleDesktopUserAgent, isMobileUserAgent } from "./session-device";
import styles from "./SessionList.module.css";

export type SessionRow = {
  id: string;
  createdAt: string;
  userAgent: string;
  city: string;
  region: string;
  country: string;
  countryCode: string;
};

function DeviceIcon({ userAgent }: { userAgent: string }) {
  let icon: ReactNode = <Monitor size={16} aria-hidden />;
  if (isMobileUserAgent(userAgent)) icon = <Smartphone size={16} aria-hidden />;
  else if (isAppleDesktopUserAgent(userAgent)) icon = <Apple size={16} aria-hidden />;
  else if (/Windows/.test(userAgent)) icon = <WindowsMark />;
  else if (/Linux/.test(userAgent)) icon = <LinuxMark />;
  return <span className={styles.sessionIcon}>{icon}</span>;
}

function WindowsMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path fill="currentColor" d="M1.5 2.4 7.2 1.6v6H1.5zm6.3-.9 6.7-.9v6.6H7.8zm-6.3 7.2h5.7v6L1.5 13.8zm6.3 0h6.7v6.7l-6.7-.9z" />
    </svg>
  );
}

function LinuxMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path fill="currentColor" d="M8 1.4c1.5 0 2.5 1.4 2.5 3.2 0 .7-.2 1.3-.5 1.8.9.6 1.6 1.7 1.8 3.1.8.3 1.4 1 1.4 1.9 0 .6-.3 1.1-.8 1.4.2.4.3.8.3 1.2 0 1.2-1.2 2.1-2.6 2.1H5.9c-1.4 0-2.6-.9-2.6-2.1 0-.4.1-.8.3-1.2-.5-.3-.8-.8-.8-1.4 0-.9.6-1.6 1.4-1.9.2-1.4.9-2.5 1.8-3.1-.3-.5-.5-1.1-.5-1.8C5.5 2.8 6.5 1.4 8 1.4zm-1.1 3.3c-.3 0-.6.3-.6.6s.3.6.6.6.6-.3.6-.6-.3-.6-.6-.6zm2.2 0c-.3 0-.6.3-.6.6s.3.6.6.6.6-.3.6-.6-.3-.6-.6-.6z" />
    </svg>
  );
}

function flagFor(code: string) {
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map((char) => 127397 + char.charCodeAt(0)));
}

function placeLabel(session: SessionRow) {
  const flag = flagFor(session.countryCode);
  const place = [
    session.country,
    session.countryCode === "US" ? session.region : "",
    session.city,
  ].filter(Boolean).join(", ");
  if (!place) return "";
  return flag ? `${flag} ${place}` : place;
}

function orderedSessions(sessions: SessionRow[], currentSessionId: string) {
  return [...sessions].sort((left, right) => {
    if (left.id === currentSessionId) return -1;
    if (right.id === currentSessionId) return 1;
    return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
  });
}

export function SessionList({
  currentSessionId,
  initialSessions,
  loadError = false,
  onRevokeSession,
  onRevokeOtherSessions,
}: {
  currentSessionId: string;
  initialSessions: SessionRow[];
  loadError?: boolean;
  onRevokeSession: (id: string) => Promise<{ error?: boolean }>;
  onRevokeOtherSessions: () => Promise<{ error?: boolean }>;
}) {
  const i18n = useAdAuthI18n();
  const [sessions, setSessions] = useState(initialSessions);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<string | null>(null);

  async function revoke(id: string) {
    setBusyId(id);
    setError("");
    setPending(null);
    const result = await onRevokeSession(id);
    if (result.error) {
      setError(i18n.t("couldNotSignOutSession"));
      setBusyId("");
      return;
    }
    setSessions((list) => list.filter((session) => session.id !== id));
    setBusyId("");
  }

  async function revokeOthers() {
    setBusyId("others");
    setError("");
    setPending(null);
    const result = await onRevokeOtherSessions();
    if (result.error) {
      setError(i18n.t("couldNotSignOutOthers"));
      setBusyId("");
      return;
    }
    setSessions((list) => list.filter((session) => session.id === currentSessionId));
    setBusyId("");
  }

  const visible = orderedSessions(sessions, currentSessionId);
  const others = visible.some((session) => session.id !== currentSessionId);

  if (loadError) {
    return (
      <div className={styles.sessionsBody}>
        <p className={styles.sessionError} role="alert">{i18n.t("couldNotLoadSessions")}</p>
        <div className={styles.sessionRetryRow}>
          <button className={styles.sessionRetry} type="button" onClick={() => window.location.reload()}>
            {i18n.t("tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.sessionsBody}>
      {error ? <p className={styles.sessionError} role="alert">{error}</p> : null}
      <ul className={styles.sessionList}>
        {visible.map((session) => {
          const current = session.id === currentSessionId;
          const signedIn = i18n.formatDateTime(session.createdAt);
          const place = placeLabel(session);
          const device = deviceLabel(session.userAgent, i18n);
          const signOutLabel = i18n.t("signOutSession", { device });
          return (
            <li key={session.id}>
              <div className={styles.sessionMain}>
                <DeviceIcon userAgent={session.userAgent} />
                <div className={styles.sessionCopy}>
                  <div className={styles.sessionTitleRow}>
                    <strong>{device}</strong>
                    {current ? <span className={styles.sessionCurrentBadge}>{i18n.t("currentSession")}</span> : null}
                  </div>
                  {place ? <p className={styles.sessionPlace}>{place}</p> : null}
                  {signedIn ? <p>{signedIn}</p> : null}
                </div>
              </div>
              {current ? null : (
                <button
                  className={styles.sessionSignOut}
                  type="button"
                  disabled={Boolean(busyId)}
                  aria-label={busyId === session.id ? i18n.t("signingOut") : signOutLabel}
                  title={i18n.t("signOut")}
                  onClick={() => setPending(session.id)}
                >
                  <LogOut size={16} aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {others ? (
        <div className={styles.sessionOthersRow}>
          <button
            className={styles.sessionOthers}
            type="button"
            disabled={Boolean(busyId)}
            onClick={() => setPending("others")}
          >
            {busyId === "others" ? i18n.t("signingOut") : i18n.t("signOutOtherSessions")}
          </button>
        </div>
      ) : null}
      {pending ? (
        <ConfirmDialog
          title={pending === "others" ? i18n.t("signOutOthersTitle") : i18n.t("signOutThisSessionTitle")}
          message={pending === "others" ? i18n.t("signOutOthersMessage") : i18n.t("signOutThisSessionMessage")}
          confirmLabel={i18n.t("signOut")}
          cancelLabel={i18n.t("keep")}
          onConfirm={() => {
            if (pending === "others") void revokeOthers();
            else void revoke(pending);
          }}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </div>
  );
}
