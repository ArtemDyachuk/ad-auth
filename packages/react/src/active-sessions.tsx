"use client";
import { useEffect, useState } from "react";
import type { Session } from "better-auth";
import { Action } from "./action";
import { authClient } from "./client";

export function ActiveSessions({ currentSessionId }: { currentSessionId: string }) {
  const [sessions, setSessions] = useState<Session[]>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    function fail(code?: string) {
      if (active) setError(code === "SESSION_NOT_FRESH"
        ? "Sign out and sign in again to view active sessions."
        : "Could not load sessions. Reload the page to try again.");
    }
    void authClient.listSessions().then(({ data, error }) => {
      if (data && active) setSessions(data);
      else if (error) fail(error.code);
    }).catch(() => fail());
    return () => { active = false; };
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (!sessions) return <p role="status">Loading sessions…</p>;

  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <ul>
        {sessions.map((session) => (
          <li key={session.id}>
            <strong>{session.id === currentSessionId ? "This session" : "Other session"}</strong>
            <p>{session.userAgent || "Unknown browser"}</p>
            <p>Signed in {date.format(new Date(session.createdAt))}</p>
            {session.id !== currentSessionId && (
              <Action
                label="Revoke session"
                run={async () => {
                  const result = await authClient.revokeSession({ token: session.token });
                  return { error: result.error || result.data?.status !== true };
                }}
                onSuccess={() => {
                  setSessions((list) => list?.filter(({ id }) => id !== session.id));
                  setNotice("Session revoked.");
                }}
              />
            )}
          </li>
        ))}
      </ul>
      {sessions.some(({ id }) => id !== currentSessionId) && (
        <Action
          label="Sign out other devices"
          run={() => authClient.revokeOtherSessions()}
          onSuccess={() => {
            setSessions((list) => list?.filter(({ id }) => id === currentSessionId));
            setNotice("Other sessions signed out.");
          }}
        />
      )}
      <p role="status">{notice}</p>
    </>
  );
}
