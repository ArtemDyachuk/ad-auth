"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Fingerprint, Pencil, Trash2 } from "lucide-react";
import { authClient } from "../client";
import { ConfirmDialog } from "./ConfirmDialog";
import { ReauthDialog } from "./ReauthDialog";
import { SecurityIconAction } from "./SecurityIconAction";
import { SecuritySectionHeader } from "./SecuritySectionHeader";
import styles from "./AuthForm.module.css";

const REAUTH_KEY = "ad-auth.passkey-reauth";

type PasskeyRow = {
  id: string;
  name?: string | null;
  createdAt?: string | Date | null;
};

type PendingAction = { type: "add" } | { type: "remove"; id: string };

function stale(error: { status?: number } | null | undefined) {
  const code = error && "code" in error && typeof error.code === "string" ? error.code : "";
  return code === "SESSION_NOT_FRESH";
}

function cancelled(error: object | null | undefined) {
  const code = error && "code" in error && typeof error.code === "string" ? error.code : "";
  return code === "AUTH_CANCELLED" || code === "REGISTRATION_CANCELLED";
}

function addedOn(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `Added ${date.toLocaleDateString()}`;
}

function readPending(): PendingAction | null {
  try {
    const raw = sessionStorage.getItem(REAUTH_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as PendingAction;
    if (value?.type === "add") return { type: "add" };
    if (value?.type === "remove" && typeof value.id === "string") return value;
    return null;
  } catch {
    return null;
  }
}

function writePending(action: PendingAction | null) {
  try {
    if (!action) sessionStorage.removeItem(REAUTH_KEY);
    else sessionStorage.setItem(REAUTH_KEY, JSON.stringify(action));
  } catch {
    // Ignore storage failures; the user can start the action again.
  }
}

export function PasskeyAccountSettings({
  otherMethods,
  hasPassword,
  email,
  googleLinked,
  returnTo = "/account/security",
}: {
  otherMethods: boolean;
  hasPassword: boolean;
  email: string;
  googleLinked: boolean;
  returnTo?: string;
}) {
  const keys = authClient.useListPasskeys();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [reauth, setReauth] = useState<PendingAction | null>(null);
  const passkeys = (keys.data ?? []) as PasskeyRow[];
  const canRemove = otherMethods || passkeys.length > 1;

  function askToConfirm(action: PendingAction) {
    setReauth(action);
    setError("");
    setNotice("");
  }

  async function add() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.passkey.addPasskey({ name: "Passkey" });
      if (result.error) {
        if (stale(result.error)) {
          askToConfirm({ type: "add" });
          return;
        }
        setError(cancelled(result.error)
          ? "Passkey setup was cancelled."
          : "Could not add a passkey. Try again.");
        return;
      }
      writePending(null);
      setNotice("Passkey added. You can use it the next time you sign in.");
      void keys.refetch();
    } catch {
      setError("Could not add a passkey. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function rename(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.passkey.updatePasskey({ id, name });
      if (result.error) {
        setError("Could not rename that passkey. Try again.");
        return;
      }
      setEditingId(null);
      setNotice("Passkey renamed.");
      void keys.refetch();
    } catch {
      setError("Could not rename that passkey. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    setPendingRemove(null);
    try {
      const result = await authClient.passkey.deletePasskey({ id });
      if (result.error) {
        if (stale(result.error)) {
          askToConfirm({ type: "remove", id });
          return;
        }
        setError("Could not remove that passkey. Try again.");
        return;
      }
      writePending(null);
      setNotice("Passkey removed.");
      void keys.refetch();
    } catch {
      setError("Could not remove that passkey. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resume(action: PendingAction) {
    writePending(null);
    setReauth(null);
    if (action.type === "add") {
      await add();
      return;
    }
    await remove(action.id);
  }

  useEffect(() => {
    const pending = readPending();
    if (!pending) return;
    writePending(null);
    if (pending.type === "remove") {
      window.setTimeout(() => {
        void remove(pending.id);
      }, 0);
      return;
    }
    window.setTimeout(() => {
      setNotice("Confirmed. Add the passkey now.");
    }, 0);
    // Resume only after Google returns from the reauth redirect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section>
      <SecuritySectionHeader
        icon={<Fingerprint size={18} />}
        title="Passkeys"
        badge={passkeys.length ? String(passkeys.length) : "Off"}
        on={passkeys.length > 0}
        action={(
          <button className={`${styles.secondary} ${styles.cardAction}`} data-variant="ghost" type="button" disabled={busy} onClick={() => void add()}>
            {busy && !reauth ? "Waiting…" : "Add a passkey"}
          </button>
        )}
      />
      {keys.isPending ? <p className={styles.cardCopy}>Loading passkeys…</p> : null}
      {passkeys.length ? (
        <ul className={styles.passkeyList}>
          {passkeys.map((key) => {
            const date = addedOn(key.createdAt);
            const label = key.name || "Passkey";
            return (
              <li key={key.id}>
                {editingId === key.id ? (
                  <form className={styles.passkeyRename} onSubmit={(event) => void rename(event, key.id)}>
                    <input
                      value={draftName}
                      maxLength={40}
                      autoFocus
                      aria-label="Passkey name"
                      onChange={(event) => setDraftName(event.target.value)}
                    />
                    <button className={styles.compactButton} type="submit" disabled={busy || !draftName.trim()}>
                      Save
                    </button>
                    <button
                      className={styles.secondary}
                      data-variant="ghost"
                      type="button"
                      disabled={busy}
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <div className={styles.passkeyMeta}>
                      <span className={styles.passkeyNameRow}>
                        <span className={styles.passkeyName}>{label}</span>
                        <button
                          className={styles.passkeyIconBtn}
                          type="button"
                          disabled={busy}
                          aria-label={`Rename ${label}`}
                          onClick={() => {
                            setEditingId(key.id);
                            setDraftName(label);
                            setError("");
                            setNotice("");
                          }}
                        >
                          <Pencil size={14} aria-hidden />
                        </button>
                      </span>
                      {date ? <span className={styles.passkeyDate}>{date}</span> : null}
                    </div>
                    {canRemove ? (
                      <button
                        className={styles.removeBtn}
                        type="button"
                        disabled={busy}
                        onClick={() => setPendingRemove(key.id)}
                      >
                        <Trash2 size={14} aria-hidden />
                        Remove
                      </button>
                    ) : (
                      <SecurityIconAction
                        label="Cannot remove passkey"
                        tooltip="Keep a password or Google to remove this passkey."
                        disabled
                        danger
                      >
                        <Trash2 size={16} aria-hidden />
                      </SecurityIconAction>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {error ? <p className={styles.alert} role="alert">{error}</p> : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      {pendingRemove ? (
        <ConfirmDialog
          title="Remove this passkey?"
          message="This device will no longer be able to sign in with that passkey."
          confirmLabel="Remove"
          cancelLabel="Keep"
          onConfirm={() => void remove(pendingRemove)}
          onCancel={() => setPendingRemove(null)}
        />
      ) : null}
      {reauth ? (
        <ReauthDialog
          email={email}
          hasPassword={hasPassword}
          googleLinked={googleLinked}
          hasPasskey={passkeys.length > 0}
          returnTo={returnTo}
          onConfirmed={() => void resume(reauth)}
          onGoogleStart={() => writePending(reauth)}
          onGoogleFail={() => writePending(null)}
          onCancel={() => {
            writePending(null);
            setReauth(null);
          }}
        />
      ) : null}
    </section>
  );
}
