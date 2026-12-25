"use client";

import { useState, type ReactNode } from "react";
import { Apple, LogOut, Monitor, Smartphone } from "lucide-react";
import { ConfirmDialog } from "./ConfirmDialog";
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

function deviceLabel(userAgent: string) {
  if (!userAgent) return "Unknown browser";
  const browser = /Edg\//.test(userAgent) ? "Edge"
    : /Chrome\//.test(userAgent) ? "Chrome"
      : /Firefox\//.test(userAgent) ? "Firefox"
        : /Safari\//.test(userAgent) ? "Safari"
          : "Browser";
  const system = /Mac OS X|Macintosh/.test(userAgent) ? "macOS"
    : /Windows/.test(userAgent) ? "Windows"
      : /iPhone|iPad/.test(userAgent) ? "iOS"
        : /Android/.test(userAgent) ? "Android"
          : /Linux/.test(userAgent) ? "Linux"
            : "";
  return system ? `${browser} on ${system}` : browser;
}

function DeviceIcon({ userAgent }: { userAgent: string }) {
  let icon: ReactNode = <Monitor size={16} aria-hidden />;
  if (/iPhone|iPad|Android/.test(userAgent)) icon = <Smartphone size={16} aria-hidden />;
  else if (/Mac OS X|Macintosh/.test(userAgent)) icon = <Apple size={16} aria-hidden />;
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

function signedInLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { dateStyle: "medium" });
}

export function SessionList({
  currentSessionId,
  initialSessions,
  onRevokeSession,
  onRevokeOtherSessions,
}: {
  currentSessionId: string;
  initialSessions: SessionRow[];
  onRevokeSession: (id: string) => Promise<{ error?: boolean }>;
  onRevokeOtherSessions: () => Promise<{ error?: boolean }>;
}) {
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
      setError("Could not sign out that session. Try again.");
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
      setError("Could not sign out other sessions. Try again.");
      setBusyId("");
      return;
    }
    setSessions((list) => list.filter((session) => session.id === currentSessionId));
    setBusyId("");
  }

  const others = sessions.some((session) => session.id !== currentSessionId);

  return (
    <div className={styles.sessionsBody}>
      {error ? <p className={styles.sessionError} role="alert">{error}</p> : null}
      <div className={styles.sessionWell}>
        <ul className={styles.sessionList}>
          {sessions.map((session) => {
            const current = session.id === currentSessionId;
            const signedIn = signedInLabel(session.createdAt);
            const place = placeLabel(session);
            return (
              <li key={session.id} className={current ? styles.sessionCurrent : undefined}>
                <div className={styles.sessionMain}>
                  <DeviceIcon userAgent={session.userAgent} />
                  <div>
                    <strong>{current ? "This session" : "Other session"}</strong>
                    {place ? <p className={styles.sessionPlace}>{place}</p> : null}
                    <p>{deviceLabel(session.userAgent)}{signedIn ? ` · Signed in ${signedIn}` : ""}</p>
                  </div>
                </div>
                {current ? null : (
                  <button
                    className={styles.sessionSignOut}
                    type="button"
                    disabled={Boolean(busyId)}
                    onClick={() => setPending(session.id)}
                  >
                    <LogOut size={14} aria-hidden />
                    {busyId === session.id ? "Signing out…" : "Sign out"}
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
              <LogOut size={14} aria-hidden />
              {busyId === "others" ? "Signing out…" : "Sign out all other sessions"}
            </button>
          </div>
        ) : null}
      </div>
      {pending ? (
        <ConfirmDialog
          title={pending === "others" ? "Sign out all other sessions?" : "Sign out this session?"}
          message={pending === "others"
            ? "Other browsers will need to sign in again."
            : "That browser will need to sign in again."}
          confirmLabel="Sign out"
          cancelLabel="Keep"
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
