"use client";
import { useEffect, useState } from "react";
import { authClient } from "./client";

type PasskeyRow = {
  id: string;
  name?: string | null;
  createdAt?: string | Date | null;
};

function stale(error: { code?: string; status?: number } | null | undefined) {
  return error?.code === "SESSION_NOT_FRESH" || error?.status === 403;
}

function cancelled(error: { code?: string } | null | undefined) {
  return error?.code === "AUTH_CANCELLED" || error?.code === "REGISTRATION_CANCELLED";
}

function errorCode(error: object | null | undefined) {
  return error && "code" in error && typeof error.code === "string" ? error.code : undefined;
}

export function PasskeySettings() {
  const keys = authClient.useListPasskeys();
  const [accountCount, setAccountCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    void authClient.listAccounts().then((result) => {
      setAccountCount(result.data?.length ?? 0);
    });
  }, []);

  const passkeys = (keys.data ?? []) as PasskeyRow[];
  const canRemove = (accountCount ?? 0) + passkeys.length > 1;

  async function add() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.passkey.addPasskey({ name: "Passkey" });
      if (result.error) {
        setError(stale(result.error)
          ? "Sign out and sign in again before adding a passkey."
          : cancelled({ code: errorCode(result.error) })
            ? "Passkey setup was cancelled."
            : result.error.message || "Could not add a passkey. Try again.");
        return;
      }
      setNotice("Passkey added.");
      void keys.refetch();
    } catch {
      setError("Could not add a passkey. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.passkey.deletePasskey({ id });
      if (result.error) {
        setError(stale(result.error)
          ? "Sign out and sign in again before removing a passkey."
          : result.error.message || "Could not remove that passkey. Try again.");
        return;
      }
      setNotice("Passkey removed.");
      void keys.refetch();
    } catch {
      setError("Could not remove that passkey. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2>Passkeys</h2>
      <p>Add a passkey after you sign in. New accounts still start with email or Google.</p>
      {keys.isPending ? (
        <p>Loading…</p>
      ) : keys.error ? (
        <p role="alert">Couldn’t load passkeys.</p>
      ) : passkeys.length ? (
        <ul>
          {passkeys.map((key) => (
            <li key={key.id}>
              <span>
                {key.name || "Passkey"}
                {key.createdAt ? ` · ${new Date(key.createdAt).toLocaleDateString()}` : ""}
              </span>
              {canRemove ? (
                <button type="button" disabled={busy} onClick={() => void remove(key.id)}>
                  Remove
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p>No passkeys registered.</p>
      )}
      {!canRemove && passkeys.length === 1 && accountCount === 0 ? (
        <p>Add a password or link Google before removing the last passkey.</p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {notice ? <p role="status">{notice}</p> : null}
      <button type="button" disabled={busy} onClick={() => void add()}>
        {busy ? "Waiting…" : "Add a passkey"}
      </button>
    </>
  );
}
